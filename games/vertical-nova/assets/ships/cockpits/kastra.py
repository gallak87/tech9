"""Kastra 09. Build the driver's station in the original airframe's coordinates."""
import runpy
import bpy
import bmesh
import enclosure as e
import workshop as w
import optics

colors=('ae1018','4b161a','ff8b32')
EYE=(.844,.052)   # height and longitudinal station, metres
PIVOT=(0,.442,.541)


def airframe():
    """Append the painted panels, lips, attachments and seat from the master.

    Preserve object-space modifiers and UVs exactly. Exterior Blender axes
    look down -Y. Rotate that assembly to face +Y relative to the eye.
    """
    body={'Graphite central torsion spine','Nose sill','Windscreen toe fairing',
          'Windshield bottom seal','Ceramic coaming','Bonding flange','Brushed sill',
          'Bucket seat','Seat bolster','Shoulder belt','Head restraint',
          'Shoulder inspection cover','Quarter turn tab','Captive seating','Latch head'}
    wing={'Nose cap','Foreplane','Race number panel','Inboard shoulder',
          'Outer shoulder','Prow shoe','Ceramic swept monocoque','Ceramic bellmouth'}
    body.update(name+' '+side for name in wing for side in ('L','R'))
    with bpy.data.libraries.load(str(w.ROOT/'assets/ships/kastra/kastra.blend')) as (src,dst):
        missing=body.difference(src.objects)
        if missing:
            raise ValueError('Kastra hull components missing: '+str(missing))
        dst.objects=[name for name in src.objects if name.split('.')[0] in body]
    collection=bpy.data.collections.new('09 | Exterior and seat')
    bpy.context.scene.collection.children.link(collection)
    placement=w.Matrix.Diagonal((-1,-1,1,1))
    placement.translation=(0,-EYE[1],-EYE[0])
    for obj in dst.objects:
        if obj.name.split('.')[0] in {'Captive seating','Latch head','Quarter turn tab'} and -obj.bound_box[0][1]<.4:
            continue
        collection.objects.link(obj)
        if obj.name=='Graphite central torsion spine':
            # Expose the footwell. The exterior has a closed low-detail
            # undertray where the racing seat and pedals are installed.
            # Clip only after evaluating the bevels. Every surviving face
            # must still exist in the uncut, exported hull.
            dg=bpy.context.evaluated_depsgraph_get()
            obj.data=bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
            obj.modifiers.clear()
            bm=bmesh.new()
            bm.from_mesh(obj.data)
            bmesh.ops.delete(bm,geom=[v for v in bm.verts if -v.co.y<1.15],context='VERTS')
            bm.to_mesh(obj.data)
            bm.free()
        obj.matrix_world=placement @ obj.matrix_world
        w.pieces.append(obj)


def build():
    airframe()
    steel=w.paint['Steel'].node_tree.nodes.get('Principled BSDF').inputs
    steel['Roughness'].default_value=.46
    steel['Coat Weight'].default_value=.038
    bubble=e.Hood('kastra',EYE)
    # The carbon and ceramic perimeter is already in the hull. Glaze just
    # the bubble here to avoid putting a second lip across the toe.
    bubble.glass.uv_layers.new(name='UVMap')

    with w.local((0,-EYE[1],-EYE[0])):
        cell(bubble.tool)
        cluster()
        plaque()
        for s in (-1,1):
            console(s)
    # The steering pivot is a separate animated node, relative to the eye.
    with w.steering((0,PIVOT[1]-EYE[1],PIVOT[2]-EYE[0])):
        yoke()
    optics.bake(bubble)


