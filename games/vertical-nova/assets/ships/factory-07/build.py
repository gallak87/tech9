"""Rebuild Factory 07. Run from games/vertical-nova in background Blender 5.2."""
import argparse
from math import atan, cos, pi, sin
from pathlib import Path
import sys
sys.dont_write_bytecode = True

import bpy
from mathutils import Vector

root = Path(__file__).resolve().parent
sys.path.insert(0, str(root))
parser = argparse.ArgumentParser()
parser.add_argument('--preview', action='store_true')
parser.add_argument('--probe', action='store_true')
parser.add_argument('--save', action='store_true')
parser.add_argument('--gpu', action='store_true')
parser.add_argument('--out', type=Path, default=Path('.experiments/factory-07'))
args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
args.out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
if args.gpu:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices_for_type('METAL')
    for device in prefs.devices:
        device.use = device.type == 'METAL'
    scene.cycles.device = 'GPU'
scene.cycles.samples = 4 if args.preview else 40
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 5
scene.cycles.diffuse_bounces = 2
scene.cycles.glossy_bounces = 3
scene.cycles.sample_clamp_indirect = 5
scene.cycles.adaptive_threshold = 0.025
scene.cycles.blur_glossy = 0.5
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.render.resolution_percentage = 100
scene.render.resolution_x, scene.render.resolution_y = (1200,480) if args.preview else (3840,1536)
scene.render.image_settings.file_format = 'PNG' if args.preview else 'WEBP'
scene.render.image_settings.quality = 96
scene.render.image_settings.color_mode = 'RGB'
scene.render.filepath = str(args.out.resolve() / ('preview.png' if args.preview else 'factory-07.webp'))

def node(tree, kind, **attrs):
    n = tree.nodes.new('ShaderNode'+kind)
    for k,v in attrs.items():
        setattr(n,k,v)
    return n

def mat(name, color, metal=0.0, rough=0.38, glow=0, texture=None):
    m = bpy.data.materials.new(name)
    m.use_nodes=True
    tree=m.node_tree
    shader=tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(*color,1)
    shader.inputs['Metallic'].default_value=metal
    shader.inputs['Roughness'].default_value=rough
    if glow:
        shader.inputs['Emission Color'].default_value=(*color,1)
        shader.inputs['Emission Strength'].default_value=glow
    if texture:
        tex=node(tree,'TexCoord')
        noise=node(tree,'TexNoise')
        noise.inputs['Scale'].default_value=texture
        noise.inputs['Detail'].default_value=6
        noise.inputs['Roughness'].default_value=.66
        tree.links.new(tex.outputs['Object'],noise.inputs['Vector'])
        roughness=node(tree,'MapRange')
        roughness.inputs[3].default_value=rough-.09
        roughness.inputs[4].default_value=rough+.09
        tree.links.new(noise.outputs[0],roughness.inputs[0])
        tree.links.new(roughness.outputs[0],shader.inputs['Roughness'])
        bump=node(tree,'Bump')
        bump.inputs['Strength'].default_value=.35
        bump.inputs['Distance'].default_value=.006
        tree.links.new(noise.outputs[0],bump.inputs['Height'])
        tree.links.new(bump.outputs[0],shader.inputs['Normal'])
    return m

iron=mat('Gunmetal',(0.056,0.071,0.095),.68,.33)
alloy=mat('Bead blasted aluminium',(.34,.38,.42),.82,.28)
char=mat('Graphite',(.016,.021,.034),.52,.37)
rubber=mat('Nitrile',(.006,.009,.014),.12,.51)
enamel=mat('Vermilion enamel',(.68,.017,.012),.54,.27)
ceramic=mat('Bone enamel',(.72,.73,.74),.28,.31)
glazing=mat('Polarized glass',(.017,.045,.072),.56,.115)
rail=mat('Brushed steel',(.135,.155,.18),.76,.31,texture=38)
concrete=mat('Sealed aggregate',(.045,.057,.078),.38,.244,texture=9)
deck=mat('Smoky titanium',(.049,.056,.073),.41,.241,texture=23)
white=mat('Overhead panels',(.84,.91,1),glow=7)
red=mat('Red LEDs',(1,.009,.003),glow=9)
warm=mat('Work lights',(1,.58,.33),glow=5)
amber=mat('Interlock', (1,.24,.02),glow=4)

