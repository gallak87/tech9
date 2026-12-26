"""Build Shrike, Bastion and Needle in Blender. Game axes are +Y up and +Z forward.

From the app root, use -- --ship needle --study --preview for a scalar study,
or -- --toktx /path/to/toktx to publish all three. See assets/ships/README.md.
"""
from collections import defaultdict
from importlib import import_module
import bpy, bmesh, math, json, sys, argparse, hashlib, struct, subprocess
from pathlib import Path
from mathutils import Vector
ROOT = Path(__file__).resolve().parents[2]

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from surface_finish import bake_finish
from clean_finish import crafted_finish
from compress_textures import compress
from fleet_drives import build_drives

# Accepted gameplay envelopes and propulsion attachment points. Keep these
# independent of generated manifests so rebuilding cannot ratchet the limits.
CONTRACTS = {
    'shrike': {
        'triangles': 52324,
        'min': [-2.140000104904175, .011741666123270988, -2.940000057220459],
        'max': [2.140000104904175, 1.5168068408966064, 3.200000047683716],
        'anchors': {'Exhaust_L': [-1.15, .56, -2.955], 'Exhaust_R': [1.15, .56, -2.955]},
    },
    'bastion': {
        'triangles': 50960,
        'min': [-1.8113031387329102, .011741666123270988, -3.2799999713897705],
        'max': [1.8113031387329102, .9223269820213318, 3.328000068664551],
        'anchors': {'Exhaust_L': [-1.28, .51, -3.295], 'Exhaust_R': [1.28, .51, -3.295]},
    },
    'needle': {
        'triangles': 36818,
        'min': [-2.041842460632324, .011741666123270988, -3.490000009536743],
        'max': [2.0418426990509033, 1.486806869506836, 3.5],
        'anchors': {'Exhaust_C': [0, .64, -3.5050000000000003]},
    },
}

def C(v): return (v[0], -v[2], v[1])
# Public primitives for rivals/build_rivals.py. Keep their bevels, shader
# defaults and material binding independent of the player ship generator.
def material(name, color, metal=0, rough=.3, emission=None):
    mat=bpy.data.materials.new(name); mat.diffuse_color=(*color,1); mat.use_nodes=True
    node=mat.node_tree.nodes.get('Principled BSDF')
    node.inputs['Base Color'].default_value=(*color,1)
    node.inputs['Metallic'].default_value=metal
    node.inputs['Roughness'].default_value=rough
    if emission:
        node.inputs['Emission Color'].default_value=(*emission[0],1)
        node.inputs['Emission Strength'].default_value=emission[1]
    if 'Ceramic' in name or 'Glass' in name:
        node.inputs['Coat Weight'].default_value=.68 if 'Glass' in name else .5 if 'Service' in name else .72
        node.inputs['Coat Roughness'].default_value=.055 if 'Glass' in name else .15 if 'Service' in name else .10
    if 'accent' in name:
        node.inputs['Specular IOR Level'].default_value=.30
        node.inputs['Coat Weight'].default_value=.55
        node.inputs['Coat Roughness'].default_value=.13
    return mat

