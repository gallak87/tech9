"""Blender building components for the Nightweir editor kit.

assets/editor/nightweir/build-kit.py extracts the named functions and every
material assignment from this module. It owns the five recipes and all file
output. The defaults here also support direct use in a Blender session.
"""

import math
import random

import bmesh
import bpy
from mathutils import Vector

UP = Vector((0, 1, 0))
faces = [
    (0, 2, 3, 1),
    (4, 5, 7, 6),
    (0, 1, 5, 4),
    (2, 6, 7, 3),
    (0, 4, 6, 2),
    (1, 3, 7, 5),
]
objects = []
solids = []
lights = []


def representative_collision(name, c, dims, axes, first_solid):
    """Keep the individual solid faces and openings, as the kit exporter does."""


def xyz(p):
    return (p[0], -p[2], p[1])


def material(name, color, rough=0.65, metal=0, emit=0):
    m = bpy.data.materials.new('Nightweir / ' + name)
    m.use_nodes = True
    m.diffuse_color = (*color, 1)
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    p.inputs['Emission Color'].default_value = (*color, 1)
    p.inputs['Emission Strength'].default_value = emit
    return m


concrete = material('weathered precast', (0.32, 0.38, 0.39), 0.85)
aggregate = material('damp retaining stone', (0.15, 0.2, 0.22), 0.9)
bedrock = material('wet gorge bedrock', (0.17, 0.2, 0.19), 0.96)
steel = material('oxide machinery', (0.28, 0.11, 0.055), 0.48, 0.63)
enamel = material('sluice enamel', (0.055, 0.13, 0.15), 0.48, 0.45)
wear = material('rubbed steel contacts', (0.34, 0.36, 0.34), 0.4, 0.62)
iron = material('blackened ironwork', (0.035, 0.065, 0.078), 0.36, 0.75)
glass = material('recessed blue glass', (0.028, 0.073, 0.087), 0.2, 0.45)
warm = material('occupied amber rooms', (0.85, 0.46, 0.16), 0.4, 0.1, 0.55)
limestone = material('weathered limestone trim', (0.39, 0.34, 0.27), 0.79)
dim = material('occupied pale rooms', (0.35, 0.46, 0.43), 0.5, 0.1, 0.24)
fixture = material('shielded warm fixtures', (0.85, 0.46, 0.16), 0.4, 0.1, 0.55)
sandstone = material('weathered service stone', (0.3, 0.25, 0.19), 0.86)
brick = material('weathered fired brick', (0.85, 0.72, 0.59), 0.88)
plaster = material('warm ivory limestone plaster', (0.69, 0.65, 0.52), 0.9)
zinc = material('weathered zinc roofing', (0.55, 0.59, 0.6), 0.64, 0.35)
deposits = material('return contact deposits', (0.035, 0.05, 0.045), 1)
leaf = material('terrace planting', (0.03, 0.085, 0.056), 0.95)


def mesh(name, vs, fs, m, solid=False, bevel=0):
    # Keep build pieces as plain arrays. Creating thousands of Blender datablocks
    # needlessly reevaluates the scene; the final authored city remains editable.
    bm = bmesh.new()
    verts = [bm.verts.new(xyz(v)) for v in vs]
    for f in fs:
        bm.faces.new([verts[i] for i in f])
    if not name.startswith('continuous inhabited gorge landform'):
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))

    def record():
        bm.verts.ensure_lookup_table()
        bm.verts.index_update()
        return {
            'name': name,
            'vertices': [tuple(v.co) for v in bm.verts],
            'faces': [tuple((v.index for v in f.verts)) for f in bm.faces],
            'material': m,
        }

    if solid:
        solids.append(record())
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    o = record()
    objects.append(o)
    bm.free()
    return o


