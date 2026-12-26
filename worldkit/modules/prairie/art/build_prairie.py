"""Build original, metre-scale farm and freight scenery in Blender.

blender -b --factory-startup --python-exit-code 1 -P build_prairie.py
Pass -- --save to also keep an editable .blend beside this script.
Authoring coordinates match the consumer: Y is up, train heads +X,
farmhouse fronts and the axis of the wind rotor face +Z.
"""
import hashlib
import json
import sys
from math import cos, sin, tau, pi, radians, sqrt
from pathlib import Path
import random

import bpy
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parent / 'assets' / 'prairie.glb'
OUTPUT.parent.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
paint = bpy.data.materials.new('Prairie')
summary = {}

# Pigment and surface codes for the matching Worldkit finish shader.
iron = ('413d39', 1)
steel = ('676466', 1)
rail = ('928a7b', 1)
zinc = ('a09d8f', 1)
concrete = ('bcb09a', 2)
cement = ('8e8372', 2)
white = ('e0d9c4', 3)
shell = ('eceada', 3)
red = ('ad442e', 4)
roof = ('853224', 4)
yellow = ('e9aa43', 3)
ink = ('292a2a', 1)
glass = ('37494f', 5)
lamp = ('ffe3a4', 6)
brick = ('873927', 7)
wood = ('675144', 7)
rust = ('923e2d', 8)
coach = ('7b3020', 8)
rubber = ('28231f', 0)


def linear(hexcode):
    return tuple(((c / 255 + .055) / 1.055) ** 2.4 for c in bytes.fromhex(hexcode))


def part(name, lod=False):
    global verts, faces, tint, kinds, soft, far, title
    far = lod
    title = name + ('Far' if lod else '')
    verts, faces, tint, kinds, soft = [], [], [], [], []
    random.seed(name)


def vertex(point, material, gain=1):
    rgb, kind = material
    tint.append([gain * c for c in linear(rgb)])
    kinds.append(kind)
    x, y, z = point
    verts.append(V((x, -z, y)))
    return len(verts) - 1


def face(indices, curved=False):
    faces.append(indices)
    soft.append(curved)


def loft(rings, material, curved=False, gain=1, caps=True):
    # Points wind CCW as seen from beyond the last ring.
    count = len(rings[0])
    base = len(verts)
    for ring in rings:
        for p in ring:
            vertex(p, material, gain)
    if caps:
        face(list(reversed(range(base, base + count))))
        face(list(range(len(verts) - count, len(verts))))
    for i in range(len(rings) - 1):
        for k in range(count):
            a = base + i * count + k
            b = base + i * count + (k + 1) % count
            face((a, b, b + count, a + count), curved)


def box(x, y, z, w, h, d, material, gain=1):
    loft([[(x + i*w, y+j*h, z+k*d) for i, j in
           ((-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5))] for k in (-.5,.5)], material, gain=gain)


def section(a, b):
    u = (V(b) - V(a)).normalized()
    v = V((0, 1, 0)) if abs(u.y) < .97 else V((0, 0, 1))
    side = u.cross(v).normalized()
    return side, u.cross(side)


def spar(a, b, r, material=iron, thin=None):
    u, v = section(a, b)
    loft([[V(p) + u*(i*r) + v*(j*(thin or r)) for i, j in
           ((-1, -1), (1, -1), (1, 1), (-1, 1))] for p in (a,b)], material)


def roundbar(a, b, r, material, n=10, top=None, smooth=True):
    u, v = section(a, b)
    radial = [u*cos(tau*i/n) + v*sin(tau*i/n) for i in range(n)]
    loft([[V(p) + w*radius for w in radial] for p,radius in
          ((a,r), (b, r if top is None else top))], material, smooth)


def cyl(x, z, low, high, r, material, n=16, top=None):
    roundbar((x,low,z), (x,high,z), r, material, n, top)


def extrude(points, a, b, material):
    loft([[(x,y,z) for x,y in points] for z in (a,b)], material)


