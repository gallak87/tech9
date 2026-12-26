"""Kestrel 07 body tooling. Coordinates in metres, +Z toward the nose."""
from math import cos, sin, pi
from mathutils import Vector


def lerp(a, b, t):
    return a + (b-a)*t


def samples(a, b, intervals):
    return [lerp(a, b, i/intervals) for i in range(intervals+1)]


def profile(keys, z):
    """Cubic sections with continuous slope between longitudinal control rings."""
    for i, (a, b) in enumerate(zip(keys, keys[1:])):
        if z >= b[0] or i == len(keys)-2:
            c, d = keys[max(0, i-1)], keys[min(len(keys)-1, i+2)]
            t = max(0, min(1, (z-a[0])/(b[0]-a[0])))
            result = []
            for k in range(1, len(a)):
                u = (b[k]-c[k])*(b[0]-a[0])/(b[0]-c[0])
                v = (d[k]-a[k])*(b[0]-a[0])/(d[0]-a[0])
                result.append(lerp(a[k], b[k], t*t*(3-2*t)) +
                              t*(1-t)*((1-t)*u-t*v))
            return result


def loft(name, mat, rings, bevel=0, smooth=True, segments=1, closed=False):
    """Join constant-topology sections. A closed sweep returns to its first ring."""
    n = len(rings[0])
    faces = []
    for j in range(len(rings) if closed else len(rings)-1):
        a, b = n*j, n*((j+1) % len(rings))
        for k in range(n):
            h = (k+1) % n
            faces.append((a+k, a+h, b+h, b+k))
    if not closed:
        faces.extend([tuple(reversed(range(n))), tuple(range(b, b+n))])
    return mesh(name, [p for ring in rings for p in ring], faces,
                mat, bevel, smooth, segments)


def extrude(name, mat, face, direction, bevel=0, segments=1):
    return loft(name, mat, [face, [Vector(p)+Vector(direction) for p in face]],
                bevel, False, segments)


def strut(name, mat, a, b, width, height, bevel=0):
    axis = (Vector(b)-Vector(a)).normalized()
    cross = Vector((0,1,0)).cross(axis)
    if cross.length < .001:
        cross = Vector((1,0,0))
    cross.normalize()
    normal = axis.cross(cross)
    shape = [(-1,-1),(1,-1),(1,1),(-1,1)]
    loft(name, mat, [[Vector(p)+x*cross*width*.5+y*normal*height*.5
                      for x,y in shape] for p in (a,b)], bevel, False)


# Inboard rebate, outer chine and deck datum. The aft tip breaks out of the
# smooth sweep on the last 60 cm, keeping a sharp delta wing corner.
SECTIONS = [
    (3.697, .105, .178, .212), (3.38,.134,.355,.265),
    (2.78,.186,.601,.350), (2.03,.277,.905,.455),
    (1.42,.365,1.086,.535), (.76,.451,1.246,.607),
    (.16,.483,1.369,.651), (-.53,.481,1.480,.675),
    (-.92,.491,1.538,.669), (-1.36,.545,1.616,.640),
    (-1.79,.591,1.656,.60)
]


def flare(z):
    return min(1,max(0,(2.94-z)*.62))*min(1,max(0,(z+1.86)*1.9))


def wing(u, z, lift=0):
    inner, outer, height = profile(SECTIONS, z)
    if z < -.92:
        outer = (lerp(1.538, 1.682, (-z-.92)/.47) if z >= -1.39 else
                 lerp(1.682, 1.194, (-z-1.39)/.40))
    # Distinct inboard radius, crowned foil and a tightening outer knuckle.
    rise = (1 - .66*max(0, (z-2.25)/1.447))
    # A broad highlight rolls over the outer fold, followed by a planar facet.
    crown = .050 - .066*(u-.35)**2 - .098*(1-u)**7
    crown -= .307*(.5*(u-.736+((u-.736)**2+.00165)**.5))
    # Tight return radius over an undercut side pod. The edge section
    # flattens toward the fork and runs out into the clipped wing tip.
    crown += flare(z)*(.024*(1-(2*u-1)**2)-.023*u**6-.052*u**24)
    return lerp(inner, outer, u), height + rise*crown + lift, z


