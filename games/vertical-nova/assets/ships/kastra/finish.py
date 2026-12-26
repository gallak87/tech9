"""Original production maps for Kastra. No photos, fonts or external libraries.

The planar registration of the paint is deliberate. Successive removable skins
share a datum so a stripe never bridges a real gap. The two fin faces occupy
unused space either side of the taper. Structural materials use repeating
metre-scale stock with separate UVs for the heated length of the exhaust.
"""
from math import cos, sin, sqrt
from types import SimpleNamespace

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def stock(size, rgb, rough):
    x = (np.arange(size, dtype=np.float32)+.5)/size
    u,v = np.meshgrid(x,x)
    rng = np.random.default_rng(712)
    grain = rng.standard_normal(u.shape, dtype=np.float32)
    color = np.empty((size,size,3), np.float32)
    color[:] = rgb
    return SimpleNamespace(u=u,v=v,color=color,roughness=np.full_like(u,rough),
                           grain=grain,height=np.zeros_like(u),occlusion=np.ones_like(u))


# Original single-line workshop stencil, coordinates on a 4 x 6 unit grid.
GLYPHS = {
    'A':'002640/1131', 'C':'4536160501103041', 'E':'46060040/0333',
    'H':'0006/4046/0343', 'I':'2620', 'K':'0006/0246/1340',
    'L':'060040', 'N':'00064046', 'O':'100105163645413010',
    'P':'00063645443303', 'R':'00063645443303/2340', 'S':'461605041242413000',
    'T':'0646/2620', 'V':'062046', 'X':'0046/0640', '0':'100105163645413010',
    '1':'042620', '2':'0516364543320040', '7':'06464510', '9':'133344453616050413/343120',
    '-':'0343', ' ':'',
}



