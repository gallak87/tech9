"""Fleet paint master and material registration in metres.

The top panels use a common projected datum per hull. Fins occupy unused
corners of the sheet. Keep oxide bands relative to each engine's exit plane.
"""
import numpy as np
from kestrel.finish import GLYPHS, stock, textures, weave, alloy, contact_shadows, bind_emission


# Finish sheet dimensions and paint centres, in flight-frame metres.
WIDTH, LENGTH = 4.4, 7.2
MARKS = {
    'shrike': ('08', 1.365, .21, .230),
    'bastion': ('09', 1.28, -.59, .314),
    'needle': ('10', .765, -1.005, .255),
}
LETTERS = dict(GLYPHS, **{
    'B':'00063645433303033342413000', 'D':'00062645412000',
    '8':'13040516364544331302011030414233', '9':'133344453616050413/343120',
})


def panel_stock(size, rgb, rough):
    m = stock(size, rgb, rough)
    x,z = (m.u-.5)*WIDTH, (m.v-.5)*LENGTH
    pigment = np.sin(25*x + .7*np.sin(21*z))*np.cos(18*z+2*x)
    peel = np.tile(m.grain[:128,:128], (size//128,size//128))
    m.color *= (1+.013*pigment)[:,:,None]
    # Long low-amplitude variations in enamel gloss show up in streak
    # reflections. Keep pigment and microtexture subordinate to the coating.
    flow = np.sin(7.2*x-3.4*z+.58*np.sin(9.51*z-.4*x))
    m.roughness += .017*pigment+.006*peel+.022*flow
    m.height += .005*peel+.023*pigment+.054*flow
    return m


def paint(id, material, accent):
    """Print the racing plates, fleet wordmarks and fine maintenance stencils."""
    m = material
    ink, silver = (.004,.008,.013), (.112,.144,.167)
    number, cx, cz, height = MARKS[id]
    n = len(m.u)

    def stroke(start, end, width, color):
        (a,b),(c,d) = start,end
        left,top = int(n*(.5+min(a,c)/WIDTH)),int(n*(.5+min(b,d)/LENGTH))
        right,bottom = int(n*(.5+max(a,c)/WIDTH)),int(n*(.5+max(b,d)/LENGTH))
        pad = int(n*width/WIDTH)+2
        box = (slice(max(0,top-pad),bottom+pad),slice(max(0,left-pad),right+pad))
        x,z = (m.u[box]-.5)*WIDTH-a,(m.v[box]-.5)*LENGTH-b
        dx,dz = c-a,d-b
        u = np.clip((dx*x+dz*z)/max(dx*dx+dz*dz,1.e-9),0,1)
        dist = np.hypot(x-u*dx,z-u*dz)
        coverage = np.clip(.5+(width*.5-dist)*n/LENGTH,0,1)
        for data, target in ((m.color,color),(m.roughness,.62 if color==ink else .354),(m.height,.027)):
            factor = coverage[:,:,None] if data.ndim==3 else coverage
            data[box] += (target-data[box])*factor

    def stencil(word, x, z, h, color=ink, weight=.158, aspect=1, axis=(1,0), fin=False):
        # Slant the larger competition numbers, keep technical labels upright.
        a,b = axis
        for i,ch in enumerate(word):
            for line in LETTERS[ch].split('/'):
                points=[]
                for j,k in zip(line[0::2],line[1::2]):
                    u = ((i-(len(word)-1)*.5)*6.26+int(j)-2)*h*aspect/6
                    v = (int(k)-3)*h/6
                    if word==number:
                        u+=.105*v
                    if not fin:
                        v=-v
                    points.append((x+a*u-b*v,z+b*u+a*v))
                for p,q in zip(points,points[1:]):
                    stroke(p,q,weight*h,color)

    stencil(number,cx,cz+.041,height,ink,.18,.793)
    stencil(id.upper(),cx,cz-.59*height,.037,ink,.166,1.05)
    stroke((cx-.62*height,cz-.435*height),(cx+.46*height,cz-.435*height),.009,accent)
    # Register both lines to the divider so it clears the type on every hull.
    stencil('VERTICAL',-cx,cz-.181*height,height*.237,ink,.174,.785)
    stroke((-cx-.47*height,cz),(-cx+.47*height,cz),.009,accent)
    stencil('NOVA',-cx,cz+.15*height,height*.18,silver,.172,1.123)
    for s in (-1,1):
        if id != 'bastion':
            # Fin sides use (height, longitudinal station) in their own UV patch.
            y, z = (1.201,-2.35) if id=='shrike' else (1.164,-2.399)
            stencil(number,s*(y+.49),z+4.85,.106,ink,.202,1.02,(0,-s),True)
            stroke((s*(y+.382),z+4.728),(s*(y+.382),z+4.963),.015,accent)
        if id=='needle':
            # Widen as the nose flares, with a fine silver companion line.
            for j in range(48):
                a,b = j/48,(j+1)/48
                stroke((s*(.068+.125*a),3.007-.962*a),
                       (s*(.068+.125*b),3.007-.962*b),.008+.042*a,accent)
            stroke((s*.105,2.844),(s*.238,2.051),.009,silver)
            for i in range(3):
                stroke((s*.530,.60-.078*i),(s*.605,.574-.078*i),.024,accent)
            stencil('NO STEP',s*.753,-1.487,.034,silver)
        if id=='bastion':
            stencil('NOVA',s*1.28,2.629,.062,ink,.187)
            stroke((s*1.16,2.707),(s*1.40,2.707),.011,accent)
            for i in range(3):
                stroke((s*1.461,2.44+i*.07),(s*1.552,2.432+i*.07),.024,accent)
        if id=='shrike':
            stencil('NO STEP',s*1.15,-1.045,.034,ink)
            stroke((s*1.037,-1.080),(s*1.269,-1.080),.009,accent)
            for i in range(3):
                stroke((s*.57,.59+.073*i),(s*.642,.567+.073*i),.021,accent)
    # Reserve a strip below the aftmost ceramic for the light guides. Sharing
    # the sRGB image keeps the original image count and gives the emitter
    # a hot centre, pale shoulders and deep blue axial returns.
    area = np.s_[12:168, 230:960]
    across = (m.v[area]-.044)*39
    along = (m.u[area]-.29)*6.8
    beam = np.exp(-1.1*across**2) * (1-.72*np.minimum(1,along**8))
    m.color[area] = np.dstack((.147*beam**3, .046+.65*beam**2, .28+.72*beam))
    return m


def guide_profile(collection, material, sheet):
    # Follow the local blade axes regardless of manifold shape. Project
    # between the end vertices of each formed row, across its rolled edge.
    for obj in collection.objects:
        if obj.type!='MESH' or obj.data.materials[0]!=material:
            continue
        data = obj.data
        uv = data.uv_layers.new(name='Guide')
        arc = obj.name.startswith('Arc guide')
        inner = obj.name.startswith('Inner ion return')
        for i,loop in enumerate(data.loops):
            pos = (.29,.044)
            if inner:
                # The inner ring is hidden behind the large axial guide vanes.
                # Carry the cobalt return back into the shadow of the cone.
                v = (.033,.017,.025,.034)[loop.vertex_index//8]
                pos = (.29,.044+v)
            if arc:
                row,index = divmod(loop.vertex_index,6)
                u = (-1,-1,-.97,.97,1,1)[index]
                v = (-1.18,.75,1,1,.75,-1.18)[index] - row*.19
                pos = (.29+.139*u, .044+.020*v)
            uv.data[i].uv = pos
    bind_emission(material, sheet)


def turbine_alloy(id, color, rough):
    """Brush marks follow the tool path. Oxidation peaks near the petal ends."""
    m = alloy(color,rough,True)
    if id=='needle':
        # Keep the tool marks fine enough for the larger diameter.
        m.height *= .51
        m.roughness = rough + .53*(m.roughness-rough)
    # A high-output central drive has a wider blue-violet region. The lower
    # continuous heat load of the paired drives leaves more bare alloy.
    tint, heat = {
        'needle': ((.74,.74,1.03), .81),
        'shrike': ((.74,.95,1.10), .873),
        'bastion': ((1.12,.95,.72), .873),
    }[id]
    band = np.exp(-((m.v-heat-.004*m.grain)/.082)**2)
    m.color *= 1+band[:,:,None]*(np.array(tint,dtype=np.float32)-1)
    m.roughness += .042*band
    # Turned edge on the cold shroud. Fine parallel strokes are confined
    # to the bend of the press tool where the material changes direction.
    lip = np.exp(-((m.v-.635)/.046)**2)
    m.roughness -= .052*lip
    m.height += .012*lip*np.sin(m.u*730)
    return m


def register(obj, family, exit_z):
    data = obj.data
    uv = data.uv_layers.new(name='Finish')
    fin = obj.name.startswith('Canted stabiliser')
    for face in data.polygons:
        nx,nz,ny = map(abs,face.normal)
        for i in face.loop_indices:
            x,negative_z,y = data.vertices[data.loops[i].vertex_index].co
            z = -negative_z
            if family=='pearl':
                if fin:
                    x = (y+.49)*(1 if face.normal.x>0 else -1)
                    z += 4.85
                elif face.normal.z < -.01:
                    # Lower returns are unprinted.
                    x,z = .97+x*.1,-3.32+z*.04
                value = (.5+x/WIDTH,.5+z/LENGTH)
            elif family=='metal':
                u = (x if ny>nx else y)*1.86
                value = (u,.986-(z-exit_z)/1.012 if z<exit_z+.881 else .21+.024*z)
            else:
                u,v = ((x,y) if nz>max(nx,ny) else (y,z) if nx>ny else (x,z))
                value = (u*1.66,v*1.66)
            uv.data[i].uv = value


def apply_finish(collection, materials, directory, id, exit_z):
    directory.mkdir(exist_ok=True)
    contact_shadows(collection,finish_limits={
        materials[k].name:v for k,v in [('pearl',.78),('pearl2',.695),('accent',.76),
                                         ('metal',.39),('cyan',.94),('dimcyan',.91)]})
    accent=materials['accent'].diffuse_color[:3]
    recipes={
        'pearl': lambda c,r: paint(id,panel_stock(2048,c,r),accent),
        'pearl2': lambda c,r: panel_stock(512,c,r),
        'carbon': weave,
        'metal': lambda c,r: turbine_alloy(id,c,r),
        'darkmetal': lambda c,r: alloy(c,r,False),
    }
    for key,recipe in recipes.items():
        mat=materials[key]
        for obj in collection.objects:
            if obj.type=='MESH' and obj.data.materials[0]==mat:
                register(obj,key,exit_z)
        shader=mat.node_tree.nodes.get('Principled BSDF')
        textures(mat,recipe(tuple(shader.inputs['Base Color'].default_value[:3]),
                            shader.inputs['Roughness'].default_value),directory)
    guide_profile(collection,materials['cyan'],materials['pearl'])
