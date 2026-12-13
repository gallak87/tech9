"""Original Cindercoil hero kit, reproducible Blender 4+ CPU geometry/export.
Reference: reference/cindercoil-scene-v1.png. No external mesh/texture inputs.
From Worldkit run blender --background --python modules/volcanic/art/build_cindercoil_v7.py.
All authored dimensions are metres in the game's Y-up coordinates.
"""
import bpy, gzip, math, random, json
from mathutils import Vector
from pathlib import Path
from tempfile import TemporaryDirectory

R = random.Random(61129)
ROOT = Path(__file__).resolve().parent
OUT = ROOT.parent / 'assets'
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

def material(name, color, roughness=.85, emission=None, strength=0):
    m=bpy.data.materials.new(name); m.diffuse_color=(*color,1); m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF'); p.inputs['Base Color'].default_value=(*color,1); p.inputs['Roughness'].default_value=roughness
    if emission:
        p.inputs['Emission Color'].default_value=(*emission,1); p.inputs['Emission Strength'].default_value=strength
    return m
M={
 'basalt':material('Basalt / cold cut planes',(.059,.071,.088)),
 'ash':material('Ash / silver cooling strata',(.115,.132,.149)),
 'dark':material('Blackglass / folded crust',(.021,.029,.038),.54),
 'warm':material('Scoria / oxidized interior',(.088,.041,.027)),
 'lava':material('Lava / golden interior',(.26,.060,.012),.7,(1,.21,.020),.68),
 'core':material('Lava / pale narrow hot cores',(.7,.23,.04),.6,(1,.43,.08),.95),
 'edge':material('Lava / cooling red margins',(.07,.009,.003),.9,(.45,.026,.001),.28),
 'ivory':material('Ceramic / warm ivory',(.72,.70,.61),.69),
 'charcoal':material('Ceramic / charcoal heat shields',(.095,.105,.12),.68),
 'oxide':material('Ceramic / oxide-red cassettes',(.32,.084,.054),.8),
}
modules={}

def group(name):
    g=bpy.data.objects.new(name,None); bpy.context.collection.objects.link(g); modules[name]=g; return g

def mesh(name, verts, faces, mat, parent, smooth=False):
    me=bpy.data.meshes.new(name); me.from_pydata([(x,-z,y) for x,y,z in verts],[],faces); me.update()
    ob=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(ob); ob.data.materials.append(M[mat]); ob.parent=parent
    if smooth:
        for p in me.polygons:p.use_smooth=True
    return ob

def rock(parent,name,x,y,z,rx,ry,rz,mat='basalt',sides=7,rings=4):
    phase=R.random()*6.28; verts=[]
    wobble=[R.uniform(.75,1.23) for _ in range(sides)]
    leanX=R.uniform(-.12,.12)*rx;leanZ=R.uniform(-.15,.15)*rz
    for j in range(rings):
        v=j/(rings-1); scale=(1.04 if j==0 else .81 if j==rings-1 else R.uniform(.89,1.10))
        shiftX=math.sin(j*1.9)*rx*.075+v*leanX;shiftZ=math.cos(j*2.2)*rz*.07+v*leanZ
        for k in range(sides):
            a=phase+k*math.tau/sides; n=wobble[k]*(1+R.uniform(-.10,.10))
            verts.append((x+math.cos(a)*rx*n*scale+shiftX,y+v*ry+R.uniform(-.045,.045)*ry,z+math.sin(a)*rz*n*scale+shiftZ))
    faces=[tuple(range(sides-1,-1,-1))]
    for j in range(rings-1):
        for k in range(sides):
            a=j*sides+k;b=j*sides+(k+1)%sides;faces.append((a,b,b+sides,a+sides))
    faces.append(tuple((rings-1)*sides+k for k in range(sides)))
    return mesh(name,verts,[tuple(reversed(face)) for face in faces],mat,parent)

def box(parent,name,p,size,mat,tilt=0):
    x,y,z=p;sx,sy,sz=[q/2 for q in size];verts=[]
    for a,b,c in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]:
        yy=b*sy;zz=c*sz;verts.append((x+a*sx,y+math.cos(tilt)*yy-math.sin(tilt)*zz,z+math.sin(tilt)*yy+math.cos(tilt)*zz))
    return mesh(name,verts,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(3,7,6,2),(0,4,7,3),(1,2,6,5)],mat,parent)

