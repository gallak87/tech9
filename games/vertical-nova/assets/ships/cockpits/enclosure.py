"""Generate the pilot-side glazing directly from the shipbuilder's canopy mesh."""
from parts import *
import runpy
import bpy


class Hood:
    """Use the exterior's vertices from tip to tail. Change axes at the eye."""
    def __init__(self,ship,eye):
        self.eye=eye
        self.tool=runpy.run_path(str(ROOT/'assets/ships'/ship/'airframe.py'))
        # The hull generators all pass an ordered grid into their mesh factory.
        def read(name,vertices,faces,finish,*args,**kw):
            if finish!='glass':
                return
            width=faces[0][-1]
            self.rows=[[self.relative(p) for p in vertices[j:j+width]]
                       for j in range(0,len(vertices),width)]
        self.tool['build_airframe'](read)
        rows=self.rows
        assert len(rows)>10 and all(len(row)==len(rows[0]) for row in rows)
        glass=loft('Bonded bubble','Glass',rows,closed=False,reverse=True)
        self.glass=glass.data

    def relative(self,p):
        x,h,z=p
        return V((x,z-self.eye[1],h-self.eye[0]))

    def install(self,ship,names):
        """Place the exterior master around the neutral eye. Preserve its UVs,
        winding, modifiers and baked contact colours. No duplicate glass."""
        self.glass.uv_layers.new(name='UVMap')
        with bpy.data.libraries.load(str(ROOT/'assets/ships'/ship/(ship+'.blend'))) as (src,dst):
            missing=names.difference(src.objects)
            if missing:
                raise ValueError(f'{ship} hull components missing: {missing}')
            dst.objects=[name for name in src.objects if name.split('.')[0] in names]
        collection=bpy.data.collections.new('Airframe | '+ship.title())
        bpy.context.scene.collection.children.link(collection)
        placement=Matrix.Diagonal((-1,-1,1,1))
        placement.translation=(0,-self.eye[1],-self.eye[0])
        for obj in dst.objects:
            if max(-p[1] for p in obj.bound_box)<-.54:
                continue
            collection.objects.link(obj)
            obj.matrix_world=placement @ obj.matrix_world
            pieces.append(obj)

    def lining(self,trim):
        """Continuous rubber seat under the glass and a turned inner flange.
        Follow the ship's own belt line as it converges toward the toe."""
        for side in [-1,1]:
            edge=[row[0 if side<0 else -1] for row in self.rows]
            tube('Glass bedding','Seal',edge,.006,1,8)
            def roll(name,finish,profile):
                loft(name,finish,[[p+V((side*x*k,0,z)) for x,z in profile]
                     for p in edge for k in [min(1,abs(p.x)*4)]],reverse=side<0)
            roll('Inner sill','Carbon',[(.015,-.009),(-.006,-.001),(-.026,-.005),
                 (-.034,-.017),(-.036,-.109),(-.043,-.284),(.022,-.282)])
            roll('Edge return',trim,[(-.009,-.002),(-.017,0),(-.025,-.002),
                 (-.032,-.008),(-.031,-.015),(-.012,-.01)])
            roll('Rolled fillet','Alloy',[(-.029,-.005),(-.031,-.005),
                 (-.034,-.009),(-.033,-.013),(-.028,-.012)])
        for row in (self.rows[0],self.rows[-1]):
            tube('End seal','Seal',row,.009,1,8)