def save():
    # Short cosine-weighted self-shadow rays bake recesses onto all assets.
    tree = BVHTree.FromPolygons(verts, faces)
    mesh = bpy.data.meshes.new(title)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    mesh.materials.append(paint)
    for poly, smooth in zip(mesh.polygons,soft):
        poly.use_smooth = smooth
    color = mesh.color_attributes.new(name='Color', type='BYTE_COLOR', domain='POINT')
    uv = mesh.uv_layers.new(name='Finish')
    for loop in mesh.loops:
        uv.data[loop.index].uv = (kinds[loop.vertex_index], 0)
    directions = [(cos(i*2.4)*sqrt((i+.5)/14), sin(i*2.4)*sqrt((i+.5)/14),
                   sqrt(1-(i+.5)/14)) for i in range(14)]
    for i, v in enumerate(mesh.vertices):
        normal = v.normal
        q = normal.to_track_quat('Z', 'Y')
        hit = 0
        for x,y,z in directions:
            dist = tree.ray_cast(v.co + .018*normal, q @ V((x,y,z)), 3.6)[3]
            if dist is not None:
                hit += 1 - dist/4
        gain = max(.28, 1 - hit*.053) * (1 - max(0,-normal.z)*.12)
        color.data[i].color = [c*gain for c in tint[i]] + [1]
    obj = bpy.data.objects.new(title,mesh)
    bpy.context.collection.objects.link(obj)
    summary[title] = {'triangles': sum(len(f)-2 for f in faces)}
    print(title, summary[title], flush=True)


def porch_window(x, y, z, w, h, side, lit=False):
    box(x, y, z, w, h, .24, white)
    box(x, y, z + side*.12, w-.22, h-.23, .11, lamp if lit else glass)
    if not far:
        box(x,y,z + side*.18,w-.18,.065,.05,white)
        box(x,y,z + side*.18,.07,h-.2,.045,white)
        box(x,y-h/2,z + side*.18,w+.16,.12,.28,zinc)


def barn():
    # Double pitch gambrel with a lean-to, ventilator and hay loft.
    box(0,-2,0,13.1,4.4,23.2,cement)
    extrude([(-6.4,.1),(6.4,.1),(6.4,5.1),(4.7,9.1),(0,11.4),(-4.7,9.1),(-6.4,5.1)],-11.5,11.5,red)
    for side in (-1,1):
        for x,y,X,Y in (
                (0,11.62,4.82,9.25),(4.82,9.25,6.72,4.82)):
            a,b = x*side,X*side
            if side<0:
                a,b,y,Y=b,a,Y,y
            extrude([(a,y-.29),(b,Y-.29),(b,Y),(a,y)],-12,12,roof)
            for end in (-12,12):
                spar((a,y-.13,end),(b,Y-.13,end),.12,white)
            if not far:
                for j in range(18):
                    z = 1.36*j-11.55
                    spar((a,y,z),(b,Y,z),.052,('bb6d49',4))
        box(side*6.43,2.7,0,.15,4.8,23.1,red,.66)
        if not far:
            for j in range(30):
                box(side*6.52,2.56,j*.78-11.3,.09,4.68,.095,red,random.uniform(.83,1.1))
        for end in (-1,1):
            box(6.37*side,2.66,end*11.49,.23,5.1,.24,white)
        z = side*11.58
        box(0,2.67,z,6.2,5.08,.23,ink)
        for k in (-1,1):
            cx=k*1.46
            box(cx,2.62,z+side*.1,2.84,4.81,.21,roof)
            for direction in (-1,1):
                spar((cx-1.28,2.65+2.25*direction,z+side*.25),
                     (cx+1.28,2.65-2.25*direction,z+side*.25),.08,white)
                box(cx+1.36*direction,2.67,z+side*.25,.17,4.92,.11,white)
                box(cx,2.67+2.31*direction,z+side*.25,2.8,.16,.11,white)
        box(0,5.27,z+side*.15,8.4,.23,.25,steel)
        porch_window(0,7.88,z,1.87,2.3,side)
    box(0,11.92,2,1.65,1.85,1.65,white)
    box(0,12.26,2,1.7,.84,1.7,ink)
    cyl(0,2,12.68,14,1.59,zinc,4,.11)
    box(0,11.58,0,.52,.25,24.2,zinc)
    box(-8.5,1.42,-2,4.13,3.5,15.5,red,.76)
    extrude([(-11,3),(-6.35,4.42),(-6.35,4.65),(-11,3.25)],-10.2,6,zinc)
    box(-8.5,-1.9,-2,4.38,4.1,15.8,cement)