def wings(sign, side):
    def skin(u, z, h=0):
        x,y,z = wing(u,z,h)
        return (x*sign,y,z)

    # Stagger the joints at the folded shoulder. Each cassette is a separate
    # sealed skin, including the land around an actual open inlet.
    def cut(index, u):
        return [3.6967065, 2.71-.22*u, 1.656-.196*u-.038*max(0,1-4*abs(.69-u)),
                .596-.175*u, -.566-.26*u, -.975-.415*u, -1.79][index]

    def plate(name, first, last, lo, hi, us, steps, mat='pearl', gasket=.005):
        rings = []
        for t in samples(0,1,steps):
            row = []
            for u in us:
                u = max(lo,min(hi,u))
                head = cut(first,u) - (gasket if first else .067)
                tail = cut(last,u) + (gasket if last != 6 else 0)
                row.append(skin(u,lerp(head,tail,t)))
            fold=hi==1 and first>=2
            under=[]
            for k,(x,y,z) in enumerate(row):
                taper = min(1,max(0,(k-len(row)+6)/5)) if fold else 0
                under.append((x-sign*.025*taper,y-.032+.021*taper,z))
            if fold:
                x,y,z=row[-1]
                f=flare(z)
                row.extend([(x-sign*dx*f,y-dy*f,z) for dx,dy in
                            [(.003,.031),(.019,.057),(.035,.068)]])
                under.extend([(x-sign*(.018+dx*f),y-dy*f,z) for dx,dy in
                              [(.006,.029),(.019,.047),(.029,.054)]])
            rings.append(row + list(reversed(under)))
        return loft(name+' '+side,mat,rings,.003 if first>=4 else .006,True,2)

    rails = [.012,.048,.116,.217,.325,.527,.695,.739,.789,.85,.907,.95,.979,.995,1]
    for n,name in enumerate(['Nose cap','Foreplane','Race number panel']):
        plate(name,n,n+1,0,1,rails,5)
    plate('Inboard shoulder',3,4,0,.310,rails[:5],5)
    plate('Outer shoulder',3,4,.699,1,rails[6:],5)
    plate('Shoulder bridge',4,5,0,1,rails,5)
    plate('Tapered wing return',5,6,0,1,rails,6)
    # Edge stop on the clipped tip sets the exact outer span.
    loft('Chine stop '+side,'darkmetal',[
        [(sign*(x+dx),y+h,z) for dx,h in
         [(-.056,.004),(-.018,.009),(-.004,.004),(0,-.012),(-.005,-.024),(-.047,-.025)]]
        for x,y,z in [(1.641,.424,-1.265),(1.68649,.438,-1.39),
                      (1.599,.471,-1.451)]])
    # Composite tray, undercut lip and recess liner share their cut boundaries.
    # Use the tray as the collision seed so it spans the complete structure.
    tray = []
    for z in [3.589,3.38,2.77,2.065,1.52,1.06,.60,.05,-.48,-.92,-1.39,-1.77]:
        depth = .049+.145*min(1,(3.70-z)/3.6)
        section = [(-.007,-.024),(.055,-.035),(.24,-.043),(.303,-.045),
                   (.321,-depth),(.691,-depth),(.708,-.043),(.88,-.045),
                   (.963,-.058-.054*flare(z)),(1.0-.043*flare(z),-.047-.102*flare(z)),(.93,-max(.066,depth*.69)),
                   (.858,-depth),(.699,-depth-.046),(.32,-depth-.042),
                   (.034,-depth-.008),(-.007,-depth*.65)]
        tray.append([skin(u,z,h) for u,h in section])
    loft('Ceramic swept monocoque '+side,'carbon',tray)

    # Small flush quarter turn fasteners sit on opposing sides of service joints.
    for u,z in [(.184,2.742),(.826,2.455),(.111,1.704),(.879,1.55),
                (.111,1.52),(.167,.656),(.86,.53),(.254,.288),(.772,.384),
                (.805,-.805),(.238,-.711),(.119,-.88),(.848,-1.127),
                (.727,-1.401),(.942,-.214)]:
        pt=Vector(skin(u,z,.001))
        tu=(Vector(skin(u+.001,z))-pt+Vector((0,.001,0))).normalized()
        tv=(Vector(skin(u,z+.001))-pt+Vector((0,.001,0))).normalized()
        n=tv.cross(tu).normalized()*sign
        tv=tu.cross(n)*sign
        def ring(r,h,count=8):
            return [pt+n*h+r*(tu*cos(i*2*pi/count)+tv*sin(i*2*pi/count))
                    for i in range(count)]
        loft('Captive seating','edge',[ring(.016,-.003),ring(.018,.001),
             ring(.014,.003),ring(.011,.001)],smooth=False)
        loft('Latch head','metal',[ring(.0105,-.001,8),ring(.0105,.003,8),
             ring(.005,.004,8),ring(.004,.002,8)],smooth=False)
    # Formed access covers following the actual foil crown and rolled edge.
    def on_wing(x,z,h):
        left,_,_=wing(0,z)
        right,_,_=wing(1,z)
        return skin((x-left)/(right-left),z,h)
    for a,b,c,d,w in [(1.144,.261,1.299,-.648,.034),(.479,1.426,.55,.717,.035)]:
        rows=[]
        for t,r in [(0,.32),(.048,1),(.185,1),(.29,1),(.45,1),(.60,1),(.77,1),(.944,1),(1,.38)]:
            x,z=lerp(a,c,t),lerp(b,d,t)
            rows.append([on_wing(x+w*r*u,z,h) for u,h in
                        [(-1,-.012),(-1,.001),(-.915,.003),(0,.0035),
                         (.915,.003),(1,.001),(1,-.012)]])
        loft('Shoulder inspection cover','pearl2',rows)
        for t in (.109,.883):
            x,z=lerp(a,c,t),lerp(b,d,t)
            for mat,v,h in [('edge',.016,.007),('metal',.009,.009)]:
                extrude('Quarter turn tab',mat,[on_wing(x+dx*v,z+dz*v,h)
                        for dx,dz in [(-1,-.69),(-.69,-1),(1,-1),(1,.69),(.69,1),(-1,1)]],
                        (0,-.012,0))
    # Pieced leading edges. The tip and the aft land run under the white skin.
    for a,b in [(3.50,2.58),(2.534,1.543),(1.497,.456),(.441,-.765)]:
        edges=[]
        for i,z in enumerate(samples(a,b,7)):
            x,y,_=skin(1,z)
            if a<1.50:
                x-=sign*.029*flare(z)
                y-=.045*flare(z)
            edges.append([(x+sign*dx,y+h,z) for dx,h in
                          [(-.026,-.012),(-.010,-.024),(.002,-.034),
                           (.006,-.042),(.001,-.058),(-.003,-.058),
                           (-.024,-.042)]])
        loft('Perimeter return','darkmetal',edges)
    # Inlet funnel steps from polished landing to a shadowed inset blade pack.
    def duct(u,v,dy):
        a,b = .322+u*.365, .013+.974*v
        return skin(a,lerp(cut(3,a),cut(4,a),b),dy)

    # A rolled lip wraps around the rounded corners and beds in the opening.
    # Dent the outer flange into the skin so the shadow sits below the deck.
    def bezel(name, mat, rows):
        loops = []
        for a,b,h in rows:
            corner = [(.121+a,b),(.041+a,.009+b),(a,.034+b)]
            loop = corner + [(a,.5)] + [(u,1-v) for u,v in reversed(corner)]
            loop += [(1-u,v) for u,v in reversed(loop)]
            loops.append([duct(u,v,h) for u,v in loop])
        loft(name+' '+side,mat,loops,closed=True)
    bezel('Ceramic bellmouth','pearl',[
        (-.060,-.022,-.028),(-.049,-.018,-.005),(-.033,-.011,.007),
        (.001,.001,.015),(.043,.014,.016),(.072,.024,.006),
        (.088,.029,-.015),(.083,.030,-.026),(.032,.004,-.043)])
    bezel('Inlet reveal','darkmetal',[(.066,.022,-.025),(.092,.03,-.012),
                                      (.105,.034,-.021),(.094,.03,-.041)])
    bezel('Intake shroud','carbon',[(.084,.030,-.025),(.124,.046,-.053),
                                     (.168,.061,-.143),(.045,.004,-.148)])
    extrude('Inlet radiator '+side,'vent',
            [duct(u,v,-.134) for u,v in [(0,0),(1,0),(1,1),(0,1)]],(0,-.032,0))
    for i in range(7):
        t = .111+i*.121
        # Sweep the strike strip and the blade over the same crown. Each
        # rolled leading edge ends inside the curved throat.
        vane, leading = [], []
        for u in (.077,.235,.50,.765,.923):
            camber = sin(pi*u)
            j = t-.039*camber
            def section(path):
                return [duct(u,j+v,h+.019*camber) for v,h in path]
            vane.append(section([(-.021,-.072),(-.018,-.058),(-.004,-.048),
                                 (.023,-.047),(.066,-.082),(.097,-.132),
                                 (.09,-.137),(.005,-.072)]))
            leading.append(section([(-.018,-.056),(-.006,-.046),
                                    (.007,-.045),(.009,-.051),(-.012,-.059)]))
        loft('Cambered intake blade '+side,'edge',vane)
        loft('Inlet strike strip '+side,'darkmetal',leading)
    for u in [.285,.50,.715]:
        strut('Radiator rib','vent',duct(u,.029,-.118),
              duct(u,.94,-.123),.014,.026)

    # Solid titanium shoes lap over the ends of the split prow. The leading
    # chamfer is carried around the bottom and seated onto the composite.
    nose=[]
    for z,t,dy in [(3.6967065,.52,-.021),(3.687,.68,-.012),
                   (3.659,.892,-.004),(3.634,1.006,0),(3.621,1,-.003)]:
        row = []
        for u,d in [(0,-.012),(.082,-.001),(.284,.001),(.67,.001),
                    (.989,-.001),(1,-.018),(.902,-.047),(.36,-.068),(.024,-.06)]:
            row.append(skin(.5+(u-.5)*t,z,dy+d*t))
        nose.append(row)
    loft('Prow shoe '+side,'metal',nose)
    # Closed crash tips with a dark, replaceable abrasion block.
    loft('Crash insert '+side,'edge', [
        [skin(u,z,h) for u,h in [(.011,-.017),(.345,-.022),(.643,-.024),
                                 (.983,-.023),(.991,-.049),(.815,-.067),
                                 (.36,-.072),(.073,-.053)]]
        for z in (3.638,3.558,3.395)],.002)
    # The running lamp is let into the forward composite reveal.
    for name,mat,offset,radius,lo,hi in [
        ('Lamp bezel','edge',-.047,.033,3.607,2.556),
        ('Daylight guide','dimcyan',-.044,.006,3.49,2.832),
    ]:
        rings=[]
        for t in [0,.07,.29,.56,.87,.97,1]:
            z=lerp(lo,hi,t)
            x,y,_=skin(1,z,offset)
            r=radius*(.32 if t in (0,1) else 1)
            x+=sign*(.027 if mat=='dimcyan' else -.002)
            rings.append([(x+sign*r*c,y+r*d,z) for c,d in
                          [(-.8,-1),(.65,-1),(1,-.51),(1,.45),(.63,1),(-.8,1)]])
        loft(name+' '+side,mat,rings)
    # Open splitters, mounting webs and induction shoes below the shoulder.
    track = [(2.29,.565,.670,.083),(1.97,.511,.787,.038),
             (1.30,.637,.978,.021),(.24,.87,1.278,.022),
             (-.58,1.085,1.467,.047),(-1.24,1.267,1.581,.084),
             (-1.49,1.282,1.366,.073)]
    def splitter(x, z, h, width):
        return [(sign*(x+width*u),h+v,z) for u,v in [
            (-.5,.024),(-.35,.042),(.051,.057),(.436,.017),(.5,-.006),(.455,-.025),
            (.274,-.028),(-.317,-.039),(-.5,-.018)]]
    loft('Suspended splitter '+side,'vent',
         [splitter((a+b)*.5,z,h,b-a) for z,a,b,h in track],.004)
    # The side ducts share the main foil's outer chine. Rearward-leaning
    # shaped ribs frame two tapered openings with a setback radiator core.
    def pod(z,dx,h):
        x,y,_ = skin(1,z)
        return (x+sign*dx,h,z)
    def rail(z):
        for (a,_,_,ya),(b,_,_,yb) in zip(track,track[1:]):
            if z>=b:
                return lerp(ya,yb,(z-a)/(b-a))
        return track[-1][-1]
    def upper(z):
        return skin(1,z)[1]-.068*flare(z)
    def frame(z,h,dx):
        return pod(z,dx,lerp(rail(z)+.019,upper(z),h))
    # Folded inner wall and two horizontal blade sections visible through
    # the openings, set well back from the structural front lip.
    for a,b in [(2.051,.593),(.536,-1.094)]:
        wall=[]
        for z in samples(a,b,6):
            wall.append([frame(z,h,dx) for h,dx in
                         [(.098,-.304),(.154,-.238),(.812,-.237),
                          (1.16,-.19),(1.16,-.306)]])
        loft('Splitter plenum '+side,'vent',wall)
        for v in [.326,.52,.714]:
            loft('Duct guide '+side,'edge',[
                [frame(z-.204*v,v+h,x) for h,x in [(0,-.258),(.045,-.215),
                    (.031,-.191),(-.012,-.192),(-.024,-.206),(-.061,-.251)]]
                for z in samples(a,b,7)])
            loft('Vane trim '+side,'darkmetal',[
                [frame(z-.204*v,v+h,x) for h,x in [(0,-.195),(.014,-.187),
                    (.009,-.185),(-.007,-.191)]] for z in samples(a,b,7)])
    for a,b,c,d in [(2.23,1.829,1.645,1.432),(.976,.523,.288,.135),
                     (-.478,-.831,-1.241,-1.44)]:
        rows=[]
        for h,reach,dx in [(0,1,-.106),(.117,.935,-.062),(.311,.824,-.051),
                           (.73,.804,-.066),(.917,.968,-.052),(1.058,1.154,-.057)]:
            front,back=lerp(a,b,h),lerp(c,d,h)
            mid=(front+back)*.5
            rows.append([frame(lerp(front,back,u)*reach+mid*(1-reach),h,dx+v)
                         for u,v in [(0,-.14),(0,-.049),(.068,-.012),(.213,.0),
                                     (.784,.0),(.956,-.012),(1,-.065),(1,-.202)]])
        loft('Swept duct web '+side,'carbon',rows,.005)
    for a,b in [(1.715,.565),(.451,-.953)]:
        for name,mat,shape in [('Duct floor','carbon',[(0,-.165),(.026,-.068),
               (.096,-.043),(.135,-.067),(.189,-.207)]),
               ('Top return','edge',[(.741,-.195),(.893,-.045),(.976,-.032),
                (1.052,-.059),(1.076,-.194)])]:
            loft(name+' '+side,mat,[[frame(z-.323*h,h,x) for h,x in shape]
                                    for z in samples(a,b,6)])
    for a,b in [(1.77,1.532),(.446,.219),(-.646,-.984)]:
        # Tapered brushed lip at the leading edge of each web.
        loft('Web deflector','darkmetal',[
            [frame(lerp(a,b,t)+dz,t,dx) for dx,dz in
             [(-.13,.001),(-.072,.004),(-.044,-.02),(-.067,-.047),(-.134,-.055)]]
            for t in (.09,.21,.579,.95)])
    for z,x in [(1.30,.806),(-.556,1.276)]:
        face=[(sign*(x+u-.235*v),.043,z+v) for u,v in
              [(-.076,.46),(.055,.445),(.104,.311),(.105,-.391),
               (-.067,-.442),(-.09,-.348)]]
        extrude('Induction skate '+side,'edge',face,(0,-.083,0),.012)
        strut('Induction window','dimcyan',(sign*(x+.034),-.005,z+.305),
              (sign*(x+.181),-.005,z-.317),.010,.014)