def box(name, c, dims, m, axes=None, solid=False, bevel=0):
    c = Vector(c)
    ax, ay, az = axes or (Vector((1, 0, 0)), UP, Vector((0, 0, 1)))
    w, h, d = dims
    pane = m in [glass, warm, dim] and any(
        key in name for key in [
            'window',
            'glazing',
            'room light',
            'occupied light',
            'door light',
            'wheelhouse glass',
            'stairwell',
            'clerestory',
        ]
    )
    pane_axes = (ax, ay)
    pane_dims = (w, h)
    if pane and (not solid) and (not bevel):
        # Glazing sits inside a real reveal. Its hidden thin box sides add no useful
        # silhouette; two facing panes preserve either elevation at one third the
        # triangles and retain correctly oriented normals for reflected interiors.
        directions = (ax, ay, az)
        thin = min(range(3), key=lambda i: dims[i])
        horizontal, vertical = {0: (2, 1), 1: (0, 2), 2: (0, 1)}[thin]
        pane_axes = (directions[horizontal], directions[vertical])
        pane_dims = (dims[horizontal], dims[vertical])
        normal = directions[thin]
        vs = [
            tuple(c + pane_axes[0] * x + pane_axes[1] * y + normal * z)
            for z in [-dims[thin] / 2, dims[thin] / 2]
            for y in [-pane_dims[1] / 2, pane_dims[1] / 2]
            for x in [-pane_dims[0] / 2, pane_dims[0] / 2]
        ]
        o = mesh(name, vs, [(0, 2, 3, 1), (4, 5, 7, 6)], m)
    else:
        vs = [
            tuple(c + ax * x + ay * y + az * z)
            for y in [-h / 2, h / 2]
            for z in [-d / 2, d / 2]
            for x in [-w / 2, w / 2]
        ]
        o = mesh(name, vs, faces, m, solid, bevel)
    if pane and m in [warm, dim]:
        # Neighboring rooms share a restrained illumination band. Public galleries
        # and working entrances remain the brighter inhabited anchors; upper rooms
        # no longer form a uniformly luminous checkerboard across every elevation.
        cluster = math.sin(round(c.x / 9) * 13.71 + math.floor(c.y / 7.3) * 73.13 + round(c.z / 9) * 31.17) * 43758.5453
        variation = cluster - math.floor(cluster)
        public = any(
            key in name.lower() for key in [
                'shopfront',
                'court lower gallery',
                'court entry rooms',
                'service cabin',
                'control station',
                'gallery occupied window',
            ]
        )
        o['emission_level'] = 0.7 + 0.3 * variation if public else 0.26 + 0.6 * variation
    if pane:
        o['uvs'] = [
            ((Vector((v[0], v[2], -v[1])) - c).dot(pane_axes[0]) / pane_dims[0] + 0.5,
             (Vector((v[0], v[2], -v[1])) - c).dot(pane_axes[1]) / pane_dims[1] + 0.5)
            for v in o['vertices']
        ]
    return o


def cylinder(name, c, r, depth, m, axis=Vector((0, 1, 0)), n=24, solid=False):
    c = Vector(c)
    u = axis.cross(UP)
    if u.length < 0.01:
        u = Vector((1, 0, 0))
    u.normalize()
    v = axis.cross(u).normalized()
    vs = []
    for end in [-depth / 2, depth / 2]:
        for i in range(n):
            vs.append(tuple(
                c + axis * end
                + u * (r * math.cos(i * math.tau / n))
                + v * (r * math.sin(i * math.tau / n))
            ))
    fs = [
        tuple(reversed(range(n))), tuple(range(n, 2 * n))
    ] + [
        (i, (i + 1) % n, (i + 1) % n + n, i + n)
        for i in range(n)
    ]
    o = mesh(name, vs, fs, m, solid)
    # Preserve the simple physical hull, but split the visual caps from the side
    # rings. Analytic radial normals make even distant 16-sided pressure mains
    # round while the two end caps retain their correct flat shading.
    o['vertices'] = [xyz(v) for v in vs + vs]
    o['faces'] = [
        (i, (i + 1) % n, (i + 1) % n + n, i + n)
        for i in range(n)
    ] + [
        tuple(reversed(range(2 * n, 3 * n))), tuple(range(3 * n, 4 * n))
    ]
    o['normals'] = [
        xyz(u * math.cos(i * math.tau / n) + v * math.sin(i * math.tau / n))
        for end in range(2) for i in range(n)
    ] + [xyz(-axis)] * n + [xyz(axis)] * n
    o['smooth'] = True
    return o


