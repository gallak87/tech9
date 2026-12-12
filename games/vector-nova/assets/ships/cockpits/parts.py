"""Pilot-cell modelling primitives. X right, Y forward, Z up. Metres from pilot eye."""
import math
from contextlib import contextmanager
from math import sin,cos,pi,tau
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector as V, Matrix, Euler

ROOT=Path(__file__).resolve().parents[3]
paint={}
transforms=[Matrix.Identity(4)]
pieces=[]
anchor=None

def palette(accent, trim, light):
    def finish(name,color,metal,rough,coat=0,emit=0):
        mat=bpy.data.materials.new(name)
        mat.use_nodes=True
        color=tuple(((int(color[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4))+(1,)
        bs=mat.node_tree.nodes.get('Principled BSDF').inputs
        mat.diffuse_color=color
        bs['Base Color'].default_value=color
        bs['Metallic'].default_value=metal
        bs['Roughness'].default_value=rough
        bs['Coat Weight'].default_value=coat
        bs['Coat Roughness'].default_value=.129
        if emit:
            bs['Emission Color'].default_value=color
            bs['Emission Strength'].default_value=emit
        if name=='Glass':
            bs['Alpha'].default_value=.05
        paint[name]=mat
    finish('Lacquer',accent,.38,.21,.88)
    finish('Inlay',trim,.35,.245,.51)
    finish('Ceramic','c6c8c8',.23,.27,.47)
    finish('Carbon','303439',.38,.44,.31)
    finish('Seal','121416',.07,.71)
    finish('Rubber','2e2b2e',.03,.81)
    finish('Steel','545965',.78,.38,.12)
    finish('Alloy','b1b5ba',.88,.322,.09)
    finish('Graphite','2e3338',.65,.415,.19)
    finish('Bronze','b28353',.76,.33,.26)
    finish('Amber','f3570b',.19,.285,.43)
    finish('Cold','a6eaff',0,.28,emit=1.6)
    finish('PilotLight',light,0,.23,emit=1.25)
    finish('Glass','8ea1b9',.94,.085)
    finish('Display','091825',.025,.16)
    finish('LED','314755',.05,.33)


@contextmanager
def local(origin, angles=(0,0,0),scale=1):
    placement=Matrix.Translation(origin)@Euler(angles).to_matrix().to_4x4()
    transforms.append(transforms[-1]@placement@Matrix.Scale(scale,4))
    try:
        yield
    finally:
        transforms.pop()


@contextmanager
def steering(pivot):
    global anchor
    anchor=bpy.data.objects.new('Yoke',None)
    bpy.context.collection.objects.link(anchor)
    anchor.location=pivot
    anchor.empty_display_size=.046
    try:
        with local(pivot):
            yield
    finally:
        anchor=None


def mesh(name,mat,verts,faces,bevel=0,smooth=False,reverse=False):
    geom=bpy.data.meshes.new(name)
    geom.from_pydata([transforms[-1]@V(p) for p in verts],[],[f[::-1] for f in faces] if reverse else faces)
    geom.update()
    geom.materials.append(paint[mat])
    o=bpy.data.objects.new(name,geom)
    bpy.context.collection.objects.link(o)
    if anchor:
        o.parent=anchor
        geom.transform(Matrix.Translation(-anchor.location))
    if smooth:
        geom.shade_smooth()
    if bevel:
        b=o.modifiers.new('Rolled tool radius','BEVEL')
        b.width=bevel
        b.segments=3 if bevel>=.004 else 2
        b.limit_method='ANGLE'
        b.angle_limit=.46
        b.harden_normals=True
        b.use_clamp_overlap=True
        w=o.modifiers.new('Face weighted highlights','WEIGHTED_NORMAL')
        w.keep_sharp=True
    pieces.append(o)
    return o


def loft(name,mat,rings,closed=True,bevel=0,smooth=True,reverse=False,loop=False):
    k,n=len(rings[0]),len(rings)
    faces=[]
    for i in range(n if loop else n-1):
        a,b=i*k,((i+1)%n)*k
        for j in range(k if closed else k-1):
            m=(j+1)%k
            faces.append((a+j,a+m,b+m,b+j))
    if closed and not loop:
        faces.extend([tuple(reversed(range(k))),tuple(range(k*(n-1),n*k))])
    return mesh(name,mat,[v for row in rings for v in row],faces,bevel,smooth,reverse)


def shell(name,mat,stations,profile,s=1):
    rings=[[(s*(x+u*w),d,z+v*h) for u,v in profile] for x,d,z,w,h in stations]
    return loft(name,mat,rings,reverse=(s<0))


def panel(name,mat,outline,depth,thick,bevel=.002):
    area=sum(a*d-b*c for (a,b),(c,d) in zip(outline,outline[1:]+outline[:1]))
    pts=outline if area<0 else outline[::-1]
    return loft(name,mat,[[(x,y,z) for x,z in pts] for y in (depth,depth+thick)],bevel=bevel,smooth=False)


def block(name,mat,p,size,bevel=.002,cut=0):
    x,y,z=p
    a,b,h=[v*.5 for v in size]
    r=min(cut,a*.9,h*.9)
    pts=[(-a,h-r),(-a+r,h),(a-r,h),(a,h-r),(a,-h+r),(a-r,-h),(-a+r,-h),(-a,-h+r)] if r else [(-a,h),(a,h),(a,-h),(-a,-h)]
    return panel(name,mat,[(x+u,z+v) for u,v in pts],y-b,2*b,bevel)


def tube(name,mat,path,r,steps=3,facets=10,flat=1):
    pts=[V(p) for p in path]
    radii=r if isinstance(r,(list,tuple)) else [r]*len(pts)
    line=[]
    for i in range(len(pts)-1):
        a,b,c,d=pts[max(0,i-1)],pts[i],pts[i+1],pts[min(len(pts)-1,i+2)]
        for j in range(steps):
            t=j/steps
            point=.5*(2*b+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t)
            line.append((point,radii[i]*(1-t)+radii[i+1]*t))
    line.append((pts[-1],radii[-1]))
    rings=[]
    axis=V((0,1,0))
    for i,(p,radius) in enumerate(line):
        tangent=(line[min(i+1,len(line)-1)][0]-line[max(0,i-1)][0]).normalized()
        if abs(axis.dot(tangent))>.985:
            axis=V((0,0,1)) if abs(tangent.z)<.95 else V((1,0,0))
        axis=(axis-axis.dot(tangent)*tangent).normalized()
        perp=tangent.cross(axis)
        rings.append([p+radius*(axis*cos(tau*j/facets)*flat+perp*sin(tau*j/facets)) for j in range(facets)])
    return loft(name,mat,rings)


def lathe(name,mat,p,section,n=20,knurl=0,loop=False):
    x,y,z=p
    rings=[[(x+(radius-(i%2)*knurl)*cos(tau*i/n),y+dy,z-(radius-(i%2)*knurl)*sin(tau*i/n)) for i in range(n)] for dy,radius in section]
    return loft(name,mat,rings,loop=loop,smooth=n>10)


def cap(name,mat,x,y,z,r,h,n=16):
    e=min(h*.19,r*.2)
    return lathe(name,mat,(x,y,z),[(-h,r-e),(-h+e,r),(0,r)],n)


def screw(x,y,z,r=.005):
    lathe('Flush socket rim','Steel',(x,y,z),[(-.46*r,.45*r),(-.49*r,.78*r),(-.28*r,r),(.22*r,r),(.22*r,.42*r)],12,loop=True)
    cap('Hex socket','Seal',x,y,z,r*.53,r*.36,6)


def encoder(x,y,z,r=.017):
    cap('Recess','Seal',x,y,z,r*1.27,.004)
    cap('Stainless ferrule','Alloy',x,y-.003,z,r*1.11,.004)
    lathe('Knurled drum','Graphite',(x,y-.006,z),[(-r*1.07,.82*r),(-r*.93,r),(0,r)],48,.095*r)
    face=y-.006-r*1.08
    cap('Turned thumb dial','Alloy',x,face+.004,z,.84*r,.006)
    cap('Boss','Steel',x,face,z,.60*r,.003)
    with local((x,face-.003,z),(0,-.61,0)):
        block('Dial witness','Seal',(0,0,r*.49),(.002,.001,r*.67),.00032)


def key(x,y,z,r=.012,color='Amber'):
    cap('Pushbutton collar','Seal',x,y,z,1.4*r,.006)
    cap('Stainless seat','Steel',x,y-.004,z,1.14*r,.005)
    cap('Thumb button',color,x,y-.007,z,r,.007)


def guard(x,y,z,mat='Amber'):
    with local((x,y,z)):
        block('Rocker well','Seal',(0,-.002,0),(.036,.009,.058),.003,.005)
        with local((0,-.013,0),(.35,0,0)):
            block('Rocker',mat,(0,0,0),(.017,.015,.031),.003)
            block('Contact band','Seal',(0,-.0087,-.01),(.014,.001,.002),.0004)
        for s in (-1,1):
            tube('Safety hoop','Alloy',[(s*.016,0,-.024),(s*.016,-.024,-.003),(s*.016,-.03,.024),(s*.012,-.018,.029),(s*.012,0,.029)],.0034,2,8)


def display(width,height):
    u,v=width/2,height/2
    obj=mesh('DashScreen','Display',[(-u,0,-v),(u,0,-v),(u,0,v),(-u,0,v)],[(0,1,2,3)])
    uv=obj.data.uv_layers.new(name='UVMap')
    for loop,coord in zip(uv.data,[(0,0),(1,0),(1,1),(0,1)]):
        loop.uv=coord


def revs(x0,step,y,z,dz=0,round_lamp=False):
    for s in [-1,1]:
        for i in range(8):
            x=s*(x0+i*step)
            if round_lamp:
                cap('Lamp bezel','Steel',x,y,z+i*dz,.0066,.004,12)
                cap('Lens','LED',x,y-.003,z+i*dz,.0047,.004,12)
            else:
                block('Lens','LED',(x,y-.003,z+i*dz),(step*.72,.007,.0075),.0009)


def scale_ticks(x,y,z,r,step=13):
    for j in range(step):
        angle=-2.24+j*4.48/(step-1)
        with local((x,y,z),(0,angle,0)):
            block('Screen print','Amber' if j>=step-2 else 'Ceramic',(0,0,r),
                  (.0015,.0006,.005 if j%3==0 else .0026),0)


def badge(y,z,mat='Lacquer'):
    for s in (-1,1):
        panel('Flight insignia',mat,[(s*x,z+h) for x,h in
            [(.001,-.011),(.016,.01),(.011,.01),(.001,-.002)]],y,.001,0)
        panel('Flight insignia','Alloy',[(s*x,z+h) for x,h in
            [(.005,-.011),(.021,.010),(.026,.010),(.010,-.011)]],y,.001,0)