def body():
    sections = [(3.44,.088,.187,.124),(2.77,.192,.287,.097),
                (2.008,.305,.413,.082),(1.16,.436,.439,.065),
                (.51,.51,.408,.052),(-.34,.519,.415,.052),
                (-1.05,.496,.511,.055),(-1.55,.454,.594,.070),
                (-2.31,.321,.405,.086),(-2.985,.164,.235,.12)]
    rows = []
    for z,w,top,bot in sections:
        rows.append([(w*u,lerp(bot,top,v),z) for u,v in
                     [(-1,.57),(-.888,.91),(-.47,.998),(0,1),(.47,.998),
                      (.888,.91),(1,.57),(.986,.39),(.70,.06),(.5,0),
                      (-.50,0),(-.70,.06),(-.986,.39)]])
    loft('Graphite central torsion spine','carbon',rows,.01,segments=2)
    # Separate center blade, with a narrow spine on top of the composite.
    for s in [-1,1]:
        def keel_ring(z, w, h):
            return [(s*w*u,h+dy,z) for u,dy in
                    [(.05,0),(.22,.007),(.69,-.008),(.886,-.030),
                     (.979,-.046),(.64,-.077),(.06,-.04)]]
        loft('Nose sill','darkmetal',[keel_ring(z,w,h) for z,w,h in
             [(3.39,.081,.205),(3.16,.118,.247),(2.58,.19,.332),
              (2.27,.121,.377),(2.083,.044,.404),(2.008,.022,.41)]],.002)
        # Deep lateral webs tie the inner and outer shells to the spine.
        for z,x,w,h in [(1.853,.326,.375,.27),(.993,.386,.574,.31),
                        (-.045,.389,.804,.34),(-.89,.383,1.058,.33),
                        (-1.627,.287,1.113,.356)]:
            strut('Transom','carbon',(s*x,h,z),(s*w,h+.116,z-.135),.224,.171)
        strut('Keel service rail','darkmetal',(s*.231,.089,1.372),
              (s*.327,.062,-1.581),.077,.062,.009)
    # Serrated diffuser between the drives. A central lamp sits in the
    # trailing edge, flanked by two vertical fences.
    loft('Venturi deck','carbon',[
        [(w*x,y+dy,z) for x,dy in [(-1,-.05),(-.77,0),(0,.014),(.77,0),
                                     (1,-.05),(.92,-.089),(-.92,-.089)]]
        for z,w,y in [(-2.06,.356,.282),(-2.46,.436,.252),
                      (-2.772,.498,.209),(-3.017,.392,.226)]],.009)
    for sign in [-1,1]:
        for x in [.153,.311,.445]:
            extrude('Diffuser strake','darkmetal',
                    [(sign*x,y,z) for y,z in [(.27,-2.39),(.164,-2.47),
                      (.097,-2.96),(.278,-2.919)]],(.017*sign,0,0),.005)
    # Smoothly tapered thermal fairing divided into three distinct pressings.
    for i, rows in enumerate([
        [(-.86,.246,.664,.795),(-1.12,.362,.655,.828),(-1.34,.381,.635,.792)],
        [(-1.349,.38,.631,.786),(-1.67,.347,.556,.711),(-2.04,.275,.433,.596)],
        [(-2.053,.276,.43,.588),(-2.39,.227,.348,.455),(-2.85,.167,.234,.315)]
    ]):
        if i==1:
            # Twin castings around a through-slot, not ribs above a solid back.
            for s in (-1,1):
                loft('Thermal fairing','pearl2',[
                     [(s*x*w,lerp(low,top,y),z) for x,y in
                      [(.48,-.55),(.48,.81),(.508,1.0),(.61,.994),(.731,.9),
                       (.971,.325),(1,0),(.91,-.71)]]
                     for z,w,low,top in rows],.006)
            loft('Radiator well','vent',[
                [(w*x,y+h,z) for x,h in [(-.53,-.076),(.53,-.076),
                                           (.53,-.135),(-.53,-.135)]]
                for z,w,_,y in rows])
        else:
            loft('Cockpit tail shield','carbon',
                 [[(x*w,lerp(low,top,y),z) for x,y in
                   [(-1,0),(-.924,.462),(-.632,.91),(-.52,.99),(0,1.04),
                    (.52,.99),(.632,.91),(.924,.462),(1,0),(.844,-.71),(-.844,-.71)]]
                  for z,w,low,top in rows],.007)
    for s in [-1,1]:
        # Flush steel strips protect the aft cowl alongside the heat exchanger.
        loft('Thermal cowl rib','darkmetal',[
            [(s*(x+dx),y+dy,z) for dx,dy in
                [(-.025,-.013),(-.014,.008),(.015,.009),(.026,-.004),(.02,-.038)]]
            for x,y,z in [(.222,.775,-1.381),(.207,.705,-1.686),(.172,.576,-2.036),
                          (.121,.472,-2.291)]])
    # The spine slopes more steeply as it runs aft. The radiused
    # end castings and folded vanes all reference that same slope.
    radiator = [(-1.349,.183,.786),(-1.67,.166,.711),(-2.04,.132,.596)]
    def bed(u,z,offset):
        w,y = profile(radiator,z)
        return (u*w,y+offset,z)
    for side in [-1,1]:
        loft('Radiator carrier','darkmetal',[
            [bed(side*u,z,h) for u,h in [(.814,-.078),(.821,-.024),(.889,-.006),
                 (.974,.003),(1.039,-.002),(1.01,-.048)]]
            for z in (-1.348,-1.41,-1.64,-1.924,-2.045)])
    for z,direction in [(-1.35,-1),(-2.042,1)]:
        loft('Radiator sill','carbon',[
            [bed(u,z+direction*t,h) for t,h in [(-.022,-.052),(-.017,-.012),
              (.004,.002),(.028,-.011),(.043,-.069)]]
            for u in (-1.004,-.71,.71,1.004)])
    for i in range(6):
        z = -1.423-.098*i
        loft('Backbone radiator vane','darkmetal',[
            [bed(u,z+dz-.016*(1-u*u),dy+.008*(1-u*u))
             for dz,dy in [(.032,-.070),(.043,-.056),(.022,-.019),(.004,-.009),
                           (-.012,-.009),(-.018,-.016),(-.016,-.024),(.014,-.067)]]
            for u in (-.90,-.65,0,.65,.90)])
    strut('Rear marker','dimcyan',(-.136,.196,-3.018),(.136,.196,-3.018),.009,.014)