def mesh(name, verts, faces, m, bevel=0):
    data=bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    data.materials.append(m)
    ob=bpy.data.objects.new(name,data)
    scene.collection.objects.link(ob)
    if bevel:
        mod=ob.modifiers.new('Rolled edges','BEVEL')
        mod.width=bevel
        mod.segments=2
        mod.harden_normals=True
        ob.modifiers.new('Face weighting','WEIGHTED_NORMAL')
    return ob

def box(name,m,p,d,b=0,ry=0,rz=0):
    x,y,z=[v*.5 for v in d]
    ob=mesh(name,[(u*x,v*y,w*z) for w in (-1,1) for v in (-1,1) for u in (-1,1)],
        [(0,2,3,1),(4,5,7,6),(0,1,5,4),(2,6,7,3),(0,4,6,2),(1,3,7,5)],m,b)
    ob.location=p
    ob.rotation_euler=(0,ry,rz)
    return ob

def beam(name,m,a,b,width):
    a,b=Vector(a),Vector(b)
    ob=box(name,m,(a+b)*.5,(width,width,(a-b).length))
    ob.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler()
    return ob

def area(name,p,target,w,h,power,c):
    data=bpy.data.lights.new(name,'AREA')
    data.shape='RECTANGLE'
    data.size=w
    data.size_y=h
    data.energy=power
    data.color=c
    ob=bpy.data.objects.new(name,data)
    scene.collection.objects.link(ob)
    ob.location=p
    ob.rotation_euler=(Vector(target)-Vector(p)).to_track_quat('-Z','Y').to_euler()
    return ob

def stencil(body, size, p, m, slant=.14):
    text=bpy.data.curves.new(body,'FONT')
    text.body=body
    text.size=size
    text.align_x='CENTER'
    text.align_y='CENTER'
    text.shear=slant
    text.offset=.016*size
    text.materials.append(m)
    obj=bpy.data.objects.new('Stencilled '+body,text)
    scene.collection.objects.link(obj)
    obj.location=p
    obj.rotation_euler=(pi/2,0,0)
    return obj

def ring(name,m,r,width,h,z,a=0,span=2*pi):
    verts,faces=[],[]
    n=max(2,int(256*span/(2*pi)))
    for i in range(n+1):
        t=a+span*i/n
        for rad,up in [(r-width,0),(r,0),(r,h),(r-width,h)]:
            verts.append((cos(t)*rad,sin(t)*rad,z+up))
        if i:
            for j in range(4):
                v=(i-1)*4
                k=(j+1)%4
                faces.append((v+j,v+4+j,v+4+k,v+k))
    return mesh(name,verts,faces,m)

# Clear working deck with a flush concentric induction cradle.
def turntable():
    box('Pit floor',concrete,(0,3,-.23),(62,60,.45))
    for x in range(-20,25,4):
        box('Expansion seam',rubber,(x,3,-.004),(0.018,50,.002))
    for y in range(-14,22,4):
        box('Expansion seam',rubber,(0,y,-.004),(60,.018,.002))
    for x in (-8.7,8.7,14.4):
        box('Safety line',ceramic,(x,0,-.003),(.056,40,.002))
        box('Lane',enamel,(x+.15,0,-.003),(.18,40,.002))
        for y in range(-8,18,2):
            box('Stop bar',ceramic,(x-.24,y,-.003),(.38,.06,.002))
    ring('Well',rubber,7.64,7.64,.01,-.002)
    ring('Outer rail',alloy,7.61,.054,.028,.005)
    ring('Recess',iron,7.51,.32,.028,.005)
    ring('Chamfer',rail,7.1,.16,.05,.006)
    ring('Ceramic shield',char,6.93,.26,.073,.005)
    ring('Pad rim',alloy,6.63,.042,.086,.005)
    ring('Induction deck',deck,6.565,6.565,.088,.004)
    ring('Inner etch',iron,5.74,.025,.001,.093)
    ring('Sight mark',rail,5.65,.011,.001,.093)
    for x in (-10.7,10.7):
        for y in range(-6,14,2):
            box('Flush service hatch',iron,(x,y,.008),(.75,1.93,.018),.006)
            for j in range(9):
                box('Louvre',char,(x,y+.075*j-.24,.02),(.46,.044,.01))

