"""Reproducible Blender source for the approved Kestrel Concept 01.
Run: blender --background --threads 6 --python assets/ships/kestrel/build_kestrel.py -- --render
Authoring coordinates below are game metres: +Z nose, +Y up. C() maps into
Blender Z-up so the standard glTF exporter returns the declared game axes.
"""
import argparse, hashlib, json, math, struct, subprocess, sys
from collections import defaultdict
import bmesh, bpy
from pathlib import Path
from mathutils import Vector


sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from compress_textures import compress
sys.path.insert(0, str(Path(__file__).resolve().parent))


ROOT = Path(__file__).resolve().parents[3]
SOURCE = ROOT / 'assets/ships/kestrel'
OUTPUT = ROOT / 'public/assets/ships/kestrel'
REVIEW = ROOT / '.experiments/kestrel-blender'
for p in (SOURCE, OUTPUT, REVIEW): p.mkdir(parents=True, exist_ok=True)
args = argparse.ArgumentParser()
args.add_argument('--render', action='store_true')
mode = args.add_mutually_exclusive_group()
mode.add_argument('--study', action='store_true', help='Build fully mapped study under .experiments; leave all production files alone')
args.add_argument('--views', default='front,top,rear,side,underside')
args.add_argument('--samples', default=40, type=int)
args.add_argument('--toktx', help='Khronos toktx executable; compress the final GLB and record its hash')
mode.add_argument('--preview', action='store_true', help='Export geometry and scalar materials into .experiments without baking or replacing the runtime asset')
opts = args.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
if opts.study:
    SOURCE = OUTPUT = ROOT / '.experiments/kestrel-finish-study'
    SOURCE.mkdir(parents=True,exist_ok=True)
if opts.preview:
    OUTPUT=ROOT/'.experiments/kestrel-material-preview'
    OUTPUT.mkdir(parents=True,exist_ok=True)
if opts.toktx and opts.preview:
    args.error('Use --study to inspect compressed maps.')
if opts.toktx:
    version=subprocess.check_output([opts.toktx,'--version'],text=True,stderr=subprocess.STDOUT).strip()
    if version != 'toktx v4.4.2':
        raise ValueError('Kestrel runtime export requires toktx v4.4.2; found '+version)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
for collection in list(bpy.data.collections):
    if not collection.objects: bpy.data.collections.remove(collection)
ship = bpy.data.collections.new('KESTREL | authored components')
bpy.context.scene.collection.children.link(ship)
studio = bpy.data.collections.new('STUDIO | not exported')
bpy.context.scene.collection.children.link(studio)


def C(v): return (v[0], -v[2], v[1])
def move_collection(obj, collection=ship):
    for col in list(obj.users_collection): col.objects.unlink(obj)
    collection.objects.link(obj)
    return obj

def material(name, color, metal=0, rough=.3, emission=None):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color,1)
    if not mat.use_nodes:
        mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color,1)
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Roughness'].default_value = rough
    if emission:
        bsdf.inputs['Emission Color'].default_value = (*emission[0],1)
        bsdf.inputs['Emission Strength'].default_value = emission[1]

    mat.use_backface_culling = True
    return mat


# Linear RGB. The lacquer coat shares the underlying tangent normals.
M = {
    'pearl': material('Kestrel_Ceramic', (.495,.502,.498), .22, .23),
    'pearl2': material('Kestrel_CeramicService', (.255,.302,.335), .42, .30),
    'carbon': material('Kestrel_Graphite', (.038,.051,.063), .32, .32),
    'edge': material('Kestrel_Edge', (.017,.022,.025), .34, .27),
    'vent': material('Kestrel_Recess', (.006,.009,.013), .08, .615),
    'metal': material('Kestrel_Titanium', (.47,.396,.32), .89, .29),
    'darkmetal': material('Kestrel_Mechanism', (.18,.218,.255), .80, .32),
    'machined': material('Kestrel_MachinedLip', (.66,.71,.74), .94, .205),
    'glass': material('Kestrel_Glass', (.012,.041,.056), .055, .153),
    'red': material('Kestrel_Vermilion', (.74,.039,.009), .10, .245),
    'cyan': material('Kestrel_Power', (.02,.20,.24), .28, .23, ((.038,.363,1.),2.55)),
    'dimcyan': material('Kestrel_Standby', (.025,.090,.13), .24, .24, ((.30,.81,1.),1.65)),
}
for key, weight, roughness in [('pearl',.53,.143), ('carbon',.31,.20), ('red',.50,.15),
                               ('pearl2',.35,.19), ('glass',.30,.143)]:
    shader = M[key].node_tree.nodes.get('Principled BSDF')
    shader.inputs['Coat Weight'].default_value = weight
    shader.inputs['Coat Roughness'].default_value = roughness
M['glass'].surface_render_method = 'BLENDED'
M['glass'].node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value = .598


