"""Blender-authored fractured Saffron sediment scarps.

Run: blender --background --threads 4 --python assets/levels/saffron/build_scarps.py
JSON is the synchronous runtime geometry; BLEND and GLB retain editable/review sources.
Game axes: +Y up; normalized family envelopes fit X +/-1.4, Z +/-1.2, Y -.2..1.
"""
import bpy, bmesh, math, json, hashlib, random
from pathlib import Path
from mathutils import Vector

HERE = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.context.preferences.filepaths.save_version = 0
scene.unit_settings.system = 'METRIC'
scene['purpose'] = 'Fractured connected sediment scarps for Saffron racing middle distance'
scene['runtime_export'] = 'scarps-meshes.json'

material = bpy.data.materials.new('Saffron sediment / exposed bedding and recessed faults')
material.use_nodes = True
material.diffuse_color = (.51, .37, .245, 1)
bsdf = material.node_tree.nodes.get('Principled BSDF')
bsdf.inputs['Roughness'].default_value = .95
color_node = material.node_tree.nodes.new('ShaderNodeVertexColor')
color_node.layer_name = 'Sediment'
material.node_tree.links.new(color_node.outputs['Color'], bsdf.inputs['Base Color'])

# The footprint wraps all the way around the ridge. Deep fissures between
# unequal spurs continue down through the courses of softer sandstone. No
# transverse cut face at either end of the formation.
WALL = [
    (-.51,-.09),(-.70,-.15),(-.72,-.31),(-.51,-.33),(-.39,-.40),
    (-.63,-.49),(-.60,-.60),(-.79,-.65),(-.73,-.74),(-.41,-.76),
    (-.34,-.91),(-.05,-.96),(.08,-.73),(.14,-.84),(.27,-.82),
    (.36,-.70),(.32,-.59),(.44,-.62),(.59,-.45),(.43,-.34),
    (.62,-.33),(.66,-.21),(.84,-.14),(.76,.12),(.54,.14),
    (.64,.30),(.68,.51),(.51,.46),(.50,.63),(.27,.72),
    (.23,.91),(.02,.87),(-.16,.69),(-.25,.75),(-.50,.65),
    (-.55,.51),(-.69,.48),(-.75,.37),(-.47,.20),(-.41,.13),
    (-.74,.17),(-.92,.14),(-.86,-.03),(-.65,-.03),
]
# Elevation and radial extent. Wide dusty toes, shallow lower shelves,
# narrow rust-stained seams and a slaking crown with a broken upper lip.
BEDDING = [
    (-.20,1.27), (.06,1.18), (.24,1.00), (.31,.87),
    (.43,.78), (.46,.84), (.51,.80), (.57,.72),
    (.68,.69), (.72,.62), (.81,.57), (.84,.59),
    (.87,.54), (.93,.50), (.96,.39), (1.,.22),
]
# Coarser fractures weather down into blocks, angular flakes and chips.
# Each piece has a long buried root for seating on steep slopes.
TALUS = [
    ([(-.82,-.33),(-.65,-.85),(-.08,-.79),(.06,-.60),(.30,-.86),
      (.80,-.58),(.63,.28),(.37,.41),(.45,.71),(-.30,.89),(-.68,.76)],
     [(-1.,1.2),(.24,1.05),(.48,.88),(.54,.97),(.85,.88),(1.,.68)]),
    ([(-.86,-.23),(-.5,-.71),(.64,-.52),(.91,.25),(.13,.75),(-.45,.74)],
     [(-1.,1.13),(.49,1.),(1.,.62)]),
    ([(-.96,.12),(-.54,-.62),(.83,-.26),(.41,.79)],
     [(-1.,1.),(.87,.67)]),
]


def game_to_blender(p):
    return (p[0], -p[2], p[1])


def blender_to_game(p):
    return (p.x, p.z, -p.y)