def rotor():
    for i in range(16):
        a=2*pi*i/16
        ring('Radial clamp',iron if i%4 else enamel,7.47,.24,.041,.005,a,.31)
        ring('Latch',alloy,7.49,.26,.045,.005,a+.31,.042)
        ring('Running light',red if i%4 == 0 else white,6.79,.042,.003,.079,a+.005,.29)
        ring('Segment break',rubber,6.56,.82,.001,.094,a,.003)
        for j in range(5):
            ring('Index',alloy,6.47,.11 if j==0 else .055,.002,.093,a+.04*j+.026,.004)
    for i in range(4):
        a=pi*i/2+.16
        ring('Red ceramic',enamel,6.30,.075,.002,.093,a,.64)
        for j in range(3):
            ring('Lock stripe',ceramic,6.30,.075,.002,.093,a+.66+j*.038,.023)

def girder(y,z,w):
    for dz in (0,1):
        box('Truss rail',iron,(0,y,z+dz),(w,.31,.17),.024)
        box('Truss flange',rail,(0,y,z+dz-.1),(w,.37,.043))
    for i in range(-int(w/2),int(w/2)):
        beam('Warren truss',iron,(i,y,z+(i%2)),(i+1,y,z+1-i%2),.103)

def bay():
    # Back wall panels, open flight deck and overhead door assembly.
    box('Roof',char,(0,1,13.3),(50,44,.6))
    for x in (-20,22):
        box('Wall',char,(x,0,6.5),(.45,48,13))
    for x in (-13,19):
        box('Return',iron,(x,21,6.7),(12,.6,14))
    for y in (-12,-5,2,9,16,20):
        girder(y,11.4,42)
        for x in (-17,-12,-6,0,6,12,17):
            box('Lamp housing',char,(x,y,11.15),(4.9,.9,.27),.07)
            box('Diffuser',white,(x,y,10.99),(4.7,.68,.08))
    for i in range(6):
        box('Door segment',iron,(3,20.6,9.25+i*.7),(21,.42,.67),.035)
    box('Door beam',char,(3,20,8.92),(21,1.25,.56),.06)
    box('Lintel',alloy,(3,19.33,8.71),(21,.24,.09))
    for x in (-5,0,5,10):
        box('Header',warm,(x,19.29,8.89),(3.2,.16,.066))
    for side in (-1,1):
        x=3+side*10.45
        box('Pier',iron,(x,19.4,5),(.88,2.5,10),.09)
        box('Track',rubber,(x,18.1,5),(.56,.24,10),.04)
        box('Beacon',red,(x,17.92,4.35),(.071,.034,6))
        for z in (.34,.67,1.,1.33,7.8,8.1,8.4):
            box('Locking jaw',rail,(x,17.94,z),(.89,.39,.13),.016)
        for n in range(3):
            box('Slide',alloy,(x+side*(.6+n*.15),18.6,5),(.09,.18,10))
        beam('Door fillet',iron,(x,19,5.6),(x-side*3.4,19,9),.56)
        beam('Door light',white,(x,18.68,5.75),(x-side*3.2,18.68,8.95),.068)
    # Bay balcony. The windows curve away from the pit at the far end.
    for x in range(-18,-3,2):
        box('Wall plate',iron,(x,12.55,3),(1.97,.23,6),.022)
        box('Observation glass',glazing,(x,12.5,7.64),(1.96,.15,3.32),.02)
        box('Mullion',iron,(x+.96,12.39,7.6),(.12,.26,3.35))
        box('Strip',warm if x%4==0 else white,(x,12.3,8.94),(1.58,.03,.034))
        for z in (3.,6.,9.25):
            box('Panel joint',char,(x,12.42,z),(1.996,.045,.04))
    box('Office',char,(-11,13,11),(16,2,3.4))
    box('Gallery deck',iron,(-11,11.75,5.98),(16,3,.48),.04)
    box('Gallery lip',rail,(-11,10.24,6.09),(16,.17,.1))
    for z in (6.42,6.77,7.16):
        box('Handrail',alloy,(-11,10.35,z),(16,.042,.046))
    for i in range(-19,-2):
        box('Baluster',iron,(i,10.35,6.69),(.062,.092,1.01))
    for x in (-16,-10,-5):
        box('Strip',white,(x,10.27,5.8),(4.2,.12,.09))
    for x in (-17,-14.4,-3.24):
        box('Brace',char,(x,12.19,3),(.57,1.05,6),.04)
        box('Brace flange',rail,(x,11.6,3),(.77,.14,6),.02)
        box('Safety stripe',enamel,(x,11.46,1.32),(.58,.24,2.55),.02)
        box('Light',red,(x,11.29,1.4),(.064,.1,1.87))
    box('Wall graphic',enamel,(-11.24,12.37,2.88),(1.04,.025,6.1),ry=.36)
    box('Wall graphic',enamel,(-10.41,12.37,2.88),(.18,.025,6.1),ry=.36)
    stencil('07',3.38,(-6.2,12.34,4.1),ceramic,.24)
    stencil('V E R T I C A L   / /   N O V A',.28,(-6.14,12.33,2.70),ceramic)
    # Exposed structure on the opposite side, with a row of deep pits.
    for y in (0,5,10,15):
        box('Service cell',iron,(16,y,3.2),(3,4.97,6.4),.12)
        box('Shutter',char,(14.44,y,2.21),(.23,4.31,4.4),.06)
        box('Luminous sill',red,(14.28,y,.29),(.11,4.03,.08))
        box('Strip',white,(14.18,y,4.43),(.24,4.14,.119))
        for i in range(12):
            box('Louvre',iron,(14.29,y,.67+.28*i),(.088,4,.05))
    # Apron boundary out front and flight lane guidance.
    box('Apron',rail,(4,32,-.11),(35,20,.17))
    for i in range(-12,20,2):
        box('Apron wall',iron,(i,38,.4),(1.98,.24,.94),.045)
        box('Apron signal',amber,(i,37.86,.78),(.33,.03,.062))
    for i in range(-6,15,3):
        box('Marker',warm,(i,20.8,.025),(.36,.086,.068))