def mesh(name, vertices, faces, mat, bevel=0, smooth=False, segments=1):
    data = bpy.data.meshes.new(name)
    data.from_pydata([C(p) for p in vertices], [], faces)
    data.update()
    bm = bmesh.new()
    bm.from_mesh(data)
    if not any(e.is_boundary for e in bm.edges):
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    if smooth or bevel:
        bm.normal_update()
        for poly in bm.faces:
            poly.smooth = True
        for edge in bm.edges:
            edge.smooth = edge.calc_face_angle(0) < math.radians(43)
    bm.to_mesh(data)
    bm.free()
    obj = bpy.data.objects.new(name, data)
    ship.objects.link(obj)
    data.materials.append(M[mat])
    if bevel:
        mod = obj.modifiers.new('Edge radius', 'BEVEL')
        mod.width = bevel
        mod.segments = segments
        mod.limit_method = 'ANGLE'
        mod.angle_limit = math.radians(30)
        mod.harden_normals = True
        normals = obj.modifiers.new('Panel normals', 'WEIGHTED_NORMAL')
        normals.keep_sharp = True
    return obj


from airframe import build_airframe
from drives import build_drives
from finish import apply_finish

build_drives(mesh)
build_airframe(mesh)
for label, x in [('L', -.955), ('R', .955)]:
    empty = bpy.data.objects.new('Exhaust_' + label, None)
    ship.objects.link(empty)
    empty.location = C((x,.448,-3.23))
    empty.empty_display_type = 'ARROWS'
    empty.empty_display_size = .15
    empty['game_position'] = [x,.448,-3.23]
    empty['game_aft'] = [0,0,-1]

if not opts.preview:
    apply_finish(ship, M, SOURCE / 'textures')

# Metadata and editable source are saved before export-consolidation.
scene=bpy.context.scene
scene['asset']='KESTREL / CONCEPT 01'
scene['coordinate_contract']='Metres; exported +Z nose / +Y up; hover hardware near Y=0'
scene['provenance']='Original lofts and physical materials for Concept 01, 2026-12-11'
scene.unit_settings.system='METRIC';scene.unit_settings.scale_length=1
scene.render.engine='CYCLES';scene.cycles.samples=opts.samples
scene.cycles.use_denoising=True
scene.render.resolution_x=1500;scene.render.resolution_y=1050;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.render.film_transparent=False
scene.view_settings.view_transform='AgX'
if not scene.world.use_nodes:
    scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.28,.31,.34,1)
scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.45

floor_mat=material('Studio graphite floor',(.145,.157,.165),.10,.48)
bpy.ops.mesh.primitive_plane_add(size=200,location=C((0,-.33,0)))
floor=move_collection(bpy.context.object,studio);floor.name='Studio ground | not asset';floor.data.materials.append(floor_mat)

def aim(obj,game_target):obj.rotation_euler=(Vector(C(game_target))-obj.location).to_track_quat('-Z','Y').to_euler()
def area(name,pos,power,size,color,target=(0,.4,0),size_y=None):
    data=bpy.data.lights.new(name,'AREA');data.energy=power;data.color=color
    data.shape='RECTANGLE';data.size=size;data.size_y=size_y or size
    ob=bpy.data.objects.new(name,data);studio.objects.link(ob);ob.location=C(pos);aim(ob,target);return ob
area('Large soft key',(-4,7,4),1450,6,(1,.91,.82),size_y=4)
area('Long canopy reflection',(2,6,1),1050,3,(.78,.87,1),size_y=8)
area('Rear grazing strip',(-2,4,-7),1800,5,(1,.91,.80),size_y=2)
area('Front fill',(5,2,5),500,5,(.79,.88,1),size_y=4)
cam_data=bpy.data.cameras.new('Review camera');cam=bpy.data.objects.new('Review camera',cam_data);studio.objects.link(cam);scene.camera=cam
cam_data.lens=56
cam.location=C((8.6,6.5,10.8));aim(cam,(0,.45,.0))
# Tidy outliner and a useful default editing viewpoint.
for obj in ship.objects:obj.select_set(False)
bpy.context.preferences.filepaths.save_version=0
if not opts.preview:
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE/'kestrel.blend'), relative_remap=False)


# Source saved. Consolidate the evaluated components only for runtime.
groups = defaultdict(list)
anchors = []
source_objects = list(ship.objects)
bpy.ops.object.select_all(action='DESELECT')
for obj in source_objects:
    if obj.type == 'EMPTY':
        anchors.append(obj)
        continue
    groups[obj.data.materials[0].name].append(obj)
    obj.select_set(True)
bpy.context.view_layer.objects.active = next(iter(groups.values()))[0]
bpy.ops.object.convert(target='MESH')
joined = []
for name, objects in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    obj = objects[0]
    obj.name = name + '_Geometry'
    joined.append(obj)
    obj.data.calc_loop_triangles()
    print(name, len(obj.data.loop_triangles), flush=True)
