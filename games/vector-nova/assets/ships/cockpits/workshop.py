from parts import *


def column(pivot):
    x,y,z=pivot
    with local(pivot,(-.68,0,0)):
        lathe('Telescopic column','Graphite',(0,.009,0),[(0,.035),(.024,.046),(.038,.046),(.052,.036),(.11,.042),(.134,.052),(.525,.06)])
        for j in range(3):
            cap('Column lock','Steel',0,.046+j*.024,0,.046,.008,32)
    block('Wheel support','Carbon',(x,.716,z-.235),(.184,.266,.225),.022,.037)


def footwell(height,front,width):
    """Fit the pedals, driver bulkhead and inner floor under the steering shaft."""
    z=-height
    shell('Heel pan','Carbon',[(0,y,z+.053,width*k,.056) for y,k in
          [(.201,.86),(.548,1),(.81,.94),(front,.81)]],
          [(-1,.89),(-.9,.96),(-.89,.31),(.89,.31),(.9,.96),(1,.89),(.94,-1),(-.94,-1)])
    block('Front bulkhead','Graphite',(0,front,z+.219),(width*1.66,.066,.332),.022,.033)
    for s in (-1,1):
        with local((s*width*.39,front-.119,z+.153),(-.37,0,0)):
            block('Pedal shoe','Steel',(0,0,0),(.089,.018,.128),.005,.012)
            for i in range(-2,3):
                block('Pedal tread','Rubber',(0,-.01,i*.021),(.075,.005,.01),.001)
            block('Actuator','Graphite',(0,.061,0),(.043,.107,.049),.003)


def plate(text,origin,angles,scale=1):
    """Laser-cut type on a brushed insert, following the hull race numbers."""
    import runpy
    font=runpy.run_path(str(ROOT/'assets/ships/kestrel/finish.py'))['GLYPHS']
    font.update(B='00063645433303033342413000',D='00062645412000')
    font.update({'8':'13040516364544331302011030414233','9':'133344453616050413/343120'})
    width=len(text)*.0086+.031
    with local(origin,angles,scale):
        block('Serial recess','Seal',(0,.004,0),(width+.005,.012,.027),.002,.005)
        block('Identification','Alloy',(0,-.002,0),(width,.004,.022),.001,.004)
        for s in [-1,1]:
            screw(s*(width*.5-.008),-.004,0,.003)
        for i,c in enumerate(text):
            for line in font[c].split('/'):
                strokes=[V(((i-(len(text)-1)*.5)*.0086+(int(x)-2)*.00142,-.0042,(int(h)-3)*.00169))
                         for x,h in zip(line[::2],line[1::2])]
                for p,q in zip(strokes,strokes[1:]):
                    a=(q-p).normalized()*.00081
                    b=V((a.z,0,-a.x))
                    mesh('Etching','Seal',[p-a-b,p-a+b,q+a+b,q+a-b],[(0,1,2,3)])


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


def projection(geom,key):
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
    uv.data.foreach_set('uv',np.stack((u,v),axis=1).ravel()/dict(Carbon=.035,Rubber=.043,Alloy=.079,Bronze=.054,Steel=.058)[key])


def export(ship,study,eye):
    from mathutils.bvhtree import BVHTree
    import time
    start=time.time()
    textured=['Carbon','Rubber','Alloy','Steel']
    prefix='Kestrel_' if ship=='kestrel' else ship+'_'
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
                projection(obj.data,key)
        bpy.context.preferences.filepaths.save_version=0
        bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets/ships'/ship/'cockpit.blend'),compress=True)
    # Keep the exterior UVs and contact colours. Only the material slots
    # travel in the GLB. The paint maps already belong to the ship cache.
    # Leave the Blender source fully shaded.
    hull_slots={}
    for part in pieces:
        source=part.active_material
        if source.name.startswith(prefix):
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
            projection(g,key)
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
        if mat.name.startswith(prefix) or mat.name in ['Display','Glass','LED','Cold','PilotLight']:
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
    def export_cell(path):
        bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True,
            export_vertex_color='ACTIVE',export_all_vertex_colors=True,export_cameras=False,export_lights=False,export_extras=False)
    if ship=='kestrel':
        from tempfile import TemporaryDirectory
        import pilot_hull
        hull=ROOT/'public/assets/ships'/ship/(ship+'.glb')
        with TemporaryDirectory() as temp:
            source=Path(temp)/'cell.glb'
            export_cell(source)
            pilot_hull.pack(source,hull,out/'cockpit.glb',(0,*eye),prefix)
    else:
        export_cell(out/'cockpit.glb')
    print(ship,'objects',len(pieces),'batches',len(batches),'seconds',time.time()-start)