def tube(parent,name,points,radii,mat,sides=9):
    verts=[]
    for j,p in enumerate(points):
        tangent=Vector(points[min(len(points)-1,j+1)])-Vector(points[max(0,j-1)]);tangent.normalize()
        ref=Vector((1,0,0)); side=ref-tangent*ref.dot(tangent);side.normalize();up=tangent.cross(side).normalized()
        rx,rz=radii[j]
        for k in range(sides):
            a=k*math.tau/sides;d=side*math.cos(a)*rx+up*math.sin(a)*rz;verts.append(tuple(Vector(p)+d))
    faces=[]
    for j in range(len(points)-1):
        for k in range(sides):
            a=j*sides+k;b=j*sides+(k+1)%sides;faces.append((a,b,b+sides,a+sides))
    faces.extend([tuple(range(sides-1,-1,-1)),tuple((len(points)-1)*sides+k for k in range(sides))])
    return mesh(name,verts,faces,mat,parent,True)

# Broad fault planes retain natural broken profiles and unequal, recessed strata.
wall=group('rupture_wall')
for i in range(43):
    x=(i-21)*10.6; height=225+39*math.sin(i*.27)+R.uniform(-21,31)
    rock(wall,'fractured_caldera_column',x,-23,-20+R.uniform(-20,8),R.uniform(10,16),height,R.uniform(27,43),'basalt',7,10)
    for k in range(2):
        rock(wall,'unequal_cooling_ledge',x,-18+height*(.18+k*.39)+R.uniform(-15,15),R.uniform(5,19),R.uniform(12,22),R.uniform(5,12),R.uniform(19,33),'ash' if i%6==0 else 'dark',7,3)
for sign in (-1,1):
    g=group('rupture_left' if sign<0 else 'rupture_right')
    for i in range(12):
        y=12+i*22;x=sign*(25+math.sin(i*.7)*9)
        rock(g,'displaced_fault_face',x,y,28,29,29,23,'basalt',7,5)
        rock(g,'oxidized_fault_interior',x-sign*18,y+2,39,9,23,9,'warm',6,4)
# Full cross-section cascades have irregular shoulders, bulging rope flow,
# narrow hotter seams and fractured surface crust; none are planar ribbons.
for n,(x,h) in enumerate([(-105,250),(0,270),(103,229)]):
    rock(wall,'rooted_source_bed',x,140,-15,34,h-140+8,37,'basalt',9,7)
    rock(wall,'eroded_intake_lip',x,h-18,10,29,20,29,'dark',10,3)
    g=group('cascade_'+str(n)); points=[];radii=[]
    for j in range(45):
        t=j/44;points.append((x+math.sin(t*10+n)*8+math.sin(t*25)*2,h*(1-t)+3,29+57*t*t+7*math.sin(t*7+n)))
        bulge=math.sin(t*18+n)**2
        radii.append(((22+4*bulge+8*t*t) if n==1 else (12+3*bulge+2*math.sin(t*41)**2) if n==0 else (9+3*bulge+4*t), (7+2*bulge+3*t) if n==1 else (9+3*bulge+4*t)))
    tube(g,'bulging_molten_channel',points,radii,'lava',16)
    source=[(x-8,h+12,-34),(x-4,h+10,-7),(x,h+5,19),points[0]]
    tube(g,'source_channel',source,[(16,8),(17,10),(13,12),radii[0]],'lava',14)
    for k in range(9):
        offsets=(k-4)*3.4
        ps=[(p[0]+offsets+2*math.sin(j*.37+k),p[1],p[2]+radii[j][1]*.84+math.sin(j*.8+k)) for j,p in enumerate(points)]
        tube(g,'ropy_flow_ridge',ps,[(.65+.6*math.sin(j*.43+k)**2,1.1) for j in range(45)],'core' if k in (2,6) else 'lava' if k%2 else 'edge',7)
    for sign in (-1,1):
        ps=[(p[0]+sign*(radii[j][0]+1),p[1],p[2]+2) for j,p in enumerate(points)]
        tube(g,'cooled_channel_shoulder',ps,[(4.5+1.1*math.sin(j),4) for j in range(45)],'dark',8)
    for i in range(12):
        j=R.randrange(2,42);p=points[j]
        rock(g,'floating_flow_crust',p[0]+R.uniform(-10,10),p[1],p[2]+radii[j][1]*.91,R.uniform(1.2,2.5),R.uniform(3,5),.9,'dark',6,3)
    rock(g,'molten_plunge_fan',x,-4,90,39,9,34,'lava',15,4)
    for i in range(10):
        rock(g,'splintered_plunge_crust',x+R.uniform(-34,34),2,88+R.uniform(-20,28),R.uniform(3,9),4,R.uniform(3,9),'dark',7,3)
