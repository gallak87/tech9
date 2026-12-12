"""Original Nacre sea stacks. Run with blender -b -t 4 --python-exit-code 1 -P build.py.

Each named group in the .blend is one separately editable joint block. Run
the script with the saved .blend open and -- --export to rebake an edited kit.
The runtime reads the same indexed mesh as the editor and CPU surface sampler.
"""

import hashlib
import json
from math import cos, sin, tau, sqrt, dist
from pathlib import Path
from random import Random
import sys

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
SCENE = HERE / "nacre-basalt.blend"
ASSET = HERE / "basalt-meshes.json"
QUANTUM = 10000
UNIT = 100  # metres per unit in authoring space

# Cross sections (rise, scale). The retreating face under the lip is cut
# by waves. Thinner joint blocks cascade away at a shared oblique dip.
FAULT = [(0, 1), (.29, .85), (.37, .98), (.65, .84), (.72, .61), (.936, .62), (1, .29)]
WALL = [(0, 1), (.33, .85), (.41, .98), (.72, .75), (.91, .65), (1, .44)]
RIB = [(0, 1), (.46, .96), (.91, .67), (1, .34)]
SCREE = [(0, .96), (.66, 1), (1, .46)]
CHIP = [(0, .61), (.36, 1), (.84, .64), (1, .29)]

# x,z, half-span, half-depth, height, lean, cap slope, strike, sides, profile.
# Tall truncated western crest. Broad steps out to a broken lee-side shelf.
STACK = [
    (0, 0, .76, .62, .72, -.09, -.14, .32, 10, FAULT),
    (-.16, .03, .47, .43, .95, -.12, -.12, .13, 8, FAULT),
    (-.34, -.22, .32, .24, .84, -.15, -.10, .32, 7, WALL),
    (.19, .18, .39, .29, .76, -.18, -.09, .35, 7, WALL),
    (.41, .22, .36, .26, .56, -.09, -.13, .32, 7, WALL),
    (.16, -.29, .31, .20, .65, -.04, -.10, .31, 7, WALL),
    (-.29, .34, .18, .25, .81, -.08, -.10, .28, 6, RIB),
    (-.44, .25, .14, .19, .61, -.15, -.08, .22, 5, RIB),
    (-.55, -.05, .18, .17, .66, -.07, -.11, .49, 5, RIB),
    (-.07, -.42, .12, .16, .87, -.15, -.05, .38, 5, RIB),
    (.04, .40, .13, .14, .72, -.12, -.04, .04, 6, RIB),
    (.40, -.13, .22, .19, .56, -.17, -.17, .29, 6, RIB),
    (.58, -.14, .13, .18, .47, -.04, -.07, .03, 5, RIB),
    (.68, .23, .24, .18, .41, -.07, -.17, .4, 6, SCREE),
    (-.61, -.26, .22, .22, .48, .04, .09, .46, 6, SCREE),
    (-.09, .52, .29, .15, .47, -.03, -.10, .03, 6, SCREE),
    (.31, .51, .14, .16, .38, -.03, .06, .65, 5, SCREE),
    (-.46, .39, .21, .13, .39, -.06, .12, -.25, 6, SCREE),
    (.07, -.55, .28, .13, .43, -.04, -.11, -.18, 6, SCREE),
    # Ejected slabs wedged into oblique cuts high on the windward wall.
    (-.10, -.13, .14, .13, .91, .08, -.06, .19, 5, CHIP),
    (.26, .23, .10, .13, .69, .10, -.14, .37, 5, CHIP),
    (-.45, .24, .11, .17, .84, -.13, .06, .39, 5, CHIP),
    (.29, -.30, .17, .10, .63, .14, -.16, -.10, 5, CHIP),
    (-.22, .16, .11, .14, .94, .04, -.07, .15, 5, CHIP),
]