def house():
    box(0,-1.86,0,14.4,4.42,10.42,cement)
    box(0,3.56,0,14,6.64,10,white)
    box(0,6.8,0,15,.46,10.71,roof)
    for s in (-1,1):
        # Long hipped roof with fieldstone chimney and projecting gable.
        p = [(-7.7,6.96,5.5*s),(7.7,6.96,5.5*s),(4.3,10.1,0),(-4.3,10.1,0)]
        ids = [vertex(v,steel) for v in p]
        face(ids[::s])
        p = [(7.7*s,6.96,5.5),(7.7*s,6.96,-5.5),(4.3*s,10.1,0)]
        face([vertex(v,steel) for v in p][::s])
        for x in (-5,-2,2,5):
            for y in (2.2,5.38):
                porch_window(x,y,s*5.04,1.42,1.91,s,x==2 or (x==-5 and y==5.38))
    extrude([(-5,5),(.1,5),(.1,7.7),(-2.45,9.85),(-5,7.7)],1.1,5.36,white)
    porch_window(-2.45,7.58,5.37,1.4,1.6,1)
    for s in (-1,1):
        a,b=-2.45,-2.45+s*2.94
        poly=[(a,9.86),(b,7.33),(b,7.56),(a,10.09)]
        extrude(poly[::s],.38,5.63,steel)
    box(4.5,7.9,-2,1.24,6,1.5,brick)
    box(4.5,10.95,-2,1.46,.29,1.7,concrete)
    box(0,1.67,5.1,1.62,2.72,.27,roof)
    box(0,-1.68,6.53,14.23,4.32,3.2,cement)
    for x in (-6.77,-3.5,-1.2,1.2,3.5,6.77):
        box(x,1.93,7.86,.21,3,.22,white)
    box(0,3.44,6.54,14.82,.32,3.8,steel)
    for i in range(3):
        box(0,.34-.14*i,8.51+.38*i,2.76,.2,.42,concrete)
    for s in (-1,1):
        for y in (.57,1.57):
            box(s*4, y, 7.91, 5.76,.13,.15,white)
        if not far:
            for i in range(22):
                box(s*(1.28 + .26*i),1.06,7.9,.076,1,.069,white)


def grainbin():
    n = 14 if far else 32
    cyl(0,0,-6,.85,6.95,cement,n)
    cyl(0,0,.65,11.1,6.45,zinc,n)
    cyl(0,0,11,14.3,6.92,rail,n,.82)
    cyl(0,0,14.23,14.83,.94,steel,10)
    for y in (1,5,9,10.83):
        cyl(0,0,y,y+.12,6.56,steel,n)
    if not far:
        for i in range(16):
            x,z=sin(tau*i/16),cos(tau*i/16)
            spar((x*6.47,.4,z*6.47),(x*6.47,11,z*6.47),.08,rail)
            spar((x*6.84,11.06,z*6.84),(x*.73,14.32,z*.73),.055,zinc)
        box(0,1.79,6.43,1.08,2.18,.26,steel)
        ladder(2,6.37,1,11.8)
    box(0,2,6.31,1.62,2.92,.42,steel)


def ladder(x,z,start,end):
    for s in (-.35,.35):
        box(x+s,(start+end)/2,z,.092,end-start,.102,iron)
    for j in range(int((end-start)/.45)):
        box(x,start+.17+j*.45,z,.72,.055,.078,zinc)


