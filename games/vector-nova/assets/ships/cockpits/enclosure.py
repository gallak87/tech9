"""Generate the pilot-side glazing directly from the shipbuilder's canopy mesh."""
from parts import *
import runpy
import bmesh


class Hood:
    """Use the exterior's vertices from tip to tail. Change axes at the eye."""
    def __init__(self,ship,eye,panels=None):
        self.eye=eye
        self.tool=runpy.run_path(str(ROOT/'assets/ships'/ship/'airframe.py'))
        # The hull generators all pass an ordered grid into their mesh factory.
        def read(name,vertices,faces,finish,*args,**kw):
            if panels and name in panels:
                plate=mesh(name,panels[name],[self.relative(v) for v in vertices],faces,
                           smooth=kw.get('smooth',args[1] if len(args)>1 else True))
                # The hull builder mirrors faces before it orients their normals.
                bm=bmesh.new()
                bm.from_mesh(plate.data)
                bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
                bm.to_mesh(plate.data)
                bm.free()
            if finish!='glass':
                return
            width=faces[0][-1]
            self.rows=[[self.relative(p) for p in vertices[j:j+width]]
                       for j in range(0,len(vertices),width)]
        self.tool['build_airframe'](read)
        rows=self.rows
        assert len(rows)>10 and all(len(row)==len(rows[0]) for row in rows)
        self.sections=[row[0].y for row in rows]
        glass=loft('Bonded bubble','Glass',rows,closed=False,reverse=True)
        self.glass=glass.data

    def relative(self,p):
        x,h,z=p
        return V((x,z-self.eye[1],h-self.eye[0]))

    def point(self,u,d):
        """u goes from the left sill (-1) over the roof to the right sill (+1)."""
        zs=self.sections
        d=max(zs[-1],min(zs[0],d))
        j=next(k for k in range(len(zs)-1) if zs[k+1]<=d)
        t=(d-zs[j])/(zs[j+1]-zs[j])
        x=(u+1)*.5*(len(self.rows[0])-1)
        i=min(int(x),len(self.rows[0])-2)
        def sample(row):
            return row[i].lerp(row[i+1],x-i)
        return sample(self.rows[j]).lerp(sample(self.rows[j+1]),t)

    def seal(self,rail='Alloy',skirt=1):
        """Bond the uninterrupted glass to the perimeter of the hull."""
        # Map width and length of the bubble for a smooth solar coating.
        uv=self.glass.uv_layers.new(name='UVMap')
        for loop in self.glass.loops:
            j,i=divmod(loop.vertex_index,len(self.rows[0]))
            uv.data[loop.index].uv=(i/(len(self.rows[0])-1),j/(len(self.rows)-1))
        # The rubber bed continues around the entire side glass. The formed
        # skirt carries the exposed edge into the monocoque below the console.
        for s in (-1,1):
            edge=[row[0 if s<0 else -1] for row in self.rows]
            tube('Bonding flange','Seal',edge,.009,1,8)
            tube('Sill bead',rail,[p+V((-s*.009,0,-.004)) for p in edge],.005,1,8)
            rings=[[(p.x+s*dx*k,p.y,p.z+dh*k*skirt) for dx,dh in
                    [(-.018,-.154),(-.017,-.012),(-.009,0),(.009,.002),(.038,-.012),(.047,-.166)]]
                   for p in edge for k in [max(.16,min(1,(1.07-p.y)*3.25))]]
            loft('Glazing seat','Carbon',rings,reverse=s>0)
        for row in (self.rows[0],self.rows[-1]):
            tube('End seal','Seal',row,.012,1,8)


def scuttle(front,depth=.013):
    edge=[V((.375*t,.792-.296*t*t,-.234+.055*t*t)) for t in np.linspace(-1,1,35)]

    rings=[]
    curve=[(-x,y,z) for x,y,z in front[:0:-1]]+front
    profile=np.array(curve)
    for j,p in enumerate(edge):
        x=p.x*front[-1][0]/edge[-1].x
        q=V((x,*[np.interp(x,profile[:,0],profile[:,k]) for k in (1,2)]))
        v=p-q
        v.y=max(v.y,.016)
        rings.append([q+v*t+V((0,dy,h)) for t,dy,h in [
            (0,0,-depth),(0,-.002,-.008),(.009,-.004,-.005),(.064,0,.001),
            (.236,0,.004),(.667,0,.003),(.926,0,.002),(1,.003,-.003),
            (1,.011,-depth),(.72,0,-depth)]])
    loft('Continuous coaming','Carbon',rings,reverse=True)
    tube('Cowl piping','Seal',[row[2] for row in rings],.0038,1,8)
    return rings
