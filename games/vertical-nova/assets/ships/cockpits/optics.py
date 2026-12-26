"""Trace a single soft reflection of the actual cabin in its canopy."""
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from parts import pieces,paint


def bake(bubble, trim=None):
    # The eye at rest is the origin. Exclude moving controls and animated
    # instruments so their reflections never disagree with the race.
    bpy.context.view_layer.update()
    dg=bpy.context.evaluated_depsgraph_get()
    points,faces,finishes=[],[],[]
    # Approximate incident radiance for the dim reflection. The actual sky,
    # sunlight and circuit are supplied by the runtime.
    hues={'Lacquer':(.93,.036,.016),'Alloy':(.41,.44,.49),
          'Steel':(.124,.137,.165),'PilotLight':(1.,.38,.055),
          'Kestrel_MachinedLip':(.39,.42,.47),'Kestrel_CeramicService':(.21,.23,.26)}
    if trim is not None:
        hues['Lacquer']=trim
        hues['PilotLight']=tuple(paint['PilotLight'].diffuse_color[:3])
    for part in pieces:
        key=part.active_material.name
        if part.parent or key in {'Glass','LED','Display'}:
            continue
        # Only include geometry inside the pilot cell.
        if '_' in key and key not in hues:
            continue
        obj=part.evaluated_get(dg)
        g=obj.data
        offset=len(points)
        points.extend(obj.matrix_world@v.co for v in g.vertices)
        faces.extend(tuple(i+offset for i in f.vertices) for f in g.polygons)
        finishes.extend([key]*len(g.polygons))
    tree=BVHTree.FromPolygons(points,faces)
    rows,cols=len(bubble.rows),len(bubble.rows[0])
    # Crop the stored area to the glass visible through the driving lens.
    width,height=1024,512
    uv=bubble.glass.uv_layers.active
    for loop in bubble.glass.loops:
        j,i=divmod(loop.vertex_index,cols)
        uv.data[loop.index].uv=((i/(cols-1)-.19)/.62,(j/(rows-1)-.21)/.47)
    data=np.zeros((height,width,4),dtype=np.float32)
    data[:,:,3]=1
    normals=[v.normal.copy() for v in bubble.glass.vertices]
    light=Vector((.58,-.27,.77)).normalized()
    eye=Vector((0,0,0))
    for y in range(height):
        v=(.21+.47*(y+.5)/height)*(rows-1)
        j=int(v)
        row=[a.lerp(b,v-j) for a,b in zip(bubble.rows[j],bubble.rows[j+1])]
        n=[normals[j*cols+i].lerp(normals[(j+1)*cols+i],v-j) for i in range(cols)]
        for x in range(width):
            u=(.19+.62*(x+.5)/width)*(cols-1)
            i=int(u)
            p=row[i].lerp(row[i+1],u-i)
            normal=n[i].lerp(n[i+1],u-i).normalized()
            ray=(p-eye).normalized().reflect(normal)
            hit,face,index,_=tree.ray_cast(p,ray,1.38)
            if hit is None:
                continue
            key=finishes[index]
            shade=.32+.68*abs(face.dot(light))
            if key=='PilotLight':
                shade=1
            rgb=hues.get(key,(.018,.023,.03))
            data[y,x,:3]=tuple(c*shade for c in rgb)
    # Defocus near instruments relative to the distant track.
    for _ in range(3):
        data=(np.roll(data,1,0)+np.roll(data,-1,0)+np.roll(data,1,1)+np.roll(data,-1,1)+data*2)/6
    data[:,:,:3]=np.sqrt(data[:,:,:3])
    image=bpy.data.images.new('Sill reflection',width,height,alpha=False)
    image.pixels.foreach_set(data.ravel())
    image.pack()
    mat=paint['Glass']
    tex=mat.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image=image
    tex.extension='CLIP'
    tex.location=(-620,-430)
    bs=mat.node_tree.nodes.get('Principled BSDF')
    mat.node_tree.links.new(tex.outputs[0],bs.inputs['Emission Color'])
    bs.inputs['Emission Strength'].default_value=1