def elevator():
    # Concrete slip-form bins in two ranks with a steel head gallery.
    box(0,-5,0,63,11.5,24.5,cement)
    for i in range(4):
        x=-24+i*11.6
        for k in (-1,1):
            z=5.84*k
            n=14 if far else 26
            m=(('cbc0a8','bfb79e','b6aa93','c1b499')[(i+k)%4],2)
            cyl(x,z,.4,48,5.92,m,n)
            cyl(x,z,47.9,48.54,6.03,zinc,n)
            cyl(x,z,48.52,49.65,5.92,cement,n,.71)
            cyl(x,z,.2,2.72,6,cement,n)
            cyl(x,z,49.43,50.36,.94,steel,8)
            box(x,2.64,k*11.63,2.28,3.99,.55,iron)
            box(x,4.8,k*11.88,3.46,.3,1.76,zinc)
            if not far:
                for h in (7,19,31,43):
                    cyl(x,z,h,h+.117,5.971,cement,n)
                for s in (-1,1):
                    box(x+s*2.86,24.85,k*11.046,.22,45.2,.35,cement)
                box(x,3.46,k*11.93,.84,.19,.28,lamp)
    box(24.29,36.1,0,14.5,72,19.4,concrete)
    box(30.28,34.3,4.72,5.08,68.6,4.9,cement)
    box(21.48,67.14,0,13.58,8.17,21.68,concrete)
    box(24,71.83,0,18.78,1.42,22.66,iron)
    box(25,74,-2,9.03,3.68,10.5,zinc)
    box(25,76,-2,9.85,.33,11.05,steel)
    box(31,11.6,-1,7.8,23,21,cement)
    box(31,23.3,-1,9.2,.6,22,zinc)
    box(32,3.25,-11.4,4.15,5,.49,ink)
    for k in (-1,1):
        z = k*10.91
        for x in (16.6,18.5,20.4,22.3,24.2,26.1):
            box(x,68.54,z,1.17,2.61,.24,glass)
        for h in range(12,64,7):
            box(22,h,k*9.77,1.33,2.66,.27,ink)
        for x in (18.15,25.35,30.8):
            box(x,31.9,k*9.79,.44,62,.35,cement)
        box(-5,53.95,k*4.93,44.3,.77,2.13,iron)
        box(-5,54.93,k*5.1,44.3,1.46,1.81,zinc)
        box(-5,55.77,k*5.1,44.64,.24,2.1,steel)
        for x in (-24,-12.4,-.8,10.8):
            spout=(x,50.04,k*5.84)
            roundbar(spout,(x,54.32,k*5.02),.43,steel,6)
            for s in (-1,1):
                spar((x+s*2.46,48.95,k*5.24),(x+s*.42,54,k*5.24),.21,steel)
        # Braced sloping feed and elevated handrails.
        spar((16,64.6,k*6.26),(-18,55.46,k*5.8),.48,rail)
        spar((16,64.22,k*6.2),(3,55.31,k*5.8),.34,steel)
        for s in (-1,1):
            box(-5,52.3,k*4.94+s,44,.22,.25,steel)
            if not far:
                for j in range(16):
                    spar((-27+2.75*j,52.3 if j%2 else 53.72,k*4.94+s),
                         (-24.25+2.75*j,53.72 if j%2 else 52.3,k*4.94+s),.09,iron)
        if not far:
            box(-4.92,54,k*6.79,44.4,.17,1.67,zinc)
            box(-4.92,55.3,k*7.59,44.5,.12,.12,yellow)
            for j in range(20):
                box(-26.84+2.3*j,54.54,k*7.59,.1,1.54,.12,steel)
            box(24,63.25,k*11.08,17.84,.32,2.11,steel)
            ladder(28,k*10.08,2.11,64.88)
    for x,z in ((19,8.45),(26.74,-7.6)):
        cyl(x,z,72,78,.42,steel,8)
        cyl(x,z,77,80,.08,iron,6)
        cyl(x,z,79.86,80.29,.19,lamp,6)
    if not far:
        for j in range(7):
            box(31.92,26+j*6,-3.44,.83,1.15,6.8,glass)
            for k in (-1,1):
                box(32.36,26+j*6,-3.44+k*1.45,.08,1.18,.14,iron)
        for k in (-1,1):
            for i in range(7):
                x=-28.5+i*7.2
                box(x,.74,12*k,2.82,.37,.69,cement)
                box(x,1.52,12*k,2.45,1.52,.52,steel)