def details():
    # Framing, conduits, cabinet steelwork and running lamps on the mezzanine.
    for i in range(-8,-1):
        x = i * 2
        for z in (.16,1.94,4.98,5.49):
            box('Panel seam',rubber,(x,12.41,z),(1.995,.036,.018))
        for k in range(0 if -8 <= x <= -4 else 4):
            box('Cooling vent',char,(x,12.37,5.14+.07*k),(1.54,.065,.034))
        for dx in (-.88,.88):
            for z in (.27,1.81,4.89):
                box('Screw',alloy,(x+dx,12.36,z),(.035,.034,.035))
        box('Reveal',rubber,(x,12.39,6.7),(1.99,.13,.64))
        if i%3!=0:
            for j in range(4):
                box('Scope',warm if j==3 else alloy,(x-.32+.18*j,12.29,6.83),(.14,.07,.016))
        for z in (7.55,7.64,7.73,7.82,7.91,8,8.09,8.18):
            box('Screen slat',iron,(x,12.33,z),(1.93,.025,.012))
    for x in (-14.4,-3.24):
        for side in (-1, 1):
            for i in range(3):
                box('Conduit',rail if i==0 else char,(x+side*(.37+.094*i),11.98,3),(.076,.21,5.88))
            for z in (1.,2.77,3.32,5):
                box('Clip',iron,(x+.46*side,11.85,z),(.45,.17,.11))
            for z in (2.79,2.94,3.09):
                box('Stripe',ceramic,(x,11.465,z),(.55,.05,.04))
        for j in range(7):
            box('Stepped shoulder',char,(x,11.47,3.62+j*.21),(.56,.24,.14))
        box('Armour',char,(x,11.22,.41),(.88,.78,.7),.06)
        box('Foot',iron,(x,11.14,.075),(1.02,.97,.14),.022)
        beam('Side strut',iron,(x,11.53,4.4),(x,10.19,5.91),.29)
    for side in (-1,1):
        # Offset diagonal supports at the outer edges of the bay.
        x=side*13
        box('Support',char,(x,7.0,6),(.88,1.05,12),.04)
        box('Support lip',iron,(x,6.46,6),(1,.19,12),.022)
        box('Support strip',red,(x,6.35,5),(.05,.03,8))
        beam('Strut',iron,(x,7,3),(x-side*5,7,10),.55)
        beam('Strip',white,(x,6.71,3.45),(x-side*4.5,6.71,9.75),.068)
        box('Pier',iron,(x,6.78,.79),(1.3,1.83,1.55),.08)
        for j in range(4):
            box('Beacon',amber,(x,5.83,.41+j*.225),(.82,.06,.05))
    for y in (0,5,10,15):
        for i in range(2):
            box('Shutter head',rail,(14.31,y,5.88+.34*i),(.49,4.6,.15),.02)
        for dy in (-2.13,2.13):
            box('Shutter guide',iron,(14.18,y+dy,2.21),(.51,.14,4.51))
        marker=stencil('0'+str(3+y//5),1.05,(14.27,y,3.41),ceramic)
        marker.rotation_euler.z=-pi/2
        for j in range(5):
            box('Hazard',enamel,(14.24,y-.43+j*.22,.73),(.052,.1,.33),rz=0).rotation_euler.x=.4
    for i in range(4):
        box('Conduit',iron,(.6,19.85,9.38+i*.25),(25,.24,.16))
    # A suspended yellow service trolley on the door lintel.
    for x in (7.8,9.5):
        box('Service hoist',rail,(x,15,9.3),(.55,1.4,1.6),.13)
        box('Service hoist lamp',warm,(x,14.26,9.36),(.22,.12,.9))
        for dx in (-.1,.1):
            beam('Cable',rubber,(x+dx,15,9),(x+dx*.2,15,6.52),.038)
    box('Lift',enamel,(8.65,15,6.32),(2.13,.54,.44),.09)
    box('Lift belly',rubber,(8.65,15,6.09),(1.77,.58,.16))
    for i in range(6):
        box('Strip',ceramic,(8.11+.2*i,14.7,6.33),(.09,.036,.34),ry=.4)
    for x in (-2.6,1.0,4.6,8.2):
        for dx in (-1.36,1.36):
            box('Clamp',alloy,(x+dx,19.46,8.76),(.067,.41,.71))

def optics():
    tree=bpy.data.node_groups.new('Lens','CompositorNodeTree')
    scene.compositing_node_group=tree
    tree.interface.new_socket(name='Image', in_out='OUTPUT',socket_type='NodeSocketColor')
    output=tree.nodes.new('NodeGroupOutput')
    render=tree.nodes.new('CompositorNodeRLayers')
    glow=tree.nodes.new('CompositorNodeGlare')
    glow.inputs['Type'].default_value='Fog Glow'
    glow.inputs['Threshold'].default_value=1.47
    glow.inputs['Strength'].default_value=.34
    glow.inputs['Size'].default_value=.73
    tree.links.new(render.outputs['Image'],glow.inputs[0])
    tree.links.new(glow.outputs[0],output.inputs[0])
    render.location=(-580,0)
    glow.location=(-280,0)

def lighting():
    world=bpy.data.worlds.new('Afterglow')
    scene.world=world
    world.use_nodes=True
    tree=world.node_tree
    background=tree.nodes.get('Background')
    tex=node(tree,'TexCoord')
    xyz=node(tree,'SeparateXYZ')
    tree.links.new(tex.outputs['Generated'],xyz.inputs[0])
    region=node(tree,'MapRange')
    region.inputs[1].default_value=-.055
    region.inputs[2].default_value=.41
    tree.links.new(xyz.outputs['Z'],region.inputs[0])
    sky=node(tree,'ValToRGB')
    ramp=sky.color_ramp
    ramp.elements.remove(ramp.elements[1])
    ramp.elements[0].color=(.81,.29,.21,1)
    for v,c in [(.14,(2.3,.73,.25)),(.22,(1.41,.35,.171)),(.32,(.32,.126,.231)),(.46,(.047,.065,.16)),(1,(.034,.06,.164))]:
        ramp.elements.new(v).color=(*c,1)
    tree.links.new(region.outputs[0],sky.inputs[0])
    sun=node(tree,'VectorMath',operation='DISTANCE')
    tree.links.new(tex.outputs['Generated'],sun.inputs[0])
    sun.inputs[1].default_value=Vector((.12,1,.052)).normalized()
    disc=node(tree,'ValToRGB')
    for key,v,c in zip([disc.color_ramp.elements[0],disc.color_ramp.elements.new(.03),disc.color_ramp.elements[-1]],[.019,.020,.12],[(27,14,6,1),(1.63,.64,.12,1),(0,0,0,1)]):
        key.position=v
        key.color=c
    tree.links.new(sun.outputs['Value'],disc.inputs[0])
    add=node(tree,'MixRGB',blend_type='ADD')
    add.inputs[0].default_value=1
    wisps=node(tree,'VectorMath',operation='MULTIPLY')
    wisps.inputs[1].default_value=(4,4,66)
    noise=node(tree,'TexNoise')
    noise.inputs['Scale'].default_value=2.3
    noise.inputs['Detail'].default_value=5
    noise.inputs['Distortion'].default_value=.48
    tree.links.new(tex.outputs['Generated'],wisps.inputs[0])
    tree.links.new(wisps.outputs[0], noise.inputs[0])
    cloud=node(tree,'ValToRGB')
    cloud.color_ramp.elements[0].position=.49
    cloud.color_ramp.elements[0].color=(1,1,1,1)
    cloud.color_ramp.elements[1].position=.69
    cloud.color_ramp.elements[1].color=(.4,.51,.72,1)
    tree.links.new(noise.outputs[0],cloud.inputs[0])
    coast=node(tree,'MixRGB',blend_type='MULTIPLY')
    coast.inputs[0].default_value=.94
    tree.links.new(sky.outputs[0],coast.inputs[1])
    tree.links.new(cloud.outputs[0],coast.inputs[2])
    tree.links.new(coast.outputs[0],add.inputs[1])
    tree.links.new(disc.outputs[0],add.inputs[2])
    tree.links.new(add.outputs[0],background.inputs[0])
    area('Evening',(3,20,4.5),(0,0,0),14,5,740,(1,.35,.12))
    area('Skylight',(-5,4,10),(-4,2,0),9,5,1230,(.7,.83,1))
    area('Wall wash',(-7.5,10.4,5.69),(-7.5,12,1.5),7,.75,160,(.88,.92,1))
    area('Pit red',(-3.8,11.5,.7),(-4,8,.2),1,1,90,(1,.013,.006))
    area('Fill',(10,-1,10),(4,2,0),4,7,790,(.6,.75,1))
    area('Gantry',(-13,2,8),(-10,6,2),8,2,450,(1,.53,.31))

def camera():
    data=bpy.data.cameras.new('Pit lens')
    data.sensor_fit='HORIZONTAL'
    data.lens=36/2.08
    data.shift_x=.12
    data.clip_end=500
    ob=bpy.data.objects.new('Bay 07', data)
    scene.collection.objects.link(ob)
    ob.location=(0,-15,4.9)
    ob.rotation_euler=(pi/2-atan(.145),0,0)
    scene.camera=ob

import service
import skyline
camera()
lighting()
turntable()
# Keep the reference hardware in the editable scene and reflection probe.
# In the game the projected rotor turns over the stationary titanium deck.
before=set(scene.objects)
rotor()
moving=set(scene.objects)-before
bay()
details()
if not args.probe:
    optics()
before=set(bpy.data.objects)
service.build()
for obj in set(bpy.data.objects)-before:
    if obj.parent is None:
        obj.location.x-=1.6
for obj in skyline.build():
    obj.location.z -= 1.8
if args.probe:
    # Capture the room from the ship's position. The live material preview
    # uses this environment for the canopy, trim and clearcoat.
    scene.camera.location=(0,0,1.9)
    scene.camera.rotation_euler=(pi/2,0,0)
    scene.camera.data.shift_x=0
    scene.camera.data.type='PANO'
    scene.camera.data.panorama_type='EQUIRECTANGULAR'
    scene.render.resolution_x,scene.render.resolution_y=1024,512
    scene.cycles.samples=16
    scene.render.filepath=str(args.out.resolve()/'factory-07-light.webp')
elif args.save:
    scene.render.filepath='//factory-07.webp'
    bpy.ops.wm.save_as_mainfile(filepath=str(args.out.resolve()/'factory-07.blend'), compress=True, relative_remap=False)
if not args.probe:
    for obj in moving:
        obj.hide_render=True
bpy.ops.render.render(write_still=True)