def porcelain(rgb, rough):
    m = stock(2048, rgb, rough)
    x,z = (m.u-.5)*3.6, (m.v-.33)*5.75
    fog = np.sin(29*x+np.sin(31*z))*np.cos(19*z+np.sin(21*x))
    # The pearlescent base is mixed as a batch. Fine grain belongs in
    # the lacquer rather than independent high-entropy pigments per texel.
    grain=np.tile(m.grain[:128,:128],(16,16))
    m.color *= (1+.013*fog)[:,:,None]
    m.roughness += .018*fog+.003*grain
    m.height += .003*grain+.018*fog
    black, grey = (.012,.017,.021),(.182,.219,.246)
    white, red = (.714,.734,.743),(.742,.034,.008)
    def region(points, pad=.01):
        a,b = zip(*points)
        return (slice(max(0,int((.33+(min(b)-pad)/5.75)*2048)),
                      int((.33+(max(b)+pad)/5.75)*2048)+1),
                slice(max(0,int((.50+(min(a)-pad)/3.6)*2048)),
                      int((.50+(max(a)+pad)/3.6)*2048)+1))
    def stamp(r, mask, shade, gloss, h):
        m.color[r][mask] = shade
        m.roughness[r][mask] = gloss
        m.height[r][mask] = h
    def poly(points, shade, h=.024, gloss=.228):
        r = region(points)
        xx,zz = x[r],z[r]
        inside = np.zeros_like(xx,dtype=bool)
        for (a,b),(c,d) in zip(points,points[1:]+points[:1]):
            if b != d:
                inside ^= ((zz>b)!=(zz>d)) & (xx < a+(zz-b)*(c-a)/(d-b))
        stamp(r,inside,shade,gloss,h)
    def line(points, width, shade, h=.014):
        for (a,b),(c,d) in zip(points,points[1:]):
            r=region([(a,b),(c,d)],width)
            u,v=x[r]-a,z[r]-b
            dx,dz=c-a,d-b
            t=np.clip((dx*u+dz*v)/max(1.e-9,dx*dx+dz*dz),0,1)
            mask=(u-t*dx)**2+(v-t*dz)**2 < (width*.5)**2
            stamp(r,mask,shade,.342,h)
    def text(word, origin, height, ink=black, axis=(1,0), stroke=.131, fin=False):
        a,b=axis
        for i,letter in enumerate(word):
            for part in GLYPHS[letter].split('/'):
                path = []
                for p,q in zip(part[0::2],part[1::2]):
                    u=(i*6.1+int(p))*height/6
                    v=int(q)*height/6
                    if not fin:
                        v=-v
                    path.append((origin[0]+a*u-b*v,origin[1]+b*u+a*v))
                line(path,stroke*height,ink)
    for s in [-1,1]:
        def mark(coords, shade=red):
            poly([(s*a,b) for a,b in coords],shade)
        # Tapered pinstripe splits at the forward service joint.
        mark([(.233,3.44),(.796,1.792),(.934,1.531),(.904,1.721)])
        mark([(.486,2.75),(.830,1.646),(.814,1.676)],white)
        mark([(.625,2.51),(.939,1.599),(.922,1.75)],grey)
        mark([(1.236,-1.02),(1.628,-1.315),(1.646,-1.388),
              (1.535,-1.49),(1.301,-1.292)])
        mark([(1.217,-1.043),(1.28,-1.30),(1.238,-1.286)],black)
        mark([(1.502,-1.301),(1.535,-1.326),(1.522,-1.372),(1.487,-1.345)],white)
        # Inboard shoulder panel, foil inspection covers and latch indexing.
        mark([(.585,.37),(.620,.379),(.632,.197),(.594,.194)],grey)
        for i in range(4):
            a=.601+i*.017
            mark([(a,.470),(a+.009,.471),(a+.014,.408),(a+.005,.407)],black)
        # Fin layout in its own corner of the paint sheet.
        mark([(1.174,3.219),(1.181,2.208),(1.221,2.194),(1.251,3.108)],grey)
        mark([(1.26,3.097),(1.241,2.781),(1.31,3.003)],red)
        mark([(1.503,2.374),(1.503,2.24),(1.523,2.232),(1.523,2.341)],black)
        line([(s*1.23,2.308),(s*1.639,2.278)],.008,grey,-.085)
        if s>0:
            text('09',(1.302,2.651),.103,black,(0,-1),.213,fin=True)
        else:
            text('09',(-1.302,2.452),.103,black,(0,1),.213,fin=True)
    # Racing number entirely within the right service panel, forward to the viewer.
    def racing(points,shade=black):
        poly([(.653+.862*u-.074*v,1.061+v) for u,v in points],shade,.015,.352)
    racing([(0,.045),(.042,0),(.153,0),(.193,.045),(.193,.295),
            (.149,.338),(.035,.338),(0,.298)])
    racing([(.049,.064),(.066,.051),(.13,.051),(.144,.065),
            (.144,.272),(.132,.286),(.063,.286),(.049,.272)],rgb)
    racing([(.221,.042),(.265,0),(.377,0),(.416,.042),(.416,.283),(.363,.338),
            (.237,.338),(.237,.285),(.337,.285),(.363,.257),(.363,.205),(.255,.207),(.221,.165)])
    racing([(.271,.066),(.285,.052),(.348,.052),(.363,.067),
            (.363,.153),(.285,.153),(.271,.139)],rgb)
    racing([(.003,-.031),(.371,-.031),(.354,-.044),(.002,-.044)],red)
    text('KASTRA',(.667,.94),.041,black,(1,0),.161)
    text('VERTICAL',(-.818,1.372),.066,black,(0,-1),.17)
    text('NOVA',(-.81,.775),.052,grey,(0,-1))
    text('NO STEP',(.923,-.908),.035,black)
    text('NO STEP',(-1.132,-.907),.035,black)
    m.occlusion *= 1+np.minimum(0,m.height+.018)*1.75
    # Local contact falloff at the front of the pylon.
    sx=np.abs(x)
    foot=np.exp(-((sx-.91+.101*(z+1.25))/.191)**4-((z+1.51)/.419)**4)
    m.occlusion *= 1-.53*foot
    m.color *= (1-.42*foot)[:,:,None]
    void = (sx>1.75) | (z < -1.84) | (z>3.73) | ((z>1.7)&(sx>.27+.41*(3.7-z))&((sx<.973)|(z<2.02)|(z>3.53)))
    m.color[void]=rgb
    m.roughness[void]=rough
    m.height[void]=0
    # A linear light ramp in the unused area outboard of the starboard tip.
    ramp = np.s_[1920:2048, 1490:2000]
    power = np.clip((m.u[ramp]-.742)/.216,0,1)
    m.color[ramp] = np.stack((.172*power**5, .011+.725*power**2.55,
                              .035+.965*power),axis=-1)
    return m


def weave(rgb,rough):
    m=stock(512,rgb,rough)
    a,b=48*(m.u+m.v),48*(m.v-m.u)
    # Two over, two under twill with a fine warp highlight.
    warp=(np.floor(a)-np.floor(b))%4 < 2
    thread=np.where(warp,a,b)
    shine=np.abs(np.sin(np.pi*thread))
    relief=(.35+.65*shine)*np.where(warp,.73,1.25)
    m.color *= (.75+.37*relief+.035*m.grain)[:,:,None]
    m.height += .066*relief+.007*m.grain
    m.roughness += .048*(1-relief)+.014*m.grain
    m.occlusion *= .93+.07*shine
    return m