def mesh(name, vertices, faces, mat, bevel=0, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata([C(v) for v in vertices],[],faces)
    data.update()
    bm = bmesh.new(); bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    bm.to_mesh(data); bm.free()
    obj = bpy.data.objects.new(name,data); ship.objects.link(obj)
    obj.data.materials.append(M[mat] if isinstance(mat,str) else mat)
    if smooth or bevel:
        for poly in data.polygons: poly.use_smooth=True
    if bevel:
        mod = obj.modifiers.new('Machined edge radii','BEVEL')
        mod.width=bevel*(1 if name.startswith('Swept tail wing') else {'pearl':1.28,'pearl2':1.28,'machined':.72,'metal':.80}.get(mat,1)); mod.segments=3; mod.affect='EDGES'
        mod.limit_method='ANGLE'; mod.angle_limit=.30
        mod.harden_normals=True
        normals=obj.modifiers.new('Area weighted panel normals','WEIGHTED_NORMAL')
        normals.keep_sharp=True; normals.weight=35
    return obj

def solid(name, outline, thickness, mat, bevel=.01):
    # Extrudes an authored 3D top polygon down by thickness in game Y.
    n=len(outline)
    verts=outline+[(x,y-thickness,z) for x,y,z in outline]
    faces=[tuple(range(n)),tuple(range(n,2*n))]
    faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    return mesh(name,verts,faces,mat,bevel)

def beam(name, a,b,width,depth,mat='darkmetal',bevel=.008):
    # Rectangular beam with oriented section, primarily in XZ plane.
    a,b=Vector(a),Vector(b); axis=(b-a).normalized()
    transverse=Vector((0,1,0)).cross(axis).normalized()
    up=axis.cross(transverse).normalized()
    verts=[]
    for p in (a,b):
        for u,v in ((-1,-1),(-1,1),(1,1),(1,-1)):
            verts.append(tuple(p+transverse*(u*width/2)+up*(v*depth/2)))
    return mesh(name,verts,[(0,1,2,3),(4,7,6,5),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)],mat,bevel)

def line(name,points,radius,mat):
    curve=bpy.data.curves.new(name,'CURVE'); curve.dimensions='3D'
    curve.resolution_u=1; curve.bevel_depth=radius; curve.bevel_resolution=1
    spline=curve.splines.new('POLY'); spline.points.add(len(points)-1)
    for p,co in zip(spline.points,points): p.co=(*C(co),1)
    obj=bpy.data.objects.new(name,curve);ship.objects.link(obj);curve.materials.append(M[mat])
    return obj

OCT=[(-.66,1),(.66,1),(1,.56),(1,-.56),(.66,-1),(-.66,-1),(-1,-.56),(-1,.56)]
def oct_ring(cx,cy,z,rx,ry): return [(cx+x*rx,cy+y*ry,z) for x,y in OCT]
def duct(name,cx,cy,stations,mat,cap_front=True,cap_back=False,bevel=.012):
    verts=[]
    for z,rx,ry in stations:verts+=oct_ring(cx,cy,z,rx,ry)
    faces=[]
    for j in range(len(stations)-1):
        for k in range(8):faces.append((j*8+k,j*8+(k+1)%8,(j+1)*8+(k+1)%8,(j+1)*8+k))
    if cap_front:faces.append(tuple(range(8)))
    if cap_back:faces.append(tuple(range((len(stations)-1)*8,len(stations)*8)))
    return mesh(name,verts,faces,mat,bevel)

def oct_annulus(name,cx,cy,z,outer,inner,mat,bevel=.005,depth=.035):
    verts=oct_ring(cx,cy,z,outer[0],outer[1])+oct_ring(cx,cy,z,inner[0],inner[1])+oct_ring(cx,cy,z+depth,outer[0],outer[1])+oct_ring(cx,cy,z+depth,inner[0],inner[1])
    faces=[]
    for i in range(8):
        j=(i+1)%8
        faces += [(i,j,8+j,8+i),(i,16+i,16+j,j),(8+i,8+j,24+j,24+i),(16+i,24+i,24+j,16+j)]
    return mesh(name,verts,faces,mat,bevel)

def loft(name, stations, mat, cx=0, bevel=.012):
    # z, half-width, shoulder, crown, belly: six planar faces per section.
    vertices=[]
    for z,w,y,top,bottom in stations:
        vertices += [(cx-w,y,z),(cx-w*.60,top,z),(cx+w*.60,top,z),
                     (cx+w,y,z),(cx+w*.77,bottom,z),(cx-w*.77,bottom,z)]
    faces=[tuple(range(5,-1,-1)),tuple(range((len(stations)-1)*6,len(stations)*6))]
    for j in range(len(stations)-1):
        for k in range(6): faces.append((j*6+k,j*6+(k+1)%6,(j+1)*6+(k+1)%6,(j+1)*6+k))
    return mesh(name,vertices,faces,mat,bevel)