bpy.ops.object.select_all(action='DESELECT')
for obj in joined+anchors:obj.select_set(True)
bpy.context.view_layer.objects.active=joined[0]
bpy.ops.export_scene.gltf(filepath=str(OUTPUT/'kestrel.glb'),export_format='GLB',use_selection=True,export_yup=True,export_vertex_color="ACTIVE",export_apply=False,export_extras=True,export_cameras=False,export_lights=False,export_materials='EXPORT',export_animations=False)
compression=None
if opts.toktx and not opts.preview:
    path=OUTPUT/'kestrel.glb';lossless=path.read_bytes()
    compress(path,path,opts.toktx)
    compression={'encoder':'Khronos KTX-Software toktx 4.4.2','tool':'assets/ships/compress_textures.py',
        'settings':'UASTC quality 3, Zstd 18, full mip chain, upper-left orientation; sRGB color/emissive, linear data; RGB normal normalization without swizzle',
        'runtimeImages':12,'losslessGlbBytes':len(lossless),'losslessGlbSha256':hashlib.sha256(lossless).hexdigest(),
        'runtimeGlbSha256':hashlib.sha256(path.read_bytes()).hexdigest()}
# Read actual evaluated geometry and converted game-frame bounds.
verts=[obj.matrix_world@v.co for obj in joined for v in obj.data.vertices]
game=[(v.x,v.z,-v.y) for v in verts]
bounds={'min':[min(v[k] for v in game) for k in range(3)],'max':[max(v[k] for v in game) for k in range(3)]}
report={'asset':'Kestrel Concept 01','revision':14,'blender':bpy.app.version_string,'axes':'+Z forward, +Y up','bounds':bounds,'dimensions':[bounds['max'][k]-bounds['min'][k] for k in range(3)],'triangles':sum(len(o.data.loop_triangles) for o in joined),'meshes':len(joined),'materials':len(groups),'glbBytes':(OUTPUT/'kestrel.glb').stat().st_size,'anchors':{'Exhaust_L':[-.955,.448,-3.23],'Exhaust_R':[.955,.448,-3.23]},'sourceComponents':len(source_objects),'textureCount':16,'textures':'Embedded original base color, roughness, tangent normal and short-range cavity occlusion maps; editable mapped Blender materials','renderViews':opts.views.split(',') if opts.render else []}
if compression:
    report['compression']=compression
    report['textures']='Embedded mipmapped UASTC KTX2 color, packed roughness/cavity occlusion and RGB tangent normals; original PNG maps and editable Blender materials retained.'
exported=(OUTPUT/'kestrel.glb').read_bytes()
gltf=json.loads(exported[20:20+struct.unpack_from('<I',exported,12)[0]])
assert len(gltf.get('images',[]))==(0 if opts.preview else 12), 'Unexpected texture count'
report['primitives']=sum(len(item['primitives']) for item in gltf['meshes'])
assert report['triangles']<=51544, 'Kestrel exceeds its previous triangle budget'
assert report['primitives']<=13 and report['materials']<=12, 'Kestrel exceeds its submission budget'
for actual,expected in zip(report['dimensions'],[3.37298,1.38174,6.91671]):
    assert abs(actual-expected)<.00001, 'Kestrel no longer fits its approved envelope'
if opts.preview:
    report['textureCount']=0
    report['textures']='Unbaked scalar-material authoring preview; not the runtime asset.'
((OUTPUT if opts.preview else SOURCE)/'asset-manifest.json').write_text(json.dumps(report,indent=2)+'\n')
print('KESTREL_ASSET_REPORT '+json.dumps(report),flush=True)
# Optional review stills use the consolidated asset and the local studio.
if opts.render:
    views={'front':((8.1,5.85,10.3),(0,.4,.0),56),'top':((0,13,.02),(0,.2,.15),52),'rear':((7.5,4.7,-10.3),(0,.47,-.25),56),'side':((12.7,3.1,.45),(0,.45,.15),55),'underside':((7.8,-5.2,9.5),(0,.2,.0),54)}
    for view in opts.views.split(','):
        pos,target,lens=views[view];cam.location=C(pos);aim(cam,target);cam_data.lens=lens
        cam_data.type='PERSP'
        if view=='top':
            cam_data.type='ORTHO';cam_data.ortho_scale=10.85;cam.rotation_euler=(0,0,0);cam.location=C((0,13,.22))
        floor.hide_render=view=='underside'
        if view=='underside':
            area('Underside inspection softbox',(1,-5,1),1300,7,(.9,.95,1),target=(0,0,0))
        scene.render.filepath=str(REVIEW/(view+'.png'))
        bpy.ops.render.render(write_still=True)
        print('KESTREL_RENDER '+view,flush=True)
print('KESTREL_DONE',flush=True)