def arch(name, c, width, height, thickness, depth, m, axes, solid=False):
    along, up, out = axes
    c = Vector(c)
    vs = []
    fs = []
    n = 16
    # A real elliptical voussoir ring, with an open centre and solid side reveals.
    for z in [-depth / 2, depth / 2]:
        for i in range(n + 1):
            a = math.pi * i / n
            for inset in [0, thickness]:
                vs.append(tuple(
                    c + along * ((width / 2 - inset) * math.cos(a))
                    + up * ((height - inset) * math.sin(a))
                    + out * z
                ))
    stride = (n + 1) * 2
    for i in range(n):
        k = i * 2
        fs.extend([
            (k, k + 2, k + 3, k + 1),
            (stride + k + 1, stride + k + 3, stride + k + 2, stride + k),
            (k, stride + k, stride + k + 2, k + 2),
            (k + 1, k + 3, stride + k + 3, stride + k + 1),
        ])
    fs.extend([(0, 1, stride + 1, stride), (2 * n, stride + 2 * n, stride + 2 * n + 1, 2 * n + 1)])
    return mesh(name, vs, fs, m, solid)


# Human-scale windows stay subordinate to clear building masses. Whole wings
# change height and footprint; repeated floor-stack silhouettes are avoided.
def frontage(name, c, w, h, d, axes, kind, seed):
    along, up, out = axes
    fr = random.Random(seed)
    floor_h = 3.65 if kind == 'residential' else 4.2
    floor_count = max(2, int((h - 5) / floor_h))
    base = -h / 2 + 4.2
    elevations = [(-out, along, w, d / 2), (along, out, d, w / 2), (-along, -out, d, w / 2)]
    if 'attached street block' in name and 'setback' not in name:
        # The side walls are shared with the adjoining lot. Spend geometry on the
        # two occupied street elevations, not thousands of buried window boxes.
        elevations = [(-out, along, w, d / 2), (out, -along, w, d / 2)]
    for face_i, (normal, tangent, span, offset) in enumerate(elevations):
        fa = (tangent, up, -normal)
        pitch = 4.1 if kind == 'residential' else 5.1
        cols = max(2, int((span - 4) / pitch))
        pitch = (span - 4) / cols
        face = c + normal * (offset + 0.13)
        for floor_i in range(floor_count):
            y = base + floor_i * floor_h
            # Paired service floors and subtle changes in bay rhythm break identical grids.
            for col in range(cols):
                if kind == 'municipal' and floor_i < 2 and (col % 3 == 1):
                    continue
                x = (col - (cols - 1) / 2) * pitch
                q = face + tangent * x + up * y
                opening_w = 1.7 if kind == 'residential' else 2.35
                opening_h = 2.15 if kind == 'residential' else 2.55
                box(name + ' window reveal', q, (opening_w + 0.38, opening_h + 0.38, 0.32), iron, fa)
                lit = fr.random() > (0.48 if kind == 'residential' else 0.7)
                color = warm if lit and fr.random() > 0.19 else dim if lit else glass
                box(name + ' occupied window', q + normal * 0.19, (opening_w, opening_h, 0.045), color, fa)
                if (col + floor_i) % 4 == 0:
                    box(name + ' window central mullion', q + normal * 0.23, (0.07, opening_h, 0.08), iron, fa)
            if floor_i in [0, 5, 11, 17]:
                box(
                    name + ' projecting string course',
                    face + up * (y - 1.6) + normal * 0.25,
                    (span + 0.5, 0.28, 0.7),
                    limestone,
                    fa,
                )
        # Tall shallow piers organize groups of small rooms, rather than each floor
        # getting the giant protruding slab which made the old town look miniature.
        for col in range(0, cols + 1, 3):
            x = -span / 2 + 2 + col * pitch
            box(name + ' grouped facade pier', face + tangent * x + up * 0.8, (0.46, h - 2, 0.5), limestone, fa)
        if face_i == 0 and kind == 'residential':
            for col in [1, max(2, cols - 2)]:
                x = (col - (cols - 1) / 2) * pitch
                for floor_i in range(2, floor_count, 3):
                    q = face + tangent * x + up * (base + floor_i * floor_h - 1.35) + normal * 1.0
                    box(name + ' private balcony floor', q, (3.1, 0.22, 2.2), concrete, fa)
                    box(name + ' private balcony parapet', q + up * 0.6 + normal * 1.0, (3.1, 1.0, 0.13), iron, fa)
    # Recessed commercial/service bases are real shadow pockets below the small
    # window grid. Door openings use normal human dimensions.
    front = c - out * (d / 2 + 0.3) + up * (-h / 2 + 1.9)
    for j in range(max(2, int(w / 8))):
        q = front + along * ((j - (max(2, int(w / 8)) - 1) / 2) * 7.5)
        box(name + ' shopfront reveal', q, (4.6, 3.4, 0.4), iron, axes)
        box(name + ' shopfront glazing', q - out * 0.25, (4.1, 2.8, 0.05), glass if j % 3 else dim, axes)
        box(name + ' entrance canopy', q + up * 2.1 - out * 1.2, (5.4, 0.24, 2.5), iron, axes)
    roof = c + up * (h / 2)
    for side in [-1, 1]:
        box(name + ' parapet end', roof + along * (side * w / 2) + up * 0.55, (0.32, 1.1, d), aggregate, axes)
        box(name + ' parapet front and back', roof + out * (side * d / 2) + up * 0.55, (w, 1.1, 0.32), aggregate, axes)
    box(
        name + ' stair enclosure',
        roof + along * (w * 0.21) + out * (d * 0.12) + up * 1.8,
        (7, 3.6, 8),
        concrete,
        axes,
        True,
        0.12,
    )
    for j in range(2):
        box(
            name + ' roof plant',
            roof + along * (-w * 0.22) + out * (-d * 0.2 + j * 5) + up * 0.7,
            (3.1, 1.4, 3.1),
            iron,
            axes,
        )