def mirrored_panel(name, outline, thickness, mat, bevel=.015):
    for sign in (-1,1):
        solid(name+str(sign),[(sign*x,y,z) for x,y,z in outline],thickness,mat,bevel)

def vent(name,x,y,z,width=.30,length=.7):
    solid(name+' recessed well',[(x-width/2,y,z),(x+width/2,y,z),
        (x+width/2,y,z-length),(x-width/2,y,z-length)],.05,'vent',.008)
    for i in range(7):
        zz=z-.05-i*(length-.12)/6
        # Thin folded sections catch a broad sloping highlight and retain an
        # open dark throat; all points stay inside the former box-bar region.
        profile=[(-.014,-.004),(-.014,.002),(.011,.018),
                 (.015,.014),(-.008,-.001),(-.008,-.004)]
        vertices=[]
        for xx,shift in ((x-width*.43,0),(x+width*.43,-.025)):
            vertices.extend((xx,y+dy,zz+shift+dz) for dz,dy in profile)
        n=len(profile)
        faces=[tuple(range(n)),tuple(range(n,2*n))]
        faces.extend((j,(j+1)%n,(j+1)%n+n,j+n) for j in range(n))
        louvre=mesh(name+' folded louvre',vertices,faces,'darkmetal',.002)
        louvre.modifiers['Machined edge radii'].segments=2

def panel(name, vertices, faces, mat, bevel=0, smooth=False, segments=1):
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



def palette(id):
    accent = {'shrike': (.002,.329,.34), 'bastion': (.755,.186,.014),
              'needle': (.26,.032,.61)}[id]
    tint = {'shrike': (.008,.034,.044), 'bastion': (.018,.031,.043),
            'needle': (.015,.027,.054)}[id]
    glass_roughness = {'shrike': .153, 'bastion': .148, 'needle': .158}[id]
    # Linear RGB. The lacquer coat shares the underlying tangent normals.
    M = {
        'pearl': material(id+'_Ceramic', (.471,.488,.498), .24, .258),
        'pearl2': material(id+'_CeramicService', (.214,.268,.314), .48, .294),
        'carbon': material(id+'_carbon', (.038,.051,.063), .32, .32),
        'edge': material(id+'_edge', (.017,.022,.025), .34, .27),
        'vent': material(id+'_vent', (.006,.009,.013), .08, .615),
        'metal': material(id+'_metal', (.47,.396,.32), .91, .323),
        'darkmetal': material(id+'_darkmetal', (.18,.218,.255), .80, .32),
        'machined': material(id+'_machined', (.66,.71,.74), .94, .205),
        'glass': material(id+'_Glass', tint, .07, glass_roughness),
        'accent': material(id+'_accent', accent, .10, .245),
        'cyan': material(id+'_Power', (.02,.20,.24), .28, .23, ((.093,.53,1.),2.87)),
        'dimcyan': material(id+'_Standby', (.025,.090,.13), .24, .24, ((.042,.318,.657),1.174)),
    }
    for key, weight, roughness in [('pearl',.446,.16), ('carbon',.31,.20), ('accent',.50,.15),
                                   ('pearl2',.35,.19), ('glass',.38,.128)]:
        shader = M[key].node_tree.nodes.get('Principled BSDF')
        shader.inputs['Coat Weight'].default_value = weight
        shader.inputs['Coat Roughness'].default_value = roughness
    M['glass'].surface_render_method = 'BLENDED'
    M['glass'].node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value = .644


    for mat in M.values():
        mat.use_backface_culling = True
    return M