def tower():
    n = 14 if far else 26
    cyl(0,0,-12,1.14,7.65,cement,n)
    cyl(0,0,1.1,2.46,4.68,concrete,n,3.68)
    cyl(0,0,2.4,108.53,3.41,shell,n,1.99)
    for y in (3.2,32.72,60,84,106):
        cyl(0,0,y,y+.26,3.52-.0134*y,rail,n)
    cyl(0,0,106.6,108.82,2.27,iron,n)
    # Filleted octagonal nacelle with underslung cooling bay.
    loft([[(x*r,110+y*r,z) for x,y in
           ((-2.35,-1.3),(-1.42,-2.55),(1.42,-2.55),(2.35,-1.3),
            (2.24,1.58),(1.7,2.19),(-1.7,2.19),(-2.24,1.58))]
          for r,z in ((.8,-9.62),(1,-8.38),(1,1.96),(.74,3.83))], white)
    box(0,109.9,-9.65,3.02,2.32,.3,steel)
    box(0,112.58,-4.14,3,1.12,6.05,zinc)
    roundbar((0,110,3),(0,110,6),1.36,steel,14)
    if not far:
        for k in (-1,1):
            box(k*2.32,110,-4.18,.18,1.53,5.51,steel)
            for j in range(12):
                box(k*2.41,110,-6.8+j*.48,.095,1.65,.19,white)
            cyl(k*1.24,-6.34,113,114,.1,steel,6)
            cyl(k*1.24,-6.34,114,114.49,.18,lamp,6)
        box(0,3.96,3.4,1.52,2.74,.33,zinc)
        box(0,2.45,4,.75,1,1,cement)


def rotor():
    # Spanwise chord, twist, sweep and taper. The root is round and the
    # twisted section flattens to a slender trailing edge out at the tip.
    n=12 if far else 20
    roundbar((0,0,-1.45),(0,0,1.61),2.08,white,n,1.66)
    roundbar((0,0,1.61),(0,0,3.1),1.66,shell,n,.46)
    sections = [(1.72,1.73,.7,0,31),(5,1.89,.62,.01,28),(11,3.96,.29,.74,23),
                (18,4.02,.215,.93,14),(37,2.99,.165,.98,7),(53,2.22,.15,1.14,2),
                (60,1.71,.127,1.62,.25),(63,1.53,.13,1.93,0),
                (67,.84,.12,2.76,-2),(68,.21,.16,3.21,-3)]
    for b in range(3):
        angle = tau*b/3
        rings = []
        for r,w,h,offset,twist in sections:
            ring=[]
            for j in range(6 if far else 12):
                t = tau*j/(6 if far else 12)
                u = .5*w*cos(t)
                v = .5*w*h*sin(t)*(1+.34*cos(t))
                a = radians(twist)
                x = offset + u*cos(a) - v*sin(a)
                z = -.016*r - u*sin(a) - v*cos(a)
                ring.append((x*cos(angle)-r*sin(angle),r*cos(angle)+x*sin(angle),z))
            rings.append(ring)
        loft(rings[:7],shell,True)
        loft(rings[6:],red,True,caps=False)
        face(list(range(len(verts)-len(rings[0]),len(verts))),True)