# Asymmetric fractured crust with offset slabs and broken folded ropes.
# No complete circles or concentric rings; every plate has a sheared edge.
g=group('crust_raft')
rock(g,'raft_molten_undercut',-1,-2,1,26,3.5,19,'edge',11,2)
for i,(x,z,rx,rz) in enumerate([(-8,-3,18,14),(11,5,15,12),(4,-12,11,10)]):
    rock(g,'sheared_cooled_plate',x,0.2+i*.4,z,rx,3.2,rz,'dark',9,3)
for i in range(5):
    ps=[]
    for j in range(13):
        t=j/12;ps.append((-18+t*33+math.sin(t*5+i)*2,4+math.sin(t*7+i)*.35,-11+i*4+math.sin(t*5+i)*2.5))
    tube(g,'broken_pahoehoe_fold',ps,[(.32+.16*math.sin(j)**2,.34) for j in range(13)],'basalt',5)
# The coil anchor is a hollow volcanic chimney, keeping its centre genuinely open.
g=group('hollow_tower')
for i in range(22):
    a=i*math.tau/22; r=49+R.uniform(-5,5);h=205+R.uniform(-10,32)
    rock(g,'chimney_column',math.cos(a)*r,-20,math.sin(a)*r,11,h,11,'basalt',6,5)
    rock(g,'chimney_outer_shelf',math.cos(a)*r,50,math.sin(a)*r,15,8,15,'ash',6,2)
    if i%2==0:rock(g,'chimney_red_seam',math.cos(a)*(r-8),15,math.sin(a)*(r-8),3,h*.56,3,'warm',6,2)
# Chunky column groups include battered shoulders, low talus and tilted
# fractures. Runtime preserves these proportions instead of stretching needles.
g=group('basalt_cluster')
for i in range(13):
    a=i*2.4;r=math.sqrt(i)*4.3;h=R.uniform(12,39)
    x=math.cos(a)*r;z=math.sin(a)*r
    rock(g,'irregular_hexagonal_face',x,-3,z,R.uniform(4.5,7),h,R.uniform(4.5,7),'basalt' if i%5 else 'dark',7,7)
    if i%2==0:
        rock(g,'fracture_shelf',x+3,h*.44,z+2,8,5,7,'ash' if i%6==0 else 'basalt',7,3)
for i in range(11):
    a=i*2.399;r=16+R.random()*6
    rock(g,'foot_scree',math.cos(a)*r,-5,math.sin(a)*r,R.uniform(3,6),R.uniform(5,11),R.uniform(3,6),'dark' if i%3 else 'warm',7,3)
# Low cooling aprons and talus give connectors a second scale of authored rock.
g=group('talus_apron')
for i in range(29):
    a=i*2.399;r=math.sqrt(i)*4.2
    rock(g,'slumped_lava_slab',math.cos(a)*r,-5+R.uniform(-1,1),math.sin(a)*r,R.uniform(4,10),R.uniform(3,10),R.uniform(5,12),'basalt' if i%4 else 'ash',8,4)
for i in range(9):
    ps=[]
    for j in range(18):
        t=j/17;ps.append((-24+t*48+math.sin(t*5+i),3+math.sin(t*6+i)*.6,-18+i*4+math.sin(t*4+i)*2.5))
    tube(g,'cooling_rope_flow',ps,[(.8,.7) for _ in ps],'dark',7)