def stone(name, outline, layers, seed, is_wall):
    rng = random.Random(173 + seed)
    verts, faces = [], []
    sides = len(outline)
    tilt = [-.085,.095,-.05][seed] if is_wall else [.28,-.42,.54][seed]
    for i, (x,z) in enumerate(outline):
        # Recessed seams lose more of their cap. Correlated erosion creates
        # long, opposing shear faces instead of independently noisy strata.
        radius = math.hypot(x,z)
        joint = max(0, min(1, (0.82-radius)*2.6))
        spur = math.cos(4*math.atan2(z,x)+2.3*seed)
        crown = (.89 + .06*spur - .16*joint + rng.uniform(-.05,.05)
                 if is_wall else rng.uniform(.74,1.0))
        spread = rng.uniform(.88,1.06)
        for level, (y,width) in enumerate(layers):
            t = max(0,y)
            edge = width * (spread + rng.uniform(-.03,.03))
            if is_wall:
                erosion = .02*math.sin(15*x + seed + t*8) + .01*math.cos(11*z + t*15)
                edge *= 1 + .27*t*spur + erosion + rng.uniform(-.027,.027)
                xx = x*edge + tilt*t + .07*t*math.sin(z*4+seed)
                zz = .88*z*edge - .12*t + .04*t*math.cos(x*3+seed)
                # Low bedding continues horizontally beneath higher faults.
                yy = t*(.81 + tilt*z + erosion) + max(t-.6,0)*(crown-.81)*2.5
            else:
                xx = x*edge + .18*t
                zz = z*edge - .11*t
                yy = t*(crown + tilt*z + .15*x)
            verts.append(game_to_blender((xx, y if y < 0 else yy, zz)))

    count = len(layers)
    for i in range(sides):
        a, b = i*count, ((i+1)%sides)*count
        for j in range(count-1):
            faces.append((a+j,b+j,b+j+1,a+j+1))
    faces.append(tuple(range(0,len(verts),count)))
    if is_wall:
        peak = len(verts)
        verts.append(game_to_blender((tilt,.94,-.1)))
        for i in range(sides):
            faces.append((peak,(i+1)*count-1,((i+1)%sides+1)*count-1))
    else:
        faces.append(tuple(range(count-1,len(verts),count)))

    mesh = bpy.data.meshes.new(name + ' folded strata')
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    obj = bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    obj.data.materials.append(material)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    top = max(v.co.z for v in mesh.vertices)
    for v in mesh.vertices:
        if v.co.z > 0:
            v.co.z /= top
    mesh.update()
    attr = mesh.color_attributes.new(name='Sediment',type='FLOAT_COLOR',domain='CORNER')
    # Baked iron-rich cross-bedding, dark undercuts and mineral salt on
    # exposed lip faces. The shared runtime limestone gives finer relief.
    bands = [.76,.96,1.04,.87,.69,1.,1.1,.96,1.1,.86,.74,1.03,.95,1.,1.07]
    for polygon in mesh.polygons:
        upward = max(0,polygon.normal.z)
        shelter = max(0,-polygon.normal.z)
        course = min(v%count for v in polygon.vertices)
        layer = bands[course] if is_wall and course < len(bands) else .95
        gx,gy,gz = blender_to_game(polygon.center)
        exposure = min(1, math.hypot(gx,gz)*1.5 + .4*upward)
        factor = layer*(.46+.54*exposure)*(1-.60*shelter)*rng.uniform(.85,1.08)
        light = min(1,max(0,.55*upward + .42*gy + .1*seed))
        dark = (.265,.144,.093)
        pale = (.61,.40,.25)
        col = tuple((a+(b-a)*light)*factor for a,b in zip(dark,pale))
        for loop in polygon.loop_indices:
            attr.data[loop].color = (*col,1)
        polygon.use_smooth = False
    return obj


objects = [stone(f'scarp_{i}', WALL, BEDDING, i, True) for i in range(3)]
talus = [stone(f'talus_{i}', profile, layers, i, False) for i,(profile,layers) in enumerate(TALUS)]

# Export per-corner normals/colors so hard fracture faces survive Three.js;
# each family shares one runtime material and one buffer. A triangle list is
# intentional: preserving distinct face normals costs fewer than 6000 triangles.
export={'format':1,'gameAxes':'+X lateral, +Y up, +Z along shelf','families':[], 'talus':[]}
for obj in objects + talus:
 mesh=obj.data;mesh.calc_loop_triangles();col=mesh.color_attributes['Sediment'];positions=[];normals=[];colors=[];indices=[];shared={}
 for tri in mesh.loop_triangles:
  for loop_index in tri.loops:
   loop=mesh.loops[loop_index];v=mesh.vertices[loop.vertex_index]
   position=tuple(round(x,5) for x in blender_to_game(v.co))
   normal=tuple(round(x,5) for x in blender_to_game(tri.normal))
   color=tuple(round(x,5) for x in col.data[loop_index].color[:3])
   key=(*position,*normal,*color)
   if key not in shared:
    shared[key]=len(positions)//3
    positions.extend(position);normals.extend(normal);colors.extend(color)
   indices.append(shared[key])
 export['talus' if obj in talus else 'families'].append({'name':obj.name,'positions':positions,'normals':normals,'colors':colors,'indices':indices})

json_path=HERE/'scarps-meshes.json'
json_path.write_text(json.dumps(export,separators=(',',':'))+'\n')
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'scarps.blend'))
bpy.ops.export_scene.gltf(filepath=str(HERE/'scarps.glb'),export_format='GLB',export_apply=True,export_yup=True,export_normals=True,export_vertex_color='ACTIVE',export_cameras=False,export_lights=False)
manifest={'format':1,'source':'assets/levels/saffron/build_scarps.py','editable':'assets/levels/saffron/scarps.blend','reviewExport':'assets/levels/saffron/scarps.glb','runtime':'assets/levels/saffron/scarps-meshes.json','gameAxes':export['gameAxes'],'families':[],'talus':[],'sha256':{}}
for family in export['families']+export['talus']:
 p=family['positions'];manifest['talus' if family in export['talus'] else 'families'].append({'name':family['name'],'triangles':len(family['indices'])//3,'bounds':{'min':[min(p[i::3]) for i in range(3)],'max':[max(p[i::3]) for i in range(3)]}})
for filename in ['build_scarps.py','scarps.blend','scarps.glb','scarps-meshes.json']:
 manifest['sha256']['assets/levels/saffron/'+filename]=hashlib.sha256((HERE/filename).read_bytes()).hexdigest()
(HERE/'scarps-manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print(json.dumps({'families':manifest['families'],'runtimeBytes':json_path.stat().st_size}))
