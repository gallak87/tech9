"""Finish the old oak above its carved passage. Run after build_canopy.py.

blender -b --factory-startup -P build_old_growth.py -- /path/ancient-oak-v1.blend
Rerun directly on the finished source to iterate on the crown without Sapling.
"""
import hashlib
import json
import math
from pathlib import Path
import random
import sys

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from build_canopy import WOOD, FOLIAGE

# Attachment node on each sculpted leader, bearing around Y, reach and rise.
# Keep the open slot between west and high leaders. The low roof wraps the
# eastern counterweight rather than tracing the silhouette of the upper crown.
LIMBS = [
    (0, 6, 170, 220, 55), (0, 7, 223, 224, 41),
    (1, 2, 22, 224, 65), (1, 3, -36, 193, 75),
    (2, 1, 58, 184, 66), (2, 2, 110, 210, 78),
    (3, 2, -108, 188, 56), (3, 3, -61, 171, 68),
    (10, 1, 139, 169, 30), (13, 1, 8, 189, 47),
    (16, 1, 58, 159, 75), (19, 1, -152, 184, 83),
]


def grow(p):
    # Preserve all carved vertices and their neighbours through the exit.
    h = max(0, p.z - 236)
    blend = min(1, h / 165)
    spread = 1 + .43 * blend * blend * (3 - 2 * blend)
    # Carry a sinuous exterior rib down the west leader. Feather it to
    # zero below the high lip of the entrance and outside the exit quadrant.
    angle = math.atan2(p.y, p.x)
    ridge = .5 + .5 * math.cos(4 * angle - p.z * .014)
    taper = math.sin(math.pi * min(1, max(0, (p.z - 136) / 187))) ** 2
    west = max(0, min(1, (-p.x + p.y - 15) / 110))
    flare = taper * west * (.13 + .27 * ridge)
    lean = h * .154 + 17 * west * taper
    stagger = 38 * math.sin(angle + .2) * blend * blend
    return Vector((p.x * (spread + flare) - lean,
                   p.y * (spread + flare) + 13 * math.sin(h * .013),
                   p.z + .65 * h * h / (h + 37) + stagger))


def from_y_up(p):
    return Vector((p.x, -p.z, p.y))


def to_y_up(p):
    return (p.x, p.z, -p.y)


def dress(data):
    anchors = data.attributes["_WIND_ANCHOR"].data
    gradients = data.attributes["_WIND_GRADIENT"].data
    phase = data.attributes["_WIND_PHASE"].data
    colors = data.color_attributes.active_color.data
    for vertex in data.vertices:
        i = vertex.index
        p = from_y_up(anchors[i].vector)
        root = grow(p)
        # Scale complete curved fans about their own wood attachment; never
        # scale the offsets into the wind field or detach the base.
        factor = 2.23 + .63 * math.sin(phase[i].value * 3 + p.x * .04)
        vertex.co = root + (vertex.co - p) * factor
        anchors[i].vector = to_y_up(root)
        gradients[i].vector /= factor
        warmth = .5 + .5 * math.sin(root.z * .023 + root.x * .037)
        colors[i].color = (.78 + warmth * .52, 1.07 + .23 * warmth, .93 - .34 * warmth, 1)