def alloy(rgb, rough, hot):
    m=stock(512,rgb,rough)
    strokes=sum(np.roll(m.grain,i,axis=0) for i in range(17))/4.125
    m.height += strokes*(.016 if hot else .012)
    m.occlusion *= 1+np.minimum(0,m.height)*(.48 if hot else .32)
    m.color *= (1+.037*strokes)[:,:,None]
    m.roughness += strokes*.036+m.grain*.009
    if hot:
        # Only the aft petals reach the oxide bands. Cold hardware maps to v<.46.
        for k,shades in enumerate([[.47,.49,.51,.297,.206,.296],
                                    [.425,.39,.344,.25,.228,.305],
                                    [.369,.319,.208,.275,.353,.338]]):
            oxide = np.interp(m.v+.003*strokes,[0,.55,.677,.849,.933,1],shades)
            m.color[:,:,k] = oxide*(1+.044*strokes)
    return m


def nacelle_alloy(color, rough):
    # The narrow contact band is burnished. The heat-affected ends of
    # the shields have a wider satin reflection and a violet oxide fringe.
    m = alloy(color,rough,True)
    m.height *= .48
    m.roughness = rough + .49*(m.roughness-rough)
    m.roughness += .058*np.exp(-((m.v-.842)/.103)**2)
    m.roughness -= .048*np.exp(-((m.v-.525)/.038)**2)
    fringe = np.exp(-((m.v-.882-.002*m.grain)/.043)**2)
    m.color *= 1+fringe[:,:,None]*np.array([-.20,.04,.21],np.float32)
    return m


def textures(mat, m, directory):
    tree=mat.node_tree
    bsdf=tree.nodes.get('Principled BSDF')
    data=mat.name
    dy,dx=np.gradient(m.height)
    normal=np.dstack((-dx,-dy,np.ones_like(dx)))
    normal=.5+.5*normal/np.linalg.norm(normal,axis=2,keepdims=True)
    channels={'color':m.color,'roughness':m.roughness,'normal':normal,
              'occlusion':m.occlusion}
    for i,(key,pixels) in enumerate(channels.items()):
        name=data+'_'+key
        size=len(pixels)
        img=bpy.data.images.new(name,width=size,height=size,alpha=False)
        img.colorspace_settings.name='sRGB' if key=='color' else 'Non-Color'
        rgba=np.ones((size,size,4),np.float32)
        if key=='color':
            pixels=np.where(pixels<.0031308,pixels*12.92,1.055*pixels**(1/2.4)-.055)
        rgba[:,:,:3]=pixels if pixels.ndim==3 else pixels[:,:,None]
        img.pixels.foreach_set(rgba.ravel())
        img.filepath_raw=str(directory/(name+'.png'))
        img.file_format='PNG'
        img.save()
        img.filepath_raw='//textures/'+name+'.png'
        image=tree.nodes.new('ShaderNodeTexImage')
        image.location=(-760,430-i*315)
        image.image=img
        source=image.outputs['Color']
        if key=='normal':
            node=tree.nodes.new('ShaderNodeNormalMap')
            node.location=(-390,-230)
            tree.links.new(source,node.inputs['Color'])
            tree.links.new(node.outputs[0],bsdf.inputs['Normal'])
            if bsdf.inputs['Coat Weight'].default_value:
                tree.links.new(node.outputs[0],bsdf.inputs['Coat Normal'])
        elif key=='occlusion':
            group=bpy.data.node_groups.get('glTF Material Output')
            if not group:
                group=bpy.data.node_groups.new('glTF Material Output','ShaderNodeTree')
                group.interface.new_socket('Occlusion',in_out='INPUT',socket_type='NodeSocketFloat')
                group.nodes.new('NodeGroupInput')
                group.nodes.new('NodeGroupOutput')
            node=tree.nodes.new('ShaderNodeGroup')
            node.node_tree=group
            node.location=(-390,-505)
            tree.links.new(source,node.inputs['Occlusion'])
        else:
            tree.links.new(source,bsdf.inputs['Base Color' if key=='color' else 'Roughness'])


def map_uv(obj, key):
    data=obj.data
    uv=data.uv_layers.new(name='Finish')
    for face in data.polygons:
        nx,nz,ny=map(abs,face.normal)
        for i in face.loop_indices:
            x,minus_z,y=data.vertices[data.loops[i].vertex_index].co
            z=-minus_z
            if key=='pearl':
                if obj.name.startswith('Swept canted fin'):
                    if x*face.normal.x < 0:
                        x=-x
                    x,z=np.sign(x)*(1.03+.91*(y-.64)),z+4.67
                value=(.50+x/3.6,.33+z/5.75)
            elif key=='metal' and z < -2.255:
                value=((x if ny>nx else y)*1.7,(-z-2.183)/1.07)
            else:
                u,v=((x,y) if nz>max(nx,ny) else (y,z) if nx>ny else (x,z))
                if key=='metal':
                    v=.30+.025*v
                    value=(u*1.8,v)
                else:
                    value=(u*1.73,v*1.73)
            uv.data[i].uv=value