# A continuous windscreen with its own coaming and a fitted interior.
GLAZING = [(1.981,.014,.428,.44), (1.715,.172,.472,.561),
           (1.202,.297,.526,.718), (.546,.369,.559,.864),
           (.012,.377,.578,.919), (-.416,.335,.593,.901),
           (-.854,.269,.61,.822), (-1.162,.156,.613,.705),
           (-1.28,.04,.59,.604)]


def cockpit():
    def glass(u,z,lift=0):
        w,base,crown = profile(GLAZING,z)
        a=u*pi*.5
        return (w*sin(a),base+(crown-base)*max(0,cos(a))**.83+lift,z)
    zs = samples(1.978,-1.251,42)
    us = samples(-1,1,24)
    # Single sided to avoid sorting the far side through the near side.
    n = len(us)
    faces = [(i,i+1,i+n+1,i+n) for j in range(len(zs)-1)
             for i in range(j*n,j*n+n-1)]
    mesh('Bonded smoked glazing',[glass(u,z) for z in zs for u in us],
         faces,'glass',smooth=True)
    # The lower moulding of the windshield follows a V, wrapping the toe
    # of the canopy. The two rails fair into the spine below the glass.
    for s in [-1,1]:
        surround=[]
        gasket=[]
        for z,x0,x1,y0,y1 in [
            (2.504,.182,.211,.324,.303),(2.326,.141,.239,.379,.34),
            (2.182,.072,.272,.406,.369),(2.064,.009,.284,.425,.389),
            (2.011,0,.288,.443,.40),(1.962,.024,.29,.451,.412),
            (1.892,.078,.301,.458,.422),(1.741,.165,.324,.479,.438),
            (1.562,.241,.346,.50,.459),(1.376,.298,.36,.512,.47)]:
            surround.append([(s*lerp(x0,x1,u),lerp(y0,y1,u)+dy,z) for u,dy in
                             [(0,-.042),(0,-.002),(.10,.002),(.51,.006),(.85,.001),
                              (1,-.014),(.962,-.048),(.60,-.082),(.103,-.08)]])
            if z<2.04:
                gasket.append([(s*(x0+dx),y0+dy,z) for dx,dy in
                               [(-.012,-.017),(-.007,.006),(.006,.008),(.014,-.012)]])
        loft('Windscreen toe fairing','carbon',surround)
        loft('Windshield bottom seal','edge',gasket)
    # Recessed tub. The raised sills follow the footprint of the glazing.
    sections = []
    for z in zs[::2]:
        w,base,_ = profile(GLAZING,z)
        sections.append([(u*w,base+dy,z) for u,dy in
                         [(-1.13,-.046),(-1.06,0),(-.985,0),(-.875,-.09),
                          (-.68,-.194),(.68,-.194),(.875,-.09),(.985,0),
                          (1.06,0),(1.13,-.046),(.822,-.223),(-.822,-.223)]])
    loft('Canopy structural seat','edge',sections)
    # Anti-glare liner. Run the brow under the display, drop into the
    # footwell, then kick up to a transverse bulkhead behind the headrest.
    well = []
    for z,floor,side in [(1.962,.438,.435),(1.69,.472,.459),(1.28,.517,.493),
                         (.912,.548,.505),(.715,.519,.499),(.548,.435,.509),
                         (.134,.427,.542),(-.296,.442,.560),(-.480,.579,.578),
                         (-.643,.657,.598),(-.977,.641,.596)]:
        w = profile(GLAZING,z)[0]
        well.append([(u*w,h,z) for u,h in
                     [(-1,side),(-.887,side-.008),(-.648,floor-.018),(0,floor),
                      (.648,floor-.018),(.887,side-.008),(1,side),(1,.348),(-1,.348)]])
    loft('Cockpit antiglare liner','vent',well)
    for s in [-1,1]:
        for name,mat,start,stop,shape in [
            ('Ceramic coaming','pearl2',1.884,-1.176,
             [(1.069,-.007),(1.124,.001),(1.241,-.025),(1.293,-.106),
              (1.158,-.134),(1.083,-.04)]),
            ('Bonding flange','vent',1.971,-1.21,
             [(.957,-.02),(.985,.021),(1.026,.017),(1.08,-.016)]),
            ('Brushed sill','machined',1.812,-.97,
             [(1.032,.012),(1.052,.012),(1.081,.003),(1.032,-.002)])
        ]:
            rings=[]
            for z in samples(start,stop,22):
                w,b,_=profile(GLAZING,z)
                rings.append([(s*w*a,b+h,z) for a,h in shape])
            loft(name,mat,rings)
        for z in [1.315,.158,-.677]:
            w,b,_=profile(GLAZING,z)
            strut('Canopy latch','metal',(s*w*1.126,b,z+.055),
                  (s*w*1.126,b,z-.055),.045,.027,.005)
        # Roof rails turn into the seal near the bow.
        rings=[]
        for z in zs[1:-1]:
            u = .628+.255*max(0,(z-.93)/1.0)
            rings.append([glass(s*(u+a),z,h) for a,h in
                          [(-.022,-.004),(-.019,.006),(.019,.007),(.028,-.012)]])
        loft('Canopy longeron','edge',rings)
    for z,sweep in [(1.254,.232),(-.575,.328),(-.80,.205)]:
        rings=[]
        for u in us:
            v=z-sweep*u*u
            rings.append([glass(u,v+a,h) for a,h in
                          [(-.026,-.008),(-.021,.009),(.011,.012),(.024,.006),(.02,-.012)]])
        loft('Windshield bow','carbon',rings)
    # Carbon seat shell, contrasting shoulder pads and moulded centre bolster.
    loft('Bucket seat','edge',[
        [(x*w,y+v,z) for x,v in [(-1,.076),(-.942,.112),(-.812,.111),(-.65,.022),
                                  (-.53,.009),(.53,.009),(.65,.022),(.812,.111),
                                  (.942,.112),(1,.076),(.94,-.044),(-.94,-.044)]]
        for z,w,y in [(.247,.21,.462),(.034,.23,.439),(-.143,.241,.494),
                      (-.34,.232,.621),(-.43,.19,.70)]],.009)
    for s in [-1,1]:
        loft('Seat bolster','carbon',[
             [(s*(x+u*r),y+v*r,z) for u,v in
              [(-.88,-.51),(-.88,.51),(-.55,.93),(.67,.93),(1,.43),(1,-.71)]]
             for z,x,y,r in [(.141,.175,.509,.027),(-.113,.182,.555,.044),
                              (-.32,.171,.68,.046),(-.388,.151,.729,.033)]])
        loft('Shoulder belt','red',[
             [(s*(x+u),y+v,z) for u,v in
              [(-.024,0),(-.021,.006),(.022,.006),(.024,0),(.021,-.009),(-.024,-.009)]]
             for z,x,y in [(.033,.094,.459),(-.154,.098,.521),
                           (-.34,.102,.653),(-.43,.096,.731),(-.467,.09,.728)]])
        loft('Side console','carbon',[
             [(s*(x+u),y+v,z) for u,v in
              [(-.053,-.04),(-.042,.008),(.031,.031),(.062,0),(.047,-.061),(-.05,-.073)]]
             for z,x,y in [(.699,.242,.559),(.479,.278,.546),
                           (.066,.293,.545),(-.184,.259,.517)]],.007)
        for i in range(4):
            z=.343+.042*i
            strut('Console key','metal',(s*.257,.567,z),(s*.287,.575,z),.021,.014,.002)
        strut('Console light','dimcyan',(s*.276,.565,.268),(s*.273,.567,.164),.006,.008)
        strut('Yoke','edge',(s*.103,.553,.399),(s*.141,.632,.447),.037,.041,.009)
        strut('Yoke neck','darkmetal',(s*.12,.578,.442),(0,.556,.498),.039,.041,.006)
    loft('Head restraint','carbon',[
        [(u*w,y+h,z) for u,h in [(-1,0),(-.858,.074),(-.61,.086),(.61,.086),
                                 (.858,.074),(1,0),(.705,-.061),(-.705,-.061)]]
        for z,w,y in [(-.366,.093,.742),(-.388,.126,.75),(-.478,.131,.759),
                      (-.543,.091,.748)]],.009)
    # A folded dashboard hood shrouds the recessed, angled display.
    loft('Instrument hood','edge',[
        [(u*w,y+h,z) for u,h in [(-1,-.049),(-.761,.009),(-.466,.035),
                       (.466,.035),(.761,.009),(1,-.049),(.888,-.109),(-.888,-.109)]]
        for z,w,y in [(.958,.154,.585),(.793,.229,.632),(.658,.24,.64),
                      (.628,.209,.628)]],.01)
    loft('Display surround','darkmetal',[
        [(u*w,y+v,z) for u,v in [(-1,-.024),(-.84,.009),(-.51,.017),
                              (.51,.017),(.84,.009),(1,-.024),(.9,-.069),(-.9,-.069)]]
        for z,w,y in [(.674,.138,.635),(.619,.159,.629),(.597,.141,.626)]],.004)
    for i in range(13):
        x=(i-6)*.015
        y=.638-.01*(x/.1)**2
        strut('Shift light','dimcyan' if i<8 else 'red',(x-.005,y,.612),
              (x+.005,y,.612),.007,.008)
    strut('Driver readout','dimcyan',(-.063,.608,.594),(.036,.608,.594),.009,.005)