# A lower, longer chain with two very different elevations and a saddle.
RIDGE = [
    (0, 0, .90, .63, .63, .04, .13, .08, 10, WALL),
    (.21, -.08, .42, .41, .93, .11, .14, .04, 8, FAULT),
    (.54, .09, .32, .34, .76, -.02, .06, .16, 7, WALL),
    (-.34, .08, .23, .32, .67, .09, -.05, -.39, 7, WALL),
    (-.62, .16, .28, .26, .70, .07, .14, -.38, 7, RIB),
    (-.73, -.06, .21, .15, .48, .08, .19, .01, 5, RIB),
    (-.25, -.21, .29, .23, .54, -.01, -.11, -.3, 6, RIB),
    (.02, -.31, .14, .23, .72, .09, .17, .24, 5, RIB),
    (.54, -.27, .14, .13, .71, -.03, -.07, .46, 5, RIB),
    (.34, .29, .18, .26, .69, .04, .12, .35, 6, RIB),
    (.04, .33, .24, .18, .57, .12, .15, -.04, 6, RIB),
    (.71, .06, .23, .31, .41, -.03, -.12, .08, 6, SCREE),
    (-.31, .41, .24, .19, .44, -.02, -.07, -.13, 6, SCREE),
    (.32, -.44, .32, .17, .48, -.03, .09, .18, 6, SCREE),
    (-.68, .35, .20, .14, .39, .05, .04, -.48, 5, SCREE),
    (.52, .23, .08, .16, .85, .04, -.05, .15, 5, CHIP),
    (-.59, .27, .22, .14, .58, -.10, .11, .62, 5, CHIP),
]