def bind_emission(material, sheet):
    tree = material.node_tree
    node = tree.nodes.new('ShaderNodeTexImage')
    node.location = (-630,-170)
    node.image = next(n.image for n in sheet.node_tree.nodes
                      if n.type=='TEX_IMAGE' and n.image.name.endswith('_color'))
    shader = tree.nodes.get('Principled BSDF')
    tree.links.new(node.outputs['Color'], shader.inputs['Emission Color'])


def light_guides(collection, materials):
    # Power at each turned step, from the outer lip to the deep return.
    # The annulus has two points per flat, its inner rings have one.
    profiles = {'Plasma annulus': (16, (.14,.64,1,.51,.23,.06)),
                'Reactor diffuser': (8, (.08,.28,.69,.26,.08)),
                'Emitter halo': (8, (.12,.78,.92,.39)),
                'Ion source': (8, (.33,1))}
    for obj in collection.objects:
        if obj.type != 'MESH' or obj.data.materials[0] != materials['cyan']:
            continue
        stride, levels = profiles[obj.name.rsplit(' ',1)[0]]
        assert len(obj.data.vertices) == len(levels)*stride
        uv = obj.data.uv_layers.new(name='Power')
        for i, loop in enumerate(obj.data.loops):
            power = levels[loop.vertex_index//stride]
            uv.data[i].uv = (.742+.216*power,.966)
    bind_emission(materials['cyan'], materials['pearl'])


def apply_finish(collection, materials, directory):
    directory.mkdir(exist_ok=True)
    contact_shadows(collection)
    recipes={'pearl':porcelain,'carbon':weave,
             'metal':nacelle_alloy,'darkmetal':lambda c,r:alloy(c,r,False)}
    for key,recipe in recipes.items():
        mat=materials[key]
        for obj in collection.objects:
            if obj.type=='MESH' and obj.data.materials[0]==mat:
                map_uv(obj,key)
        shader=mat.node_tree.nodes.get('Principled BSDF')
        textures(mat,recipe(tuple(shader.inputs['Base Color'].default_value[:3]),
                            shader.inputs['Roughness'].default_value),directory)
    light_guides(collection, materials)


def contact_shadows(collection, *, finish_limits=None):
    """Bake indirect contact separately from the reusable stock maps.

    Local hemisphere visibility is stored at corners, so vertical and top
    faces on a shared crease can receive different bounce. Exclude glazing.
    """
    objects=[ob for ob in collection.objects if ob.type=='MESH'
             and not ob.data.materials[0].name.endswith('_Glass')]
    coords,faces=[],[]
    for obj in objects:
        base=len(coords)
        coords.extend(v.co[:] for v in obj.data.vertices)
        faces.extend(tuple(base+i for i in f.vertices) for f in obj.data.polygons)
    tree=BVHTree.FromPolygons(coords,faces)
    rays=[]
    for k in range(24):
        r=sqrt((k+.5)/24)
        rays.append(Vector((r*cos(k*2.39996),r*sin(k*2.39996),sqrt(1-r*r))))
    for obj in objects:
        data=obj.data
        layer=data.color_attributes.new(name='Contact',type='BYTE_COLOR',domain='CORNER')
        cache={}
        for i,loop in enumerate(data.loops):
            v=data.vertices[loop.vertex_index]
            normal=data.corner_normals[i].vector
            key=(loop.vertex_index,tuple(round(q,1) for q in normal))
            if key not in cache:
                origin=v.co+.003*normal
                rotate=normal.to_track_quat('Z','Y')
                loss=0
                for ray in rays:
                    distance=tree.ray_cast(origin,rotate @ ray,.58)[3]
                    if distance is not None:
                        loss+=1-sqrt(distance/.58)
                # Sparse corner AO can exaggerate a hidden fastener into a
                # broad dent on an otherwise smooth skin. Limit that surface's
                # attenuation. Deep cavities still receive full contact.
                limit=.84 if obj.name.startswith(('Shoulder bridge','Tapered wing','Outer shoulder')) else .095
                if finish_limits:
                    limit=finish_limits.get(obj.data.materials[0].name, limit)
                cache[key]=max(limit,1-1.42*loss/len(rays))
            layer.data[i].color=(cache[key],)*3+(1,)