def stabiliser(s, side):
    def section(t):
        # Raised tip, increasing outward cant and reduced tip chord.
        nose, tail = lerp(-1.20,-2.154,t),lerp(-2.457,-2.55,t)
        out=[]
        for u,depth in [(0,0),(.037,.53),(.126,.86),(.314,1),(.75,.573),
                        (.965,.306),(1,.16),(1,-.16),(.965,-.306),
                        (.75,-.573),(.314,-1),(.126,-.86),(.037,-.53)]:
            x=.901+.233*t+u*(.131-.089*t)+depth*(.047-.032*t)
            y=.674+.045*u+t*(.6427442-.02*u)
            out.append((s*x,y,lerp(nose,tail,u)))
        return out
    loft('Swept canted fin '+side,'pearl',[section(t) for t in (0,.22,.63,.921)])
    loft('Fin flash '+side,'red',[section(t) for t in (.921, .988, 1)])
    # Build the swept root up from the power housing. It closes the gap
    # between the foil's trailing edge and the nacelle crown.
    for mat,dy,width in [('vent',-.008,1),('carbon',.006,.91),('pearl2',.021,.68)]:
        loft('Fin pedestal '+side,mat,
             [[(s*(x+w*u*width),y+h+dy,z) for u,h in
               [(-1,-.089),(-.92,-.014),(-.66,.015),(0,.036),
                (.74,.015),(.945,-.008),(1,-.089)]]
              for z,x,y,w in [(-1.006,.863,.695,.067),(-1.37,.925,.754,.189),
                              (-1.693,.963,.798,.224),(-2.18,1.009,.812,.19),
                              (-2.479,1.048,.828,.098)]],.007)
    # Foot fillet and mounting socket.
    for d in [-1,1]:
        rows=[]
        for z,x,y,r in [(-1.524,.963,.831,.056),(-1.74,.987,.851,.074),
                         (-2.094,1.016,.863,.08),(-2.367,1.039,.871,.051)]:
            rows.append([(s*(x+d*r*u),y+v,z) for u,v in
                         [(.18,-.042),(.291,.009),(.56,.005),(1,-.013),(1,-.041)]])
        loft('Fin root seal','edge',rows)
    for x in [.806,1.129]:
        strut('Pedestal lock','metal',(s*x,.809,-1.804),(s*(x+.023),.814,-2.029),.036,.017,.005)


def build_airframe(make_mesh):
    global mesh
    mesh = make_mesh
    body()
    cockpit()
    for s,side in [(-1,'L'),(1,'R')]:
        wings(s, side)
        stabiliser(s, side)