def carve(name, blocks, seed, offset):
    rng = Random(seed)
    vertices, faces, groups = [], [], []
    for n, (x, z, w, d, rise, lean, slope, strike, sides, profile) in enumerate(blocks):
        start = len(vertices)
        root = 0 if n == 0 else rng.uniform(.015, .13)
        if profile == CHIP:
            root = rise * .53
        phase = rng.uniform(-1, 1)
        drift = rng.uniform(-.08, .08)
        for i in range(sides):
            a = (i + phase + rng.uniform(-.18, .18)) * tau / sides
            radial = rng.uniform(.81, 1.13)
            if i == 2 and sides >= 7:
                radial *= .61  # deep cleft in the larger faces
            u, v = radial * cos(a), radial * sin(a)
            h = rise * (1 + slope * u + rng.uniform(-.049, .049))
            if profile == FAULT:
                h -= rise * v * .087
            for t, scale in profile:
                t += t * (1 - t) * rng.uniform(-.13, .13)
                scale *= rng.uniform(.89, 1.10)
                dx = w * (u * scale + rng.uniform(-.046, .046))
                dz = d * (v * scale + rng.uniform(-.046, .046))
                px = x + lean * t + cos(strike) * dx - sin(strike) * dz
                pz = z + drift * t + sin(strike) * dx + cos(strike) * dz
                vertices.append((px, pz, root + (h - root) * t))

        # Keep a cap centre for the broken rim. The flat toe can be
        # triangulated without a centre, saving two triangles for every joint.
        steps = len(profile)
        cap = len(vertices)
        vertices.append((x + lean, z + drift, rise * .99))
        faces.append(tuple(start + i * steps for i in range(sides)))
        for i in range(sides):
            a = start + i * steps
            b = start + ((i + 1) % sides) * steps
            for j in range(steps - 1):
                # Place the diagonal across the shorter edge of each chip.
                p, q, r, s = a + j, a + j + 1, b + j, b + j + 1
                if dist(vertices[p], vertices[s]) < dist(vertices[q], vertices[r]):
                    faces.extend([(p, q, s), (s, r, p)])
                else:
                    faces.extend([(p, q, r), (r, q, s)])
            faces.append((a + steps - 1, cap, b + steps - 1))
        groups.append(range(start, len(vertices)))

    height = max(t for x, z, t in vertices)
    radius = max(sqrt(x*x + z*z) for x, z, t in vertices) / .97
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(x * UNIT / radius, -z * UNIT / radius, (t / height - .5) * UNIT)
                     for x, z, t in vertices], [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location.x = offset
    for n, ids in enumerate(groups):
        obj.vertex_groups.new(name=f'Joint {n+1:02d}').add(list(ids), 1, 'REPLACE')
    return obj


def bake(obj):
    """Bake ambient visibility into the slate colour at the shipping precision."""
    mesh = obj.data
    positions = []
    for v in mesh.vertices:
        point = [round(c * QUANTUM / UNIT) for c in v.co]
        v.co = Vector(point) * (UNIT / QUANTUM)
        positions.extend((point[0], point[2], -point[1]))
    mesh.update()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    assert all(e.is_contiguous for e in bm.edges)
    assert all(len(f.verts) == 3 and f.calc_area() > .001 for f in bm.faces)
    assert bm.calc_volume(signed=True) > 0
    tree = BVHTree.FromBMesh(bm)
    colors = []
    attribute = mesh.color_attributes.get('Exposure') or mesh.color_attributes.new(
        name='Exposure', type='FLOAT_COLOR', domain='POINT')
    for v in mesh.vertices:
        normal = v.normal
        tangent = normal.orthogonal().normalized()
        bitangent = normal.cross(tangent)
        blocked = 0
        for i in range(32):
            angle = i * 2.39996323
            r = sqrt((i + .5) / 32)
            ray = normal * sqrt(1 - r*r) + r * (tangent * cos(angle) + bitangent * sin(angle))
            dist = tree.ray_cast(v.co + normal * .03, ray, 39)[3]
            if dist is not None:
                blocked += 1 - (dist / 39)**2
        joint = v.groups[0].group
        # Wet chasms, salt-bleached edges and muted lichen on sheltered caps.
        tint = .78 + .095 * cos(joint * 2.8) + .07 * sin(v.co.x * .25 + v.co.y * .22)
        shade = tint * (.17 + .83 * (1 - blocked / 32)**1.55)
        crest = max(0, normal.z) * min(1, max(0, (v.co.z + 16) / 15))
        rgb = (shade * (1 + crest * .35), shade * (1 + crest * .19),
               shade * (1.04 - crest * .10))
        packed = [max(0, min(255, round(c * 255))) for c in rgb]
        colors.extend(packed)
        attribute.data[v.index].color = [c / 255 for c in packed] + [1]
    bm.free()
    print(obj.name, len(mesh.polygons), "triangles")
    return dict(positions=positions, colors=colors,
                indices=[i for f in mesh.polygons for i in f.vertices])


if '--export' not in sys.argv:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    carve('Stack', STACK, 1045, -112)
    carve('Ridge', RIDGE, 378, 112)
    slate = bpy.data.materials.new('Nacre / jointed basalt and mineral exposure')
    if not slate.node_tree:
        slate.use_nodes = True
    source = slate.node_tree.nodes.new('ShaderNodeVertexColor')
    source.layer_name = 'Exposure'
    bsdf = slate.node_tree.nodes.get('Principled BSDF')
    slate.node_tree.links.new(source.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = .88
    for obj in bpy.context.scene.objects:
        obj.data.materials.append(slate)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                area.spaces.active.region_3d.view_distance = 420
                area.spaces.active.shading.color_type = 'VERTEX'

kit = {name: bake(bpy.data.objects[name]) for name in ('Stack', 'Ridge')}
ASSET.write_text(json.dumps(dict(quantum=QUANTUM, **kit), separators=(',', ':')) + '\n')
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(SCENE), compress=True)
record = {
    'name': 'Nacre Tempest / volcanic coast',
    'origin': 'Original VECTOR//NOVA models with no external mesh or image inputs',
    'method': 'Staggered joint blocks with eroded lips and oblique fractures. A 32-ray visibility bake modulates linear mineral tint. Ground and water placement are applied at runtime.',
    'blender': bpy.app.version_string,
    'rebuild': 'blender --background --threads 4 --python-exit-code 1 --python build.py',
    'reexport': 'blender --background nacre-basalt.blend --threads 4 --python-exit-code 1 --python build.py -- --export',
    'runtime': 'src/levels/nacre/environment/basalt.js',
    'triangles': {name: len(data['indices']) // 3 for name, data in kit.items()},
    'sha256': {f.name: hashlib.sha256(f.read_bytes()).hexdigest()
               for f in (Path(__file__), SCENE, ASSET)},
}
(HERE / 'PROVENANCE.json').write_text(json.dumps(record, indent=2) + '\n')
print(ASSET, record['sha256'][ASSET.name])
