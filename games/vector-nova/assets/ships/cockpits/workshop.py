from parts import *


# The bucket, restraints, inner wall and keel form one common safety cell.
def safety_cell():
    tub=[(-1,1),(-.89,1),(-.79,.09),(-.64,-.77),(-.48,-.88),(.48,-.88),(.64,-.77),(.79,.09),(.89,1),(1,1),(.84,-.44),(.708,-.92),(.55,-1),(-.55,-1),(-.708,-.92),(-.84,-.44)]
    shell('Monocoque lower tub','Carbon',[
        (0,-.48,-.408,.312,.398),(0,-.35,-.413,.392,.39),(0,.06,-.499,.466,.356),
        (0,.432,-.496,.475,.343),(0,.712,-.51,.432,.335),(0,.958,-.532,.324,.317)],tub)
    block('Forward bulkhead','Graphite',(0,.908,-.511),(.682,.098,.629),.032,.082)
    block('Harness bulkhead','Graphite',(0,-.412,-.447),(.514,.115,.642),.033,.086)
    block('Shell seat bolsters','Carbon',(0,-.288,-.37),(.455,.094,.676),.034,.078)
    block('Head restraint','Rubber',(0,-.216,-.061),(.242,.116,.184),.034,.036)
    block('Rear comfort insert','Rubber',(0,-.2,-.373),(.358,.125,.456),.041,.069)
    block('Bucket squab','Rubber',(0,.005,-.636),(.422,.528,.126),.043,.04)
    block('Lap buckle','Steel',(0,-.024,-.548),(.093,.078,.062),.011,.012)
    key(0,-.063,-.549,.019)
    for s in [-1,1]:
        tube('Back support','Carbon',[(s*.144,-.283,-.064),(s*.202,-.193,-.153),(s*.224,-.179,-.407),(s*.249,.014,-.584),(s*.241,.238,-.65)],.052)
        tube('Five point restraint','Lacquer',[(s*.133,-.273,-.14),(s*.132,-.132,-.159),(s*.123,-.106,-.331),(s*.074,-.039,-.51),(s*.026,-.025,-.548)],.028,3,8,.205)
        block('Belt cam','Steel',(s*.125,-.112,-.271),(.075,.027,.054),.005)
        tube('Cable conduit','Steel',[(s*.304,-.202,-.441),(s*.321,.284,-.453),(s*.261,.701,-.536),(s*.152,.851,-.712)],.021)
        block('Foot rest','Graphite',(s*.132,.799,-.693),(.115,.116,.212),.018,.022)
        for i in range(5):
            block('Pedal pad','Rubber',(s*.132,.739,-.751+.031*i),(.095,.017,.02),.003)
        block('Keel bracket','Graphite',(s*.243,.349,-.768),(.096,.135,.104),.013,.016)
        block('Stiffener shoe','Steel',(s*.247,.35,-.721),(.076,.091,.025),.006,.009)
        tube('Clamp','Graphite',[(s*.317,.523,-.478),(s*.324,.563,-.416)],.032)
        tube('Cowl stiffener','Steel',[(s*.248,.342,-.784),(s*.328,.576,-.405),(s*.279,.723,-.256)],.022)


def column(pivot):
    x,y,z=pivot
    with local(pivot,(-.68,0,0)):
        lathe('Telescopic column','Graphite',(0,.009,0),[(0,.035),(.024,.046),(.038,.046),(.052,.036),(.11,.042),(.134,.052),(.525,.06)])
        for j in range(3):
            cap('Column lock','Steel',0,.046+j*.024,0,.046,.008,32)
    block('Wheel support','Carbon',(x,.716,z-.235),(.184,.266,.225),.022,.037)