# Connected fractured strata and a genuinely hollow cooled tube diversify ordinary geology.
g=group('fractured_ridge')
for i in range(9):
    x=-30+i*7.5;h=42+18*math.sin(i*.7)+R.uniform(-6,8)
    rock(g,'connected_fractured_ridge',x,-5,-8+math.sin(i*.9)*6,11,h,18,'basalt',8,7)
    rock(g,'slanted_stratum',x+2,h*.45,8,14,6,18,'ash' if i%3==0 else 'dark',9,3)
for i in range(18):
    rock(g,'ridge_foot_rubble',R.uniform(-44,44),-5,R.uniform(5,28),R.uniform(3,8),R.uniform(3,10),R.uniform(3,8),'warm' if i%5==0 else 'basalt',7,3)
g=group('broken_lava_tube')
verts=[];faces=[];segments=18;rows=9
for k,radius in enumerate([23,15]):
    for j in range(rows):
        x=-28+j*7
        for i in range(segments+1):
            a=i*math.pi/segments
            r=radius+1.4*math.sin(j*.7+i*.5)
            verts.append((x,2+math.sin(a)*r,math.cos(a)*r))
stride=segments+1;sheet=rows*stride
for k in range(2):
    for j in range(rows-1):
        for i in range(segments):
            q=k*sheet+j*stride+i
            face=(q,q+stride,q+stride+1,q+1)
            faces.append(face if k==0 else tuple(reversed(face)))
for j in [0,rows-1]:
    for i in range(segments):
        q=j*stride+i;faces.append((q,q+1,q+1+sheet,q+sheet))
for j in range(rows-1):
    for i in [0,segments]:
        q=j*stride+i;faces.append((q,q+sheet,q+stride+sheet,q+stride))
mesh('hollow_cooled_roof',verts,faces,'basalt',g)
for i in range(16):
    rock(g,'collapsed_tube_mouth',R.uniform(-43,-27),-5,R.uniform(-24,24),R.uniform(4,8),R.uniform(3,11),R.uniform(4,8),'dark' if i%3 else 'ash',8,3)
for i in range(6):
    a=.2+i*.52
    ps=[(-26+j*3,3+math.sin(a)*(24+math.sin(j*.6)),math.cos(a)*(24+math.sin(j*.6))) for j in range(19)]
    tube(g,'frozen_tube_rope',ps,[(.8,1.1) for _ in ps],'dark',7)
g=group('ash_pocket')
for i in range(20):
    a=i*2.4;r=math.sqrt(i)*5
    rock(g,'unequal_ash_slab',math.cos(a)*r,-4,math.sin(a)*r,R.uniform(5,10),R.uniform(2,8),R.uniform(5,12),'ash' if i%3 else 'warm',9,3)

# Broken ceramic buttress does not include a driving surface; the route owns the real launch.
g=group('broken_launch_pylon')
for sign in (-1,1):
    box(g,'deep_heat_shield_leg',(sign*11,-35,0),(9,70,17),'charcoal',sign*.09)
    box(g,'ivory_outer_face',(sign*15,-33,0),(3,67,19),'ivory',sign*.09)
    box(g,'splayed_foundation',(sign*15,-70,0),(28,8,34),'basalt')
    for j in range(5):box(g,'cooling_slot',(sign*16,-58+j*12,9.6),(2.5,3,2),'oxide' if j==4 else 'dark')
box(g,'broken_top_crosshead',(0,0,0),(44,9,23),'ivory',.035)
for i in range(9):
    box(g,'torn_ceramic_tooth',(-19+i*4.5,4+R.uniform(0,5),R.uniform(-8,8)),(3.6,R.uniform(3,9),R.uniform(6,12)),'ivory' if i%3 else 'oxide',R.uniform(-.18,.18))
# A separate hollow roadside crater feeds the continuous diagonal crossing.
g=group('spill_crater')
sides=48; verts=[]; phase=[R.uniform(-.045,.045) for _ in range(sides)]
for ring,(height,radius) in enumerate([(-72,26),(-56,24),(-38,21),(-18,17),(0,11)]):
    for i in range(sides):
        a=i*math.tau/sides; notch=max(0,1-abs(math.atan2(math.sin(a-math.pi/2),math.cos(a-math.pi/2)))/.34)
        r=radius*(1+.09*math.sin(a*7+ring*.8)+phase[i]); y=height+math.sin(a*5+ring)*1.1-(notch*5 if ring==4 else 0)
        verts.append((math.cos(a)*r,y,math.sin(a)*r))