def urban_wing(name, base, w, h, d, axes, kind, seed):
    c = base + UP * (h / 2)
    box(name + ' primary masonry', c, (w, h, d), concrete if seed % 3 else sandstone, axes, True, 0.17)
    frontage(name, c, w, h, d, axes, kind, seed)
    if seed % 3 == 1:
        # The upper wing steps back and off centre, changing the skyline in bulk.
        top = base + UP * h + axes[0] * (w * 0.17) + axes[2] * (d * 0.12)
        th = 10.95
        box(name + ' setback upper wing', top + UP * (th / 2), (w * 0.62, th, d * 0.65), concrete, axes, True, 0.12)
        frontage(name + ' setback', top + UP * (th / 2), w * 0.62, th, d * 0.65, axes, kind, seed + 91)


def inhabited_bays(name, base, w, h, d, axes, family, seed):
    # A load-bearing rear range, real piers and occupied projecting room bays.
    # Open galleries have five metres of visible depth, not lines painted onto
    # a solid front wall. Reservoir brick works and ivory terrace housing share
    # human floor sizes but have deliberately different mass/roof rhythms.
    first_solid = len(solids)
    along, up, out = axes
    industrial = family == 'lock'
    floor_h = 4.2 if industrial else 3.65
    floors = max(4, int(h / floor_h))
    h = floors * floor_h
    bay_count = max(3, int(w / (15 if industrial else 13)))
    pitch = w / bay_count
    skin = brick if industrial else plaster
    rear_depth = max(12, d - 11)
    box(
        name + ' inhabited rear loadbearing range',
        base + out * 5.5 + up * h / 2,
        (w, h, rear_depth),
        skin,
        axes,
        True,
        0.13,
    )
    front = base - out * (d / 2)
    recess = front + out * 6.0
    for bay in range(bay_count):
        x = -w / 2 + (bay + 0.5) * pitch
        bc = base + along * x
        # Higher end pavilions and offset mid-bays give the complete assembly a
        # stepped silhouette; individual floors never become giant floating slabs.
        extra = 2 if (bay + seed) % 5 == 0 else 0
        if extra:
            top = base + along * x + out * (d * 0.12) + up * (h + extra * floor_h / 2)
            box(
                name + ' raised inhabited end pavilion',
                top,
                (pitch - 0.5, extra * floor_h, d * 0.7),
                skin,
                axes,
                True,
                0.12,
            )
            for floor_i in range(extra):
                for column in [-1, 1]:
                    q = (
                        top + along * (column * pitch * 0.2)
                        - out * (d * 0.35 + 0.12)
                        + up * ((floor_i - (extra - 1) / 2) * floor_h)
                    )
                    box(name + ' pavilion window reveal', q, (2.4, 2.8, 0.3), iron, axes)
                    box(
                        name + ' pavilion occupied window',
                        q - out * 0.17,
                        (2.0, 2.4, 0.05),
                        dim if (bay + column) % 3 else warm,
                        axes,
                    )
        enclosed = (bay + seed) % 3 != 1
        if enclosed:
            # These room volumes stand proud of the gallery line by 3–6 m. Their
            # side reveals remain visible as the player passes the front elevation.
            projection = 3.2 if industrial else 5.2 if bay % 2 else 2.4
            front_depth = 9 + projection
            front_base = front + out * (front_depth / 2 - 2.8)
            cap_h = h - (floor_h * 2 if bay % 3 == 0 else 0)
            box(
                name + ' projecting occupied room volume',
                front_base + along * x + up * (cap_h / 2),
                (pitch - 3.8, cap_h, front_depth),
                plaster if industrial and bay % 4 == 0 else skin,
                axes,
                True,
                0.12,
            )
            face = front_base + along * x - out * (front_depth / 2 + 0.13)
            for floor_i in range(int(cap_h / floor_h)):
                for column in [-1, 1]:
                    q = face + along * (column * (pitch - 3.8) * 0.24) + up * (2.0 + floor_i * floor_h)
                    ww = 2.8 if industrial else 2.0
                    box(name + ' room window deep reveal', q, (ww + 0.42, 2.8, 0.4), iron, axes)
                    box(
                        name + ' occupied room window',
                        q - out * 0.22,
                        (ww, 2.35, 0.05),
                        warm if (bay + floor_i + column + seed) % 4 == 0 else dim if floor_i % 3 == 1 else glass,
                        axes,
                    )
            box(
                name + ' room volume parapet',
                face + up * (cap_h + 0.55) + out * 0.3,
                (pitch - 3.5, 1.1, 0.65),
                limestone,
                axes,
            )
        else:
            # A full-height occupied access recess, with actual decks, railings and
            # framed rooms behind it. The void is deep enough to read at race speed.
            box(
                name + ' gallery rear loadbearing wall',
                front + along * x + out * 8.4 + up * h / 2,
                (pitch - 2.4, h, 4.8),
                skin,
                axes,
                True,
            )
            for floor_i in range(floors):
                y = floor_i * floor_h
                box(
                    name + ' recessed access gallery deck',
                    front + along * x + out * 2.8 + up * (y + 0.12),
                    (pitch - 2.5, 0.32, 7.4),
                    concrete,
                    axes,
                    True,
                )
                box(
                    name + ' access gallery balustrade',
                    front + along * x - out * 0.65 + up * (y + 1.0),
                    (pitch - 2.7, 0.7, 0.15),
                    iron,
                    axes,
                )
                for column in [-1, 1]:
                    q = recess + along * (x + column * pitch * 0.22) + up * (y + 2.0)
                    box(name + ' gallery rear room reveal', q, (2.3, 2.8, 0.3), iron, axes)
                    box(
                        name + ' gallery rear occupied window',
                        q - out * 0.18,
                        (1.9, 2.35, 0.05),
                        warm if (bay + floor_i + seed) % 3 == 0 else glass,
                        axes,
                    )
                for post in [-0.44, 0.44]:
                    box(
                        name + ' gallery railing upright',
                        front + along * (x + pitch * post) - out * 0.65 + up * (y + 0.8),
                        (0.12, 1.4, 0.18),
                        iron,
                        axes,
                    )
        pier = front + along * (-w / 2 + bay * pitch) + out * 1.4 + up * h / 2
        box(
            name + ' structural brick pier' if industrial else name + ' limestone gallery pier',
            pier,
            (2.4 if industrial else 1.5, h + 1, 8.4),
            brick if industrial else limestone,
            axes,
            True,
            0.12,
        )
    # A continuous open ground-level route ties the irregular bays together.
    box(
        name + ' continuous sheltered access street',
        front - out * 4 + up * 1.25,
        (w + 1, 0.5, 6.5),
        limestone,
        axes,
        True,
    )
    for j in range(0, bay_count, 3):
        q = front + along * (-w / 2 + (j + 0.5) * pitch) - out * 3
        box(name + ' entrance weather hood', q + up * 4.1, (pitch * 0.58, 0.3, 4.5), iron, axes)
    # Broad roof separation is a construction cue, not another grid ornament.
    box(
        name + ' setback roof service spine',
        base + out * (d * 0.26) + up * (h + 1.6),
        (w * 0.72, 3.2, d * 0.24),
        iron if industrial else plaster,
        axes,
        True,
        0.12,
    )
    representative_collision(name, base + up * ((h + 11) / 2), (w + 3, h + 12, d + 17), axes, first_solid)