def cell(hull):
    # Footwell and harness inside the graphite spine.
    w.shell('Footwell','Graphite',[(0,z,h,b,d) for z,h,b,d in [
        (-.47,.438,.257,.196),(-.187,.357,.316,.211),(.361,.355,.342,.243),
        (.86,.342,.314,.212),(1.193,.318,.244,.175)]],
        [(-1,.91),(-.99,-.63),(-.71,-1),(.71,-1),(.99,-.63),(1,.91),
         (.946,.895),(.897,-.56),(.668,-.87),(-.668,-.87),(-.897,-.56),(-.946,.895)])
    w.block('Seat cushion','Rubber',(0,-.041,.406),(.319,.41,.061),.023,.025)
    w.block('Seatback','Rubber',(0,-.313,.585),(.278,.081,.255),.02,.032)
    w.block('Seat base','Graphite',(0,-.103,.226),(.333,.516,.066),.013,.02)
    w.block('Bucket pedestal','Carbon',(0,-.077,.324),(.322,.503,.155),.023,.039)
    w.block('Harness lock','Steel',(0,.066,.452),(.094,.06,.041),.009,.009)
    for s in [-1,1]:
        w.tube('Seat bolster mount','Graphite',[(s*.153,-.331,.69),(s*.182,-.317,.529),
              (s*.175,-.166,.459),(s*.161,.059,.414)],.026,3,10)
        w.block('Seat runner','Steel',(s*.126,-.08,.254),(.032,.597,.047),.006,.009)
        w.tube('Lap belt','Lacquer',[(s*.168,-.065,.454),(s*.121,.029,.478),(s*.026,.061,.452)],.023,4,8,.231)
        w.block('Heel pad','Rubber',(s*.103,.65,.186),(.153,.232,.041),.008)
    w.block('Anti-intrusion panel','Carbon',(0,1.018,.315),(.459,.067,.29),.024,.032)
    w.block('Pedal carrier','Steel',(0,.95,.268),(.382,.075,.034),.005)
    w.block('Steering support','Graphite',(0,.736,.432),(.144,.153,.157),.014,.029)
    with w.local(PIVOT,(-.391,0,0)):
        w.lathe('Column','Graphite',(0,0,0),[(.017,.032),(.04,.04),(.06,.039),(.067,.034),(.33,.037)])
        for i in range(4):
            w.cap('Column ring','Steel',0,.09+i*.027,0,.039,.008)
    # The deck under the nose glass narrows with the actual glazing groove.
    sections=hull['GLAZING']
    for s in [-1,1]:
        with w.local((s*.111,.884,.298),(-.38,0,0)):
            w.block('Pedal','Steel',(0,0,0),(.097,.021,.136),.007,.013)
            for h in range(-2,3):
                w.block('Pedal tread','Rubber',(0,-.011,h*.022),(.083,.008,.01),.001)
        rings=[]
        for z in w.np.linspace(-.73,1.953,48):
            b,sill,top=hull['profile'](sections,z)
            height=sill-.012
            rings.append([(s*b*u,z,height+dh) for u,dh in [
                (.994,-.184),(.998,.003),(.959,.012),(.88,.01),(.837,-.007),
                (.809,-.041),(.78,-.15)]])
        w.loft('Sill liner','Carbon',rings,reverse=s<0)
    w.shell('Anti-reflection deck','Graphite',[(0,z,h,b,d) for z,h,b,d in [
        (.616,.526,.299,.072),(.806,.532,.3,.062),(1.092,.502,.271,.045),
        (1.44,.481,.228,.033),(1.707,.455,.159,.025),(1.966,.416,.028,.023)]],
        [(-1,-1),(-.994,.481),(-.905,.62),(-.45,.867),(0,1),(.45,.867),(.905,.62),(.994,.481),(1,-1)])
    for s in [-1,1]:
        # Taper the two halves of the folded brow into the toe fairing.
        deck=[(.189,.685,.596,.067,.04),(.177,.774,.609,.092,.059),
              (.143,.979,.592,.109,.042),(.107,1.271,.534,.098,.032),
              (.072,1.533,.491,.067,.026),(.012,1.86,.443,.009,.012)]
        w.shell('Glare shield','Carbon',deck,[(-1,-1),(-1,.25),(-.67,.83),(-.48,.96),
                (.73,.45),(.91,.18),(1,-.86)],s)
        w.shell('Deck return','Seal',deck,[(.45,.52),(.48,.57),(.649,.519),(.65,.364)],s)
    w.block('Air outlet','Seal',(0,.887,.613),(.166,.113,.021),.007,.019)
    for i in range(-7,8):
        w.block('Demister fin','Steel',(i*.01,.887,.623),(.003,.085,.004),.0008)