faces=[]
for j in range(4):
    for i in range(sides):
        a=j*sides+i;b=j*sides+(i+1)%sides;faces.append((a,b,b+sides,a+sides))
mesh('fractured_crater_cone',verts,[tuple(reversed(f)) for f in faces],'basalt',g)
inner=[]
for j,(radius,y) in enumerate([(8.2,0),(6.4,-7),(4.2,-15)]):
    for i in range(sides):
        a=i*math.tau/sides;notch=max(0,1-abs(math.atan2(math.sin(a-math.pi/2),math.cos(a-math.pi/2)))/.34)
        inner.append((math.cos(a)*radius,y-notch*5 if j==0 else y,math.sin(a)*radius))
faces=[]
for j in range(2):
    for i in range(sides):
        a=j*sides+i;b=j*sides+(i+1)%sides;faces.append((a,b,b+sides,a+sides))
mesh('cooled_hollow_crater_throat',inner,[tuple(reversed(f)) for f in faces],'dark',g)
rim=verts[-sides:]+inner[:sides]
mesh('broken_crater_lip',rim,[tuple(reversed((i,(i+1)%sides,(i+1)%sides+sides,i+sides))) for i in range(sides)],'warm',g)
rock(g,'molten_crater_head',0,-6,0,7.6,1,7.6,'lava',24,3)
for i in range(9):
    a=.4+i*math.tau/9
    rock(g,'slumped_crater_foundation',math.cos(a)*22,-72,math.sin(a)*22,7,7,8,'basalt',8,3)

# Material batching within modules keeps the in-game draw count bounded.
for g in modules.values():
    for mat in M.values():
        objects=[ob for ob in list(g.children) if ob.type=='MESH' and ob.data.materials[0]==mat]
        if not objects:continue
        bpy.ops.object.select_all(action='DESELECT')
        for ob in objects:ob.select_set(True)
        bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.join();objects[0].name=g.name+'__'+mat.name.split(' /')[0]
# Broken rock edges catch diffuse ash light without rounding the macro silhouette.
for ob in list(bpy.data.objects):
    if ob.type=='MESH' and not any(k in ob.name for k in ('basalt_cluster','crust_raft','talus_apron','fractured_ridge','broken_lava_tube','ash_pocket')) and any(k in ob.name for k in ('Basalt','Ash','Blackglass','Scoria')):
        bpy.context.view_layer.objects.active=ob
        modifier=ob.modifiers.new('Small fractured edge bevel','BEVEL')
        modifier.width=.32;modifier.segments=1;modifier.limit_method='ANGLE';modifier.angle_limit=.65
        bpy.ops.object.modifier_apply(modifier=modifier.name)
triangles=0
for ob in bpy.data.objects:
    if ob.type=='MESH':
        ob.data.calc_loop_triangles();triangles+=len(ob.data.loop_triangles)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'cindercoil-hero-kit-v7.blend'))
target = OUT / 'cindercoil-hero-kit-v7.glb.gz'
with TemporaryDirectory(dir=OUT) as temp:
    raw = Path(temp) / target.stem
    bpy.ops.export_scene.gltf(filepath=str(raw),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_cameras=False,export_lights=False)
    packed = Path(temp) / target.name
    packed.write_bytes(gzip.compress(raw.read_bytes(), compresslevel=6, mtime=0))
    packed.replace(target)
manifest={'generator':'build_cindercoil_v7.py','seed':61129,'modules':list(modules),'triangles':triangles,'meshCount':sum(ob.type=='MESH' for ob in bpy.data.objects),'runtimeAsset':f'../assets/{target.name}','runtimeBytes':target.stat().st_size,'textures':0,'sourceReference':'reference/cindercoil-scene-v1.png'}
(ROOT/'asset-manifest-v7.json').write_text(json.dumps(manifest,indent=2)+'\n')
print('CINDERCOIL_MANIFEST '+json.dumps(manifest))