def generating_hall(name, base, w, d, axes, seed):
    along, up, out = axes
    h = 24
    c = base + up * h / 2
    box(name + ' heavy base', base + up * 2, (w, 4, d), aggregate, axes, True, 0.45)
    box(name + ' brick generator volume', c, (w, h, d), brick, axes, True, 0.3)
    # Unequal high bay massing, with a clerestory and real external buttresses.
    roof = base + up * h
    box(name + ' raised crane bay', roof + up * 5 + out * d * 0.16, (w * 0.8, 10, d * 0.55), concrete, axes, True, 0.2)
    for side in [-1, 1]:
        for k in range(max(4, int(w / 12))):
            x = (k - (max(4, int(w / 12)) - 1) / 2) * 11.8
            q = c + along * x + out * (side * d / 2)
            box(name + ' hall structural buttress', q, (1.8, h + 3, 2.5), aggregate, axes, True, 0.2)
            for column in [-1, 0, 1]:
                for row in [-1, 1]:
                    pane = q + up * (5 + row * 2.15) + along * (column * 2.45) + out * (side * 1.32)
                    box(
                        name + ' industrial clerestory glazing',
                        pane,
                        (2.23, 4.05, 0.05),
                        dim if (k + seed + column) % 4 == 0 else glass,
                        axes,
                    )
            for mullion in [-3.65, -1.22, 1.22, 3.65]:
                box(
                    name + ' hall glazing mullion',
                    q + up * 5 + along * mullion + out * (side * 1.4),
                    (0.15, 9, 0.18),
                    iron,
                    axes,
                )
            box(name + ' hall glazing transom', q + up * 5 + out * (side * 1.4), (7.5, 0.18, 0.18), iron, axes)
    for k in range(4):
        z = -d / 2 + k * d / 4
        vs = [
            tuple(roof + along * x + out * zz + up * y)
            for x in [-w / 2, w / 2]
            for zz, y in [(z, 1), (z + d / 4, 6), (z + d / 4, 1)]
        ]
        mesh(
            name + ' repeated northlight roof', vs,
            [(0, 1, 4, 3), (1, 2, 5, 4), (0, 3, 5, 2), (0, 2, 1), (3, 4, 5)],
            zinc, True,
        )
        panes = max(2, int((w - 3) / 3.2))
        pitch = (w - 3) / panes
        for pane in range(panes):
            q = roof + out * (z + d / 4 + 0.06) + up * 3.4 + along * ((pane - (panes - 1) / 2) * pitch)
            box(name + ' northlight clerestory', q, (pitch - 0.16, 4, 0.05), glass, axes)
    for k in [-0.25, 0.25]:
        q = base + along * (w * k) - out * (d / 2 + 0.3) + up * 5
        box(name + ' service roll door', q, (8, 10, 0.4), enamel, axes)
        box(name + ' door steel lintel', q + up * 5.3, (9, 0.7, 1.2), iron, axes)