def texture(name):
    # Linear factors are modulated by the lobe of the woven yarn.
    mat=paint[name]
    nodes=mat.node_tree.nodes
    bs=nodes.get('Principled BSDF')
    n=256
    y,x=np.indices((n,n),dtype=float)
    rng=np.random.default_rng(71)
    noise=rng.random((n,n))-.5
    if name=='Carbon':
        a=x+y
        b=x-y
        warp=((a//16+b//16)%4)<2
        along=np.where(warp,a,b)
        across=np.where(warp,b,a)
        value=np.where(warp,.61,.31)+.31*np.sin(pi*((across%16)+.5)/16)**2+.09*np.sin(across*pi*.5)+.065*np.cos(along*pi/16)+noise*.12
    elif name in ('Steel','Bronze'):
        # Directional wire brushing and shallow blemishes in anodising.
        scratches=(rng.random((n,1))<.037)*np.sin(x*pi/n)**4
        value=.889+.106*noise+.113*(rng.random((n,1))-.5)-.095*scratches
    elif name=='Rubber':
        value=.69+.52*noise+.089*np.sin(x*tau/8)*np.cos(y*tau/8)
    else:
        value=.874+.102*noise+.17*(rng.random((n,1))-.5)
    image=bpy.data.images.new(name+' microfinish',n,n,alpha=False)
    rgba=np.ones((n,n,4),dtype=np.float32)
    rgba[:,:,:3]=np.clip(value[:,:,None],0,1)*np.array(bs.inputs['Base Color'].default_value[:3])**(1/2.2)
    image.pixels.foreach_set(rgba.ravel())
    image.pack()
    tex=nodes.new('ShaderNodeTexImage')
    tex.image=image
    tex.location=(-560,225)
    mat.node_tree.links.new(tex.outputs[0],bs.inputs['Base Color'])


def projection(geom,key,name):
    uv=geom.uv_layers.active or geom.uv_layers.new(name='UVMap')
    n=len(geom.loops)
    points=np.empty((len(geom.vertices),3),dtype=np.float32)
    geom.vertices.foreach_get('co',points.ravel())
    indices=np.empty(n,dtype=np.int32)
    geom.loops.foreach_get('vertex_index',indices)
    p=points[indices]
    normals=np.empty((len(geom.polygons),3),dtype=np.float32)
    geom.polygons.foreach_get('normal',normals.ravel())
    counts=np.empty(len(geom.polygons),dtype=np.int32)
    geom.polygons.foreach_get('loop_total',counts)
    axes=np.repeat(np.argmax(np.abs(normals),axis=1),counts)
    u=np.where(axes==0,p[:,1],p[:,0])
    v=np.where(axes==2,p[:,1],p[:,2])
    if key=='Bronze':
        if name.startswith('A post'):
            u,v=p[:,2],np.where(axes==0,p[:,1],p[:,0])
        elif name.startswith('Traverse'):
            u,v=p[:,1],np.where(axes==0,p[:,2],p[:,0])
    uv.data.foreach_set('uv',np.stack((u,v),axis=1).ravel()/dict(Carbon=.035,Rubber=.043,Alloy=.079,Bronze=.054,Steel=.058)[key])


def export(ship,study):
    from mathutils.bvhtree import BVHTree
    import time
    start=time.time()
    textured=['Carbon','Rubber','Alloy']
    if ship=='kestrel':
        textured.append('Steel')
    if any(part.active_material.name=='Bronze' for part in pieces):
        textured.append('Bronze')
    for name in textured:
        texture(name)
    out=ROOT/('.experiments/cockpits' if study else 'public/assets/ships')/ship
    out.mkdir(parents=True,exist_ok=True)
    if not study:
        for obj in pieces:
            key=obj.active_material.name
            if key in textured:
                projection(obj.data,key,obj.name)
        bpy.context.preferences.filepaths.save_version=0
        bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets/ships'/ship/'cockpit.blend'),compress=True)
    # Keep the exterior UVs and contact colours. Only the material slots
    # travel in the GLB. The paint maps already belong to the ship cache.
    # Leave the Blender source fully shaded.
    hull_slots={}
    for part in pieces:
        source=part.active_material
        if source.name.startswith('Kestrel_'):
            name=source.name
            source.name='Source '+name
            slot=bpy.data.materials.new(name)
            slot.diffuse_color=source.diffuse_color
            hull_slots[source]=slot
        if source in hull_slots:
            part.active_material=hull_slots[source]
    # Apply source modifiers and consolidate by finish and moving assembly.
    bpy.context.view_layer.update()
    dg=bpy.context.evaluated_depsgraph_get()
    groups={}
    for part in pieces:
        g=bpy.data.meshes.new_from_object(part.evaluated_get(dg))
        part.modifiers.clear()
        part.data=g
        key=g.materials[0].name
        if key in textured:
            projection(g,key,part.name)
        groups.setdefault((part.parent,key),[]).append(part)
    batches=[]
    bpy.ops.object.select_all(action='DESELECT')
    for (parent,key),objects in groups.items():
        for obj in objects:
            obj.select_set(True)
        obj=objects[0]
        bpy.context.view_layer.objects.active=obj
        if len(objects)>1:
            bpy.ops.object.join()
        obj.name={'Display':'DashScreen','LED':'ShiftLamps'}.get(key,('Steering_' if parent else 'Cell_')+key)
        obj.select_set(False)
        batches.append(obj)
    bpy.context.view_layer.update()
    points=[]
    polys=[]
    for obj in batches:
        if obj.active_material.name=='Glass':
            continue
        offset=len(points)
        points.extend(obj.matrix_world@v.co for v in obj.data.vertices)
        polys.extend(tuple(i+offset for i in p.vertices) for p in obj.data.polygons)
    tree=BVHTree.FromPolygons(points,polys)
    samples=9 if study else 26
    rays=[]
    for i in range(samples):
        u=(i+.5)/samples
        t=i*2.39996323
        rays.append(V((math.sqrt(u)*cos(t),math.sqrt(u)*sin(t),math.sqrt(1-u))))
    for obj in batches:
        g=obj.data
        mat=obj.active_material
        if mat.name.startswith('Kestrel_') or mat.name in ['Display','Glass','LED','Cold','PilotLight']:
            continue
        layer=g.color_attributes.new(name='Contact',type='BYTE_COLOR',domain='POINT')
        g.color_attributes.active_color=layer
        # Offset the shell before tracing, so its own bevel cannot self-occlude.
        for v in g.vertices:
            origin=obj.matrix_world@v.co+v.normal*.00032
            orientation=v.normal.to_track_quat('Z','Y')
            amount=0
            for direction in rays:
                hit=tree.ray_cast(origin,orientation@direction,.126)[3]
                if hit is not None:
                    amount+=1-math.sqrt(hit/.126)
            c=max(.105,(1-.99*amount/samples)**1.98)
            layer.data[v.index].color=(c,c,c,1)
    bpy.ops.export_scene.gltf(filepath=str(out/'cockpit.glb'),export_format='GLB',export_yup=True,
        export_vertex_color='ACTIVE',export_all_vertex_colors=True,export_cameras=False,export_lights=False,export_extras=False)
    print(ship,'objects',len(pieces),'batches',len(batches),'seconds',time.time()-start)