def carriage(length, span, engine=False):
    box(0,1.36,0,length-.72,.43,3.01,iron)
    box(0,1.04,0,length-.98,.4,.93,ink)
    for s in (-1,1):
        centre=span*s
        box(s*(length*.5-.29),.93,0,.67,.29,.43,iron)
        box(centre,.71,0,3.12,.68,2.26,ink)
        if far:
            continue
        for x in ([centre-1.31,centre,centre+1.31] if engine else [centre-.96,centre+.96]):
            roundbar((x,.51,-1.19),(x,.51,1.19),.138,steel,6)
            for k in (-1,1):
                roundbar((x,.50,.68*k),(x,.50,.9*k),.5,rubber,12)
                roundbar((x,.5,1.14*k),(x,.5,1.37*k),.219,rail,8)
        for k in (-1,1):
            box(centre,.81,k*1.205,3.11,.27,.24,steel)
            box(centre,.55,k*1.22,1.12,.31,.2,iron)
            for j in (-1,0,1):
                cyl(centre+.29*j,k*1.32,.48,1.01,.107,rail,6)
    if not far:
        roundbar((2,.88,-.6),(2,.88,.61),.39,steel,8)
        box(-2,.95,0,2.62,.48,1.54,iron)


def wagon():
    carriage(18.4,6.3)
    box(0,3.14,0,17.5,3.36,2.91,coach)
    # Bent roof over a strong lower sill, sliding doors and repairs.
    loft([[(x,y,z) for y,z in ((4.74,-1.54),(4.93,-1.54),(5.22,0),
                                (4.93,1.54),(4.74,1.54))] for x in (-8.84,8.84)],rust)
    for k in (-1,1):
        box(0,1.59,k*1.515,17.6,.24,.22,rust)
        box(0,4.74,k*1.503,17.5,.14,.18,rust)
        box(0,3.2,k*1.517,4.32,2.97,.14,rust)
        if not far:
            for x in (-8.67,-7.53,-6.4,-5.27,-4.15,-3.04,-2.13,2.13,3.04,4.15,5.27,6.4,7.53,8.67):
                box(x,3.11,1.51*k,.161,3.05,.185,rust,random.uniform(.8,1.35))
            for h in (1.86,2.03,2.76,3.12,3.78,4.26,4.58):
                box(0,h,1.596*k,4.26,.09,.13,coach)
            box(.45,3.04,k*1.671,.09,2.55,.12,steel)
            box(-1.82,3.11,k*1.65,.19,2.78,.11,coach)
            box(-2.15,4.56,k*1.608,8.57,.104,.14,ink)
            box(-.07,3.05,k*1.67,1.17,.15,.13,rail)
            for j in range(8):
                box(k*8.77,1.97+j*.369,0,.11,.17,2.66,rust)
            for j in range(-8,9):
                box(j+.03,1.57,1.644*k,.37,.068,.056,yellow)
                spar((j,5.23,0),(j,4.96,1.52*k),.041,('ac5842',8))
            for j in range(3):
                box(6.91,3.48+j*.2,1.497*k,.83,.082,.09,white)
            ladder(-8.02,k*1.74,1.08,4.84)
            box(-8.02,1.04,k*1.59,1.02,.1,.43,iron)
            box(-3.57,2.82,k*1.482,.63,.79,.079,('9a5542',8))
            box(4.7,3.75,k*1.491,.56,.56,.083,('b34a39',8))