def entry_fixture(name, base, along, out, power=900):
    q = base + UP * 8 - out * 2
    box(name + ' shielded entry bracket', q + out * 0.8, (0.25, 0.3, 2.1), iron, (along, UP, out))
    box(name + ' shielded entry hood', q, (1.8, 0.45, 1.2), iron, (along, UP, out))
    box(name + ' shielded entry lens', q - UP * 0.24, (1.3, 0.08, 0.7), fixture, (along, UP, out))
    lights.append({'p': list(q - UP * 1.0 - out * 0.4), 'power': power, 'color': '#ffd1a0', 'pocket': True})


def occupied_gallery(name, base, width, depth, axes, seed):
    along, up, out = axes
    box(
        name + ' occupied gallery rear',
        base + out * (depth * 0.33) + up * 5.5,
        (width, 11, depth * 0.34),
        aggregate,
        axes,
        True,
        0.16,
    )
    for j in range(max(3, int(width / 7))):
        pitch = width / max(3, int(width / 7))
        x = (j - (max(3, int(width / 7)) - 1) / 2) * pitch
        q = base + along * x + up * 4 - out * 0.2
        box(name + ' gallery recessed window frame', q, (3.6, 4.8, 0.4), iron, axes)
        box(
            name + ' gallery occupied window',
            q - out * 0.23,
            (2.8, 3.4, 0.06),
            warm if (j + seed) % 3 == 0 else glass,
            axes,
        )
        box(
            name + ' gallery column',
            base + along * (x - pitch / 2) - out * (depth * 0.42) + up * 5.4,
            (0.7, 10.8, 0.7),
            limestone,
            axes,
            True,
            0.06,
        )
    box(name + ' sheltered gallery roof', base + up * 11.2, (width + 1, 1.1, depth), concrete, axes, True, 0.12)
    box(name + ' gallery roof parapet', base + up * 12 - out * (depth * 0.48), (width, 0.6, 0.5), aggregate, axes)
    box(
        name + ' gallery public walkway',
        base - out * (depth * 0.35) + up * 0.3,
        (width, 0.6, depth * 0.7),
        limestone,
        axes,
        True,
    )
    entry_fixture(name, base - out * (depth * 0.3), along, out, 1000)