def extend(shape, wood, leaf, collection, trunk):
    rng = random.Random(29671)
    sprays = FOLIAGE.Surface()
    sites = []
    arms = []

    def sweep(points, radii, sides):
        samples = [dict(center=p, radius=r) for p, r in zip(points, radii)]
        arms.append(WOOD.sweep(f"Scaffold {len(arms)}", samples, sides, 6.5, collection, [wood.data.materials[0]]))

    up = Vector((0, 0, 1))
    for ordinal, (path, node, angle, reach, rise) in enumerate(LIMBS):
        base = grow(WOOD.xyz(shape["paths"][path]["points"][node]["point"]))
        a = math.radians(angle)
        f = Vector((math.cos(a), -math.sin(a), 0))
        s = up.cross(f)
        direction = 1 if ordinal % 2 else -1
        spine = []
        for i in range(9):
            t = i / 8
            offset = s * (direction * 23 * math.sin(5.6 * t) + rng.uniform(-4, 4))
            height = rise * t + 15 * math.sin(t * 5.9) + 39 * t ** 4
            spine.append(base + f * (reach * t * 1.3) + offset + up * height)
        sweep(spine, [20, 17, 14, 13, 10, 8, 5, 3, 1], 9)
        for j in range(3, 9):
            d = (f * rng.uniform(.18, .7) + s * ((-1) ** j) + up * rng.uniform(-.15, .52)).normalized()
            branch = [spine[j], spine[j] + d * 26 + up * 13,
                      spine[j] + d * 53 + f * 14, spine[j] + d * 71 + up * 25 + f * 18]
            sweep(branch, [6.4, 4, 2.4, .65], 6)
            for k in [1, 2, 3]:
                for side in [-1, 1]:
                    axis = (d + f * side * .92 + up * rng.uniform(-.5, .72)).normalized()
                    sites.append((branch[k], axis, 20000 + len(sites)))
    FOLIAGE.sprays(sprays, sites, "near", 7.4)
    # Pockets on the old bark below the new fork give the trunk itself
    # a forest scale. Sample actual exterior vertices around the low arch.
    origin = Vector((-104, 74, 68))
    out = Vector((-.707, .707, 0))
    side = Vector((.707, .707, 0))
    candidates = []
    for v in trunk.data.vertices:
        delta = v.co - origin
        a, b = delta.dot(side), delta.z
        if (-19 < delta.dot(out) < 34 and v.normal.dot(out) > .43
                and 45 < abs(a) < 103 and -14 < b < 141):
            candidates.append(v.co.copy())
    rng.shuffle(candidates)
    patches = []
    for p in candidates:
        if any((x - p).length < 24 for x in patches):
            continue
        patches.append(p)
        tuft = []
        length = rng.uniform(1.45, 2.74)
        for j in range(8):
            axis = out * .56 + side * rng.uniform(-.74, .74) + up * rng.uniform(-1.4, .23)
            tuft.append((p, axis.normalized(), 30000 + len(patches) * 10 + j))
        FOLIAGE.sprays(sprays, tuft, "near", length)
        sites.extend(tuft)
        if len(patches) >= 19:
            break
    spray_mesh = sprays.object("Outer fans")
    for head, parts in [(wood, arms), (leaf, [spray_mesh])]:
        bpy.ops.object.select_all(action="DESELECT")
        bpy.context.view_layer.objects.active = head
        for ob in [head, *parts]:
            ob.select_set(True)
        bpy.ops.object.join()
    return len(sites)


def main():
    path = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
    manifest = path.with_suffix(".json")
    meta = json.loads(manifest.read_text())
    shape = json.loads((HERE / "shape.json").read_text())
    bpy.ops.wm.open_mainfile(filepath=str(path))
    bpy.context.preferences.filepaths.save_version = 0
    original = bpy.data.collections.get("Crown control meshes")
    if not original:
        original = bpy.data.collections.new("Crown control meshes")
        bpy.context.scene.collection.children.link(original)
    outputs = [bpy.data.objects["AncientOak_" + name] for name in ("Bark", "Heartwood", "Twigs", "Leaves")]
    for ob in outputs:
        if ob == outputs[1]:
            continue
        name = "Control " + ob.name
        base = bpy.data.objects.get(name)
        if not base:
            base = ob.copy()
            base.name = name
            original.objects.link(base)
        ob.data = base.data.copy()
        if ob == outputs[3]:
            dress(ob.data)
        else:
            for v in ob.data.vertices:
                v.co = grow(v.co)
        ob.data.update()
    original.hide_render = original.hide_viewport = True
    added = extend(shape, outputs[2], outputs[3], outputs[0].users_collection[0], outputs[0])
    for img in bpy.data.images:
        if img.name == "leaf-spray-v1.png":
            img.filepath = "//../../assets/leaf-spray-v1.png"
    bpy.context.scene["canopyRecipe"] = "//canopy.json"
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)
    bpy.ops.object.select_all(action="DESELECT")
    for ob in outputs:
        ob.select_set(True)
        ob.data.materials.clear()
    bpy.context.view_layer.objects.active = outputs[0]
    glb = path.with_suffix(".glb")
    bpy.ops.export_scene.gltf(filepath=str(glb), export_format="GLB", use_selection=True,
                              export_yup=True, export_apply=True, export_materials="NONE", export_extras=False,
                              export_attributes=True, export_vertex_color="ACTIVE", export_all_vertex_colors=True)
    meta.update(oldGrowthSHA256=hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
                lowerLimbs=len(LIMBS), lowerSprays=added,
                foliageSprays=added + sum(record["sprays"] for record in meta["canopyClusters"]),
                meshes=[dict(name=ob.name, triangles=WOOD.triangles(ob)) for ob in outputs],
                canopyTriangles=sum(WOOD.triangles(ob) for ob in outputs[2:]),
                glbBytes=glb.stat().st_size, glbSHA256=hashlib.sha256(glb.read_bytes()).hexdigest())
    meta["triangles"]["final"] = sum(WOOD.triangles(ob) for ob in outputs)
    manifest.write_text(json.dumps(meta, indent=2) + "\n")
    print("Crown", meta["triangles"], meta["foliageSprays"])


if __name__ == "__main__":
    main()