def engine():
    carriage(23,8,True)
    box(0,.84,0,9.58,1.31,2.58,steel)
    box(0,1.6,0,22.5,.37,3.29,yellow)
    box(-2.95,3.25,0,14.87,3.28,2.21,('c04c21',8))
    box(-3.11,4.64,0,15.17,.68,2.49,iron)
    box(-7.81,4.37,0,5.33,1.09,2.85,steel)
    box(6.1,3.23,0,4.34,3.08,3.13,yellow)
    box(6.53,4.34,0,3.65,1.18,3.22,ink)
    box(6.45,5.04,0,4.23,.29,3.39,iron)
    box(9.08,2.67,0,2.79,2.11,2.39,('cc5323',8))
    box(10.91,1.02,0,.61,1.54,3.17,iron)
    for k in (-1,1):
        box(-3,2.28,k*1.13,14.34,.25,.14,white)
        box(-5,3.88,k*1.15,9,.77,.132,ink)
        box(10.5,3.24,k*.57,.23,.31,.38,lamp)
        box(8.4,4.41,k*.81,.21,.79,1.26,glass)
        box(5.39,4.28,k*1.63,1,.81,.11,glass)
        box(6.96,4.28,k*1.63,1.36,.81,.11,glass)
        if not far:
            for i in range(19):
                box(-9.7+i*.75,2.31,k*1.58,.067,1.15,.067,yellow)
            box(-2.88,2.89,k*1.58,14.06,.074,.07,yellow)
            for j in range(4):
                box(10.7,.68+j*.31,k*1.31,.45,.1,.57,steel)
            for i in range(18):
                box(-9.12+i*.46,3.84,k*1.259,.081,.73,.12,steel)
                box(-10+i*.73,2.75,k*1.114,.057,2.11,.11,coach)
            for i in range(3):
                x=-9.84+i*1.65
                cyl(x,0,4.92,5.09,.78,steel,14)
                cyl(x,0,5.05,5.14,.66,ink,14)
            cyl(-1.64,.54*k,4.91,5.42,.31,ink,8)
            box(-3.18,5.14,0,2.13,.49,1.55,steel)
            box(8.35,4.97,k*.89,.44,.076,1.66,steel)


def bridge():
    # 8 m repeat, rail surface at Y=0. Splayed deck over plate girders.
    box(0,-.85,0,8.16,.64,5.9,cement)
    for s in (-1,1):
        box(0,-2.14,s*2.56,8.14,2.24,.27,iron)
        for y in (-1.08,-3.26):
            box(0,y,s*2.58,8.17,.21,.72,steel)
        box(0,-.161,s*1.235,8.12,.31,.217,steel)
        for x in (-3,-1,1,3):
            box(x,-2.07,s*2.68,.155,2.21,.38,steel)
        if not far:
            box(0,-.043,s*1.235,8.12,.085,.245,zinc)
            spar((-4,-1.22,s*2.39),(4,-3.09,s*2.39),.18,steel)
            box(0,-.63,s*3.02,8.21,.34,.33,iron)
            box(0,.63,s*3.06,8.16,.099,.098,rail)
            box(0,.17,s*3.06,8.16,.067,.069,steel)
            for x in (-3,-1,1,3):
                box(x,-.04,s*3.07,.1,1.49,.097,steel)
    if not far:
        for i in range(9):
            box(-3.56 + i*8/9,-.41,0,.43,.27,4.28,wood)
        box(0,-1.79,0,.32,1.7,5.1,iron)
    else:
        box(0,-.438,0,8.04,.23,4.14,wood)


for distant in (False, True):
    for label, build in [('Barn',barn),('House',house),('Bin',grainbin),
                         ('Elevator',elevator),('Turbine',tower),('Rotor',rotor),
                         ('Wagon',wagon),('Engine',engine),('Rail',bridge)]:
        part(label, distant)
        build()
        save()

if '--save' in sys.argv:
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'prairie.blend'), compress=True)
bpy.ops.export_scene.gltf(filepath=str(OUTPUT),export_format='GLB',export_materials='NONE',
                          export_normals=True,export_texcoords=True,
                          export_vertex_color='ACTIVE',export_yup=True)
digest=lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
(HERE/'provenance.json').write_text(json.dumps({
    'creator':'Worldkit contributors for VERTICAL//NOVA',
    'rights':'Original project-owned procedural geometry, vertex color and ambient shading.',
    'source':'build_prairie.py',
    'sourceSha256':digest(Path(__file__)),
    'asset':'../assets/prairie.glb',
    'sha256':digest(OUTPUT),
    'blender':bpy.app.version_string,
    'meshes':summary,
},indent=2)+'\n')