def export_ship(id):
    global ship, M
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    ship = bpy.data.collections.new(id.upper()+' | editable components')
    scene.collection.children.link(ship)
    M = palette(id)
    contract = CONTRACTS[id]
    anchors = contract['anchors']
    build_drives(panel, id, anchors)
    import_module(id+'.airframe').build_airframe(panel)
    for label, position in anchors.items():
        empty = bpy.data.objects.new(label, None)
        ship.objects.link(empty)
        empty.location = C(position)
        empty.empty_display_type = 'ARROWS'
        empty.empty_display_size = .15
        empty['game_position'] = position
        empty['game_aft'] = [0,0,-1]

    source = ROOT/'assets/ships'/id
    output = ROOT/'public/assets/ships'/id
    review = ROOT/'.experiments/fleet-blender'/id
    if opts.study:
        source = output = ROOT/'.experiments/fleet-study'/id
    elif opts.preview:
        output = ROOT/'.experiments/fleet-material-preview'/id
    for path in (source, output):
        path.mkdir(parents=True, exist_ok=True)
    if opts.render:
        review.mkdir(parents=True, exist_ok=True)
    if not opts.preview:
        from fleet_finish import apply_finish
        apply_finish(ship, M, source/'textures', id, contract['min'][2])
    # Neutral studio is editable in the blend and excluded from export.
    studio=bpy.data.collections.new('STUDIO | not exported');scene.collection.children.link(studio)
    scene.unit_settings.system='METRIC';scene.unit_settings.scale_length=1
    scene['asset']=id;scene['design_reference']='concept-03.png' if id=='needle' else 'concept-02.png'
    scene['coordinate_contract']='metres, +Z forward / +Y up after glTF export'
    scene.render.engine='CYCLES';scene.cycles.samples=24;scene.cycles.use_denoising=True
    scene.render.resolution_x=1200;scene.render.resolution_y=900;scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG';scene.view_settings.view_transform='AgX'
    world=bpy.data.worlds.new('Neutral studio');scene.world=world;world.use_nodes=True
    world.node_tree.nodes['Background'].inputs[0].default_value=(.28,.31,.34,1)
    world.node_tree.nodes['Background'].inputs[1].default_value=.225
    def aim(obj,target):obj.rotation_euler=(Vector(C(target))-obj.location).to_track_quat('-Z','Y').to_euler()
    for name,pos,power,size,color in [('Key',(-4,7,4),1450,6,(1,.91,.82)),('Fill',(2,6,1),1050,4,(.78,.87,1)),('Rim',(-2,4,-7),1800,5,(1,.91,.80))]:
        data=bpy.data.lights.new(name,'AREA');data.energy=power;data.shape='DISK';data.size=size;data.color=color
        obj=bpy.data.objects.new(name,data);studio.objects.link(obj);obj.location=C(pos);aim(obj,(0,.4,0))
    data=bpy.data.cameras.new('Studio camera');cam=bpy.data.objects.new('Studio camera',data);studio.objects.link(cam)
    scene.camera=cam;cam.location=C((8,6.5,10.5));data.lens=58;aim(cam,(0,.4,0))
    bpy.context.preferences.filepaths.save_version=0
    if not opts.preview:
        bpy.ops.wm.save_as_mainfile(filepath=str(source/(id+'.blend')), relative_remap=False)
    # Source saved. Consolidate the evaluated components only for runtime.
    groups = defaultdict(list)
    exported_anchors = []
    components = list(ship.objects)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in components:
        if obj.type == 'EMPTY':
            exported_anchors.append(obj)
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
    for obj in joined+exported_anchors:obj.select_set(True)
    bpy.context.view_layer.objects.active=joined[0]
    bpy.ops.export_scene.gltf(filepath=str(output/(id+'.glb')),export_format='GLB',use_selection=True,
        export_yup=True,export_apply=False,export_vertex_color="ACTIVE",export_extras=True,export_cameras=False,export_lights=False,export_animations=False)
    compression=None
    if opts.toktx and not opts.preview:
        path=output/(id+'.glb');lossless=path.read_bytes()
        compress(path,path,opts.toktx)
        compression={'encoder':'Khronos KTX-Software toktx 4.4.2','tool':'assets/ships/compress_textures.py',
            'settings':'UASTC quality 3, Zstd 18, full mip chain, upper-left orientation; sRGB color/emissive, linear data; RGB normal normalization without swizzle',
            'losslessGlbBytes':len(lossless),'losslessGlbSha256':hashlib.sha256(lossless).hexdigest(),
            'runtimeGlbSha256':hashlib.sha256(path.read_bytes()).hexdigest()}
    vertices=[o.matrix_world@v.co for o in joined for v in o.data.vertices]
    game=[(v.x,v.z,-v.y) for v in vertices]
    bounds={'min':[min(v[k] for v in game) for k in range(3)],'max':[max(v[k] for v in game) for k in range(3)]}
    exported=(output/(id+'.glb')).read_bytes()
    gltf=json.loads(exported[20:20+struct.unpack_from('<I',exported,12)[0]])
    report={'asset':id,'blender':bpy.app.version_string,'bounds':bounds,
        'dimensions':[bounds['max'][k]-bounds['min'][k] for k in range(3)],
        'triangles':sum(len(o.data.loop_triangles) for o in joined),'meshes':len(joined),'materials':len(groups),'anchors':anchors,
        'primitives':sum(len(item['primitives']) for item in gltf['meshes']),
        'sourceComponents':len(components),'glbBytes':(output/(id+'.glb')).stat().st_size,
        'textures':'Embedded original base color, roughness, tangent normal and short-range cavity occlusion maps; editable mapped Blender materials',
        'textureCount':20, 'artPassRevision':11}
    if compression:
        compression['runtimeImages']=len(gltf.get('images',[]))
        report['compression']=compression
        report['textures']='Embedded mipmapped UASTC KTX2 color, packed roughness/cavity occlusion and RGB tangent normals; original PNG maps and editable Blender materials retained.'
    if opts.preview:
        report['textureCount']=0
        report['textures']='Unbaked scalar-material authoring preview; not the runtime asset.'
    contract=CONTRACTS[id]
    print('FLEET_ASSET '+json.dumps(report),flush=True)
    # A scalar study may isolate one subassembly. Enforce the full envelope
    # and image budgets for every other export, including mapped studies.
    if not (opts.study and opts.preview):
        assert len(gltf.get('images', [])) == (0 if opts.preview else 15)
        assert report['triangles']<=contract['triangles'], id+' exceeds its previous triangle budget'
        assert report['meshes']<=12 and report['materials']<=12 and report['primitives']<=12, id+' exceeds its submission budget'
        for limit in ('min','max'):
            assert all(abs(a-b)<.00001 for a,b in zip(bounds[limit],contract[limit])), id+' changed its approved hull envelope'
        assert anchors==contract['anchors'], id+' changed its propulsion anchors'
    ((output if opts.preview else source)/'asset-manifest.json').write_text(json.dumps(report,indent=2)+'\n')
    if opts.render:
        for name,pos in [('front',(8,6.5,10.5)),('rear',(7,5,-10)),('top',(0,13,.01))]:
            cam.location=C(pos);aim(cam,(0,.4,0));scene.render.filepath=str(review/(name+'.png'))
            bpy.ops.render.render(write_still=True)

def main():
    global opts
    parser = argparse.ArgumentParser()
    parser.add_argument('--ship', choices=['shrike','bastion','needle','all'], default='all')
    parser.add_argument('--render', action='store_true')
    parser.add_argument('--preview', action='store_true', help='Export scalar-material previews without baking or replacing source/runtime assets')
    parser.add_argument('--toktx', help='Khronos toktx executable; compress final GLBs and record hashes')
    parser.add_argument('--study', action='store_true', help='Use isolated output under .experiments/fleet-study/')
    opts = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    if opts.toktx:
        version=subprocess.check_output([opts.toktx,'--version'],text=True,stderr=subprocess.STDOUT).strip()
        if version!='toktx v4.4.2':
            raise ValueError('Fleet runtime export requires toktx v4.4.2; found '+version)
    for id in (['shrike','bastion','needle'] if opts.ship=='all' else [opts.ship]):
        export_ship(id)

if __name__ == '__main__':
    main()