def plaque():
    # Match the exterior's original stencil alphabet on the port rail.
    font=runpy.run_path(str(w.ROOT/'assets/ships/kastra/finish.py'))['GLYPHS']
    with w.local((-.251,.493,.63),(-.45,-.06,1.279)):
        w.block('Identity plate','Steel',(0,.003,0),(.106,.011,.021),.002,.004)
        w.block('Satin face','Alloy',(0,-.003,0),(.102,.003,.019),.001,.003)
        for s in [-1,1]:
            w.screw(s*.045,-.005,0,.0026)
        label='KASTRA 09'
        for i,c in enumerate(label):
            for line in font[c].split('/'):
                points=[w.V(((6.1*(i-(len(label)-1)*.5)+int(x)-2)*.00124,-.0047,(int(h)-3)*.00138))
                        for x,h in zip(line[::2],line[1::2])]
                for p,q in zip(points,points[1:]):
                    a=(q-p).normalized()*.00073
                    b=w.V((a.z,0,-a.x))
                    w.mesh('Stencil','Seal',[p-a-b,p-a+b,q+a+b,q+a-b],[(0,1,2,3)])


def cluster():
    # Layered octagonal enclosure occupying the exterior instrument hood.
    with w.local((0,.664,.594),(-.37,0,0)):
        profile=[(-.186,-.048),(-.17,.047),(-.13,.09),(.13,.09),
                 (.17,.047),(.186,-.048),(.16,-.098),(-.16,-.098)]
        for name,mat,ratio,y,d,r in [
                ('Folded binnacle','Carbon',1.062,-.012,.221,.009),
                ('Reveal','Steel',1.018,-.024,.032,.005),
                ('Glare lip','Graphite',1,-.035,.025,.005),
                ('Recess','Seal',.934,-.044,.018,.003)]:
            w.panel(name,mat,[(x*ratio,h*ratio) for x,h in profile],y,d,r)
        w.block('Gasket','Rubber',(0,-.044,-.004),(.299,.012,.113),.005,.009)
        w.block('LCD rim','Steel',(0,-.05,-.004),(.286,.003,.099),.001,.005)
        with w.local((0,-.052,-.004)):
            w.display(.278,.094)
        w.block('Light trench','Steel',(0,-.044,.065),(.215,.011,.017),.003,.005)
        w.revs(.009,.0127,-.051,.065)
        for s in [-1,1]:
            for h in [-.038,.029]:
                w.screw(s*.157,-.044,h,.004)
            w.block('Status repeater','PilotLight',(s*.087,-.045,-.069),(.048,.004,.002),0)


def console(s):
    # An uninterrupted folded top rail. The outer land tucks underneath
    # the ceramic at the canopy seal. Its lower fold carries the switch bank.
    rail=[(.218,-.478,.617,.015,.017),(.287,-.37,.586,.035,.038),(.315,-.284,.527,.049,.069),(.318,.09,.539,.055,.069),
          (.336,.292,.547,.041,.066),(.325,.417,.569,.051,.066),
          (.295,.551,.578,.06,.066),(.268,.628,.581,.064,.062),
          (.233,.795,.569,.069,.044),(.182,1.039,.536,.073,.039),
          (.126,1.26,.502,.056,.025)]
    w.shell('Folded sill','Carbon',rail,[(-.94,-2.17),(-1,-.15),(-.982,.46),
            (-.83,.9),(-.64,.986),(.74,.91),(1,.541),(1,-2.31)],s)
    w.shell('Titanium edge','Alloy',rail,[(-1.009,.552),(-1.006,.584),(-.836,.95),
            (-.673,1.01),(-.41,1.005),(-.39,.82),(-.838,.566)],s)
    w.shell('Lacquer cap','Lacquer',rail,[(-.462,.952),(-.456,1.015),(.441,1.046),
            (.716,.992),(.909,.74),(.858,.635)],s)
    w.shell('Seal','Seal',rail,[(-1.018,.321),(-1.018,.413),(-.983,.463),(-.956,.325)],s)
    with w.local((s*.27,.515,.553),(-.491,0,-s*1.039)):
        def section(outline):
            return [(s*x,y) for x,y in outline]
        profile=[(-.113,-.074),(-.101,.038),(-.078,.061),(.091,.067),
                 (.129,.042),(.143,-.043),(.116,-.104),(-.06,-.109)]
        w.panel('Sidewall','Graphite',section(profile),-.012,.1,.009)
        w.panel('End plate','Steel',section([(x*.948,h*.934) for x,h in profile]),-.019,.021,.004)
        w.panel('Service panel','Carbon',section([(x*.896,h*.871) for x,h in profile]),-.024,.015,.004)
        w.encoder(s*.008,-.025,-.014,.019)
        for j in range(13):
            with w.local((s*.008,-.026,-.014),(0,-2.24+j*.373,0)):
                w.block('Index mark','Alloy',(0,0,.033),(.0016,.001,.005),0)
        w.guard(s*.066,-.026,.009,'Lacquer')
        w.block('Toggle recess','Seal',(-s*.022,-.027,.032),(.102,.004,.031),.001,.006)
        w.block('Breaker lip','Alloy',(s*.066,-.027,-.034),(.034,.002,.004),0)
        for k in range(6):
            w.block('Test port','Steel',(s*(k*.008-.071),-.023,-.046),(.005,.005,.019),.0007)
        for i in range(3):
            x=s*(.021-i*.031)
            w.cap('Toggle ferrule','Steel',x,-.029,.032,.0095,.005)
            w.cap('Toggle','Alloy',x,-.035,.032,.004,.019)
            w.block('Circuit indicator','PilotLight' if i<2 else 'Steel',(x,-.033,.047),(.014,.003,.003),0)
        for i in [-1,1]:
            w.block('Amber index','PilotLight',(s*(.009+i*.015),-.028,-.058),(.023,.003,.0022),0)
        for x,y in [( .094,.029),(.098,-.054),(-.077,.031),(-.075,-.062)]:
            w.screw(s*x,-.024,y,.0036)