def pressure_gallery(name, base, width, depth, axes, seed):
    first_solid = len(solids)
    along, up, out = axes
    front = base - out * (depth / 2)
    bay_count = max(3, int(width / 15))
    pitch = width / bay_count
    box(
        name + ' brick pressure-control rear range',
        base + out * 5 + up * 7.4,
        (width, 14.8, depth - 10),
        brick,
        axes,
        True,
        0.12,
    )
    # Six metres between exposed structure and occupied control rooms makes the
    # working edge legible from above, below and through the banked roll.
    for bay in range(bay_count + 1):
        q = front + along * (-width / 2 + bay * pitch) + out * 1.3
        box(name + ' loadbearing gallery pier', q + up * 9.8, (1.8, 19.6, 8.6), concrete, axes, True, 0.12)
    for floor_i in range(3):
        y = 1.2 + floor_i * 4.2
        box(
            name + ' continuous maintenance gallery',
            front + out * 2.3 + up * y,
            (width, 0.35, 7.2),
            concrete,
            axes,
            True,
        )
        box(name + ' thin steel gallery rail', front - out * 1.1 + up * (y + 0.85), (width, 0.7, 0.16), iron, axes)
        for bay in range(bay_count):
            x = -width / 2 + (bay + 0.5) * pitch
            for column in [-1, 1]:
                q = front + along * (x + column * pitch * 0.2) + out * 5.05 + up * (y + 1.9)
                box(name + ' control room window reveal', q, (2.7, 2.8, 0.35), iron, axes)
                box(
                    name + ' control room occupied window',
                    q - out * 0.2,
                    (2.25, 2.4, 0.05),
                    warm if (bay + floor_i + seed) % 3 == 0 else glass,
                    axes,
                )
            q = front + along * x - out * 1.1 + up * (y + 0.9)
            box(name + ' gallery rail post', q, (0.12, 1.5, 0.18), iron, axes)
    # Twin pressure mains terminate at visible valve chambers, with saddles on
    # the gallery roof rather than unsupported pipes hovering beside the road.
    roof = base + up * 15.1
    box(name + ' heavy pressureworks roof deck', roof, (width + 1, 1.0, depth + 2), concrete, axes, True, 0.1)
    for dz in [-3.5, 4.0]:
        q = roof + out * dz + up * 3.0
        cylinder(name + ' supported transfer pressure main', q, 2.25, width, steel, along, 16, True)
        for x in [-width * 0.36, 0, width * 0.36]:
            box(name + ' pipe saddle', roof + out * dz + along * x + up * 0.8, (1.3, 2.6, 5.2), aggregate, axes, True)
            cylinder(name + ' expansion collar', q + along * x, 2.55, 0.65, iron, along, 16)
    if seed % 3 == 0:
        q = base + along * (width * 0.27) + out * 2
        box(name + ' ivory valve control room', q + up * 24, (12, 10, 13), plaster, axes, True, 0.12)
        for j in [-1, 1]:
            window = q + along * (j * 3) - out * 6.7 + up * 24
            box(name + ' valve house window reveal', window, (3.5, 2.8, 0.3), iron, axes)
            box(name + ' valve house occupied window', window - out * 0.2, (3, 2.3, 0.05), dim, axes)
    entry_fixture(name + ' inhabited service entrance', front - out * 1, along, out, 1100)
    representative_collision(name, base + up * 15, (width + 3, 31, depth + 14), axes, first_solid)