def yoke():
    w.block('Central boss','Steel',(0,-.005,0),(.116,.061,.075),.012,.023)
    w.block('Hub','Carbon',(0,-.037,0),(.106,.018,.062),.006,.015)
    w.badge(-.047,0,'Alloy')
    for s in [-1,1]:
        def arm(points):
            return [(s*x,h) for x,h in points]
        w.panel('Cast arm','Steel',arm([(.033,.015),(.081,.038),(.139,.109),(.172,.091),(.14,.008),(.053,-.019)]),-.023,.041,.005)
        w.panel('Arm relief','Carbon',arm([(.051,.011),(.084,.031),(.137,.089),(.157,.067),(.118,.012),(.058,-.005)]),-.024,.006,.002)
        w.panel('Return arm','Steel',arm([(.034,-.009),(.137,-.046),(.141,-.073),(.032,-.036)]),-.018,.042,.006)
        grip=[(.15,.022,.119),(.17,.012,.109),(.182,0,.055),
              (.172,-.011,.005),(.142,-.003,-.047),(.118,.021,-.06)]
        w.tube('Suede','Rubber',[(s*x,d,h) for x,d,h in grip],
               [.019,.025,.023,.024,.019,.016],5,16)
        w.tube('Piping','Inlay',[(s*(x-.01),d-r,h) for (x,d,h),r in
                 zip(grip,(.016,.022,.02,.021,.016,.012))],.0015,4,8,.71)
        for k in range(14):
            f=k/13
            t=f*3
            i=min(2,int(t))
            p=w.V(grip[i]).lerp(w.V(grip[i+1]),t-i)
            w.tube('Saddle stitch','Lacquer',[(s*(p.x-.011),p.y-.02,p.z+dz) for dz in (-.002,.002)],.00065,1,5)
        with w.local((s*.149,-.006,.091),(-.1,s*.34,-s*.24)):
            w.block('Thumb rest','Carbon',(0,0,0),(.064,.039,.07),.007,.018)
            w.encoder(-s*.011,-.021,.012,.012)
            w.key(s*.012,-.02,-.014,.01,'Lacquer')
            w.screw(-s*.015,-.021,-.016,.004)
            w.block('Thumb stop','Alloy',(s*.013,-.021,.013),(.013,.003,.003),.0007)
        w.screw(s*.037,-.047,.003,.004)
        w.block('Trigger pivot','Steel',(s*.139,.037,.072),(.055,.028,.03),.004,.01)
        with w.local((s*.125,.059,.047),(.148,s*.24,0)):
            w.block('Airbrake paddle','Carbon',(0,0,0),(.037,.016,.109),.005,.009)
            w.block('Paddle insert','Inlay',(0,.008,0),(.024,.005,.087),.002,.007)
    for obj in w.pieces:
        if obj.parent and obj.modifiers and obj.modifiers[0].type=='BEVEL':
            obj.modifiers[0].segments=5
