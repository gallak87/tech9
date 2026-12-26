"""Shrike 08. Sections and fixtures in metres, +Z pointing toward the prow."""
from math import cos, pi, sin, tau
from mathutils import Vector


def mix(a, b, f):
    return a + f * (b - a)


def sections(table, x):
    """Interpolate the control stations with continuous tangents."""
    for j, (a, b) in enumerate(zip(table, table[1:])):
        if x <= b[0] or j == len(table) - 2:
            left, right = table[max(j - 1, 0)], table[min(j + 2, len(table) - 1)]
            span = b[0] - a[0]
            t = max(0, min(1, (x - a[0]) / span))
            def value(k):
                m0 = (b[k] - left[k]) / (b[0] - left[0])
                m1 = (right[k] - a[k]) / (right[0] - a[0])
                return (mix(a[k], b[k], t*t*(3-2*t)) +
                        span*t*(1-t)*((1-t)*m0-t*m1))
            return [value(k) for k in range(1, len(a))]


def stations(a, b, n):
    return [mix(a, b, k/n) for k in range(n+1)]


class Body:
    def __init__(self, mesh):
        self.mesh = mesh

    def sweep(self, name, material, rows, bevel=0, smooth=True, cyclic=False, segments=1):
        """Solid loft, or a hollow transition swept around an aperture."""
        width = len(rows[0])
        faces = []
        for i in range(len(rows) if cyclic else len(rows)-1):
            j, k = width*i, width*((i+1) % len(rows))
            for l in range(width):
                m = (l+1) % width
                faces.append((j+l, j+m, k+m, k+l))
        if not cyclic:
            faces.extend((tuple(reversed(range(width))), tuple(range(k, k+width))))
        return self.mesh(name, [p for row in rows for p in row], faces,
                         material, bevel, smooth, segments)

    def plate(self, name, mat, surface, depth, bevel=0, segments=1):
        # Preserve the curvature of both sides, including at the reveal.
        return self.sweep(name, mat, [row + [(x,y-depth,z) for x,y,z in row[::-1]]
                                     for row in surface], bevel, segments=segments)

    def latch(self, origin, along, across):
        u = Vector(along).normalized()
        n = u.cross(Vector(across)).normalized()
        if n.y < 0:
            n = -n
        v = n.cross(u)
        def ring(r, h):
            return [Vector(origin)+n*h+r*(u*cos(tau*i/8)+v*sin(tau*i/8)) for i in range(8)]
        self.sweep('Captive rim', 'darkmetal', [ring(.016,-.008), ring(.016,.001),
                   ring(.012,.003),ring(.009,.001)], smooth=False)
        self.sweep('Titanium lock', 'metal', [ring(.008,-.003),ring(.008,.003),
                   ring(.004,.004)], smooth=False)


# Span, leading and trailing Z, deck crown, return depth and leading edge roll.
CRESCENT = [
    (.407, 1.254,-1.600,.564,.220,.115),
    (.580, 1.043,-1.771,.663,.239,.145),
    (.880,  .741,-2.035,.713,.256,.141),
    (1.210, .560,-2.132,.726,.262,.132),
    (1.382, .614,-2.081,.699,.255,.143),
    (1.621, .829,-1.752,.634,.226,.135),
    (1.875,1.123,-1.058,.510,.178,.112),
    (2.032,1.309, -.404,.433,.148,.096),
    (2.115,1.395,  .196,.388,.100,.076),
    (2.140,1.420,  .797,.356,.078,.052),
]


def crescent(body, sign):
    def deck(x, t, offset=0):
        front, rear, crown, depth, roll = sections(CRESCENT, x)
        # A small radius on the leading edge opens into a broad cambered crown.
        h = crown - roll*(.66*(1-t)**7+.34*(1-t)**45)
        h -= .049*(t-.39)**2 + .072*t**7 + .033*t**28
        return sign*x, h+offset, mix(front, rear, t)

    # Split the skin along tooling seams. A real slot in the second section
    # feeds the same plenum as the forward opening in the leading edge.
    zones = [(.414,.721,5), (.728,1.105,6), (1.112,1.653,9),
             (1.660,2.024,7), (2.030,2.124,5)]
    def paint_line(x):
        return .096+.162*(x-1.65)

    for zone, (a,b,steps) in enumerate(zones):
        spans = stations(a,b,steps)
        def patch(name, mat, boundary, depth=.033):
            body.plate(name, mat, [[deck(x,v) for v in boundary(x)] for x in spans],depth)
        if zone == 2:
            patch('Race plate','pearl',
                  lambda x:[0,.004,.010,.023,.050,.089,.142,.213,.34,.43,.54,.678])
        elif zone < 2:
            patch('Crescent leading lip','pearl',lambda x:[0,.004,.010,.023,.050,.078,.102])
            if zone == 0:
                patch('Scalloped shoulder','pearl',lambda x:stations(.105,.213,4))
            patch('Swept main skin','pearl',lambda x:stations(.216,.678,5))
        else:
            patch('Outboard blade','pearl',lambda x:[0,.004,.011,.026,.05,.080,paint_line(x)])
            patch('Teal swept band','accent',
                  lambda x:stations(paint_line(x),paint_line(x)+.113,4))
            patch('Outboard crown','pearl',lambda x:stations(paint_line(x)+.113,.678,5))
        patch('Crescent trailing edge','pearl',lambda x:[.682,.798,.891,.95,.978,.995,1])

    # The structural pan runs from the wing-root pin to the clipped tip.
    # Its inset nose exposes a radiused opening. The sloping throat is formed
    # as one continuous skin below, with a flange only outside the aperture.
    cross_sections = [.412,.49,.58,.636,.699,.726,.733,.824,.893,.989,1.101,1.113,
                      1.166,1.219,1.303,1.391,1.52,1.62,1.733,1.875,1.963,2.032,2.066,2.082]
    tray = []
    for x in cross_sections:
        f, r, c, d, roll = sections(CRESCENT, x)
        open_front = .638 <= x <= 1.166
        # An upper recess under the slot and a second, lower, forward mouth.
        floor = min(c-d,deck(x,1)[1]-.043)
        if x>1.97:
            r+=.097*(x-1.97)/.112
        throat = .088 if open_front else .012
        profile = [(throat, floor-.04), (.28,floor-.043),(.62,floor-.020),
                   (.972,floor),(.997,deck(x,1)[1]-.041),(.957,deck(x,.957)[1]-.027),
                   (.790,deck(x,.790)[1]-.028),(.520,c-.066),(.265,c-.064),
                   (.209,c-.187 if open_front else c-.07),
                   (.101,c-.184 if open_front else c-.095),
                   (throat, c-roll-.033)]
        # Fold the pan up into the end shoe to keep the tip razor thin.
        fold=max(0,min(1,(x-1.868)/.214))
        for i,depth in enumerate([.048,.082,.078,.052,.042,.027,.028,.047,.041,.040,.036,.032]):
            t,y=profile[i]
            profile[i]=(t,mix(y,deck(x,t)[1]-depth,fold))
        tray.append([(sign*x,y,mix(f,r,t)) for t,y in profile])
    body.sweep('Crescent ceramic wing skin'+str(sign), 'carbon', tray)

    # Thin, rolled edge capping the concave blade, separated at the intake.
    for xs in [[.418,.49,.58,.635,.685], [.685,.755,.838,.945,1.052,1.162],
               [1.162,1.21,1.304,1.391,1.49,1.55,1.62,1.73,1.875,1.954,2.032,2.064,2.089,2.106,2.124]]:
        rows=[]
        for x in xs:
            f, r, c, d, roll = sections(CRESCENT, x)
            y=deck(x,0)[1]
            base = mix(min(y-.056,c-d-.02),y-.049,max(0,min(1,(x-1.89)/.20)))
            if xs[0]==.685:
                base=y-.045
            rows.append([(sign*x,h,f-s) for s,h in
                         [(.004,y-.032),(.006,base+.015),(.028,base),
                          (.063,base+.011),(.105,y-.046),(.046,y-.032)]])
        body.sweep('Leading composite return','edge',rows)
    body.sweep('Blade edge shoe','darkmetal',
               [[deck(x,t,h) for t,h in [(0,-.029),(.002,-.047),(.012,-.065),(.062,-.073),
                                          (.112,-.065),(.083,-.044),(.017,-.032)]]
                for x in [1.941,1.984,2.027,2.063,2.089,2.106,2.124]])
    body.sweep('Crescent root shoe','darkmetal',
               [[deck(x,t,h) for t,h in [(0,-.032),(.002,-.063),(.011,-.107),(.031,-.145),
                                          (.091,-.157),(.147,-.115),(.073,-.064),(.022,-.048)]]
                for x in [.419,.477,.51,.551,.599,.642,.664]])
    body.sweep('Wingtip return','carbon',
               [[deck(x,t,h) for t,h in [(.025,-.046),(.09,-.038),(.29,-.052),(.64,-.042),
                  (.879,-.048),(.969,-.043),(.964,-.058),(.891,-.064),(.687,-.072),(.10,-.069)]]
                for x in [2.07,2.089,2.105,2.113,2.124]])
    def tip(x):
        seat = (x-2.124)/.016
        upper = [deck(x,t,-.009*seat**3) for t in
                 [0,.004,.011,.026,.05,.080,.172,.285,.395,.54,.678,.798,.891,.95,.978,.995,1]]
        # A continuous lower edge without a notch under the metal cap.
        bottom = [(sign*x,mix(upper[0][1]-.052,upper[-1][1]-.026,t),
                   mix(upper[0][2],upper[-1][2],t)) for t in [1,.96,.68,.30,.018,0]]
        return upper+bottom
    body.sweep('Titanium tip guard','darkmetal',[tip(x) for x in [2.124,2.131,2.137,2.14]])
    # Flare the wing slots along the sweep of the deck. The internal
    # lip slopes down to the apertures in the lower composite pan.
    def frame(dx,dt,h):
        u,v=.721+dx,1.112-dx
        s,t=.102+dt,.216-dt
        return [deck(x,a,h) for x,a in [(u,s+.011),(u+.027,s),(.802,s),
                 (.892,s),(.99,s),(v-.026,s),(v,s+.011),(v,t-.011),(v-.028,t),
                 (.99,t),(.892,t),(.802,t),(u+.026,t),(u,t-.011)]]
    body.sweep('Rolled bleed intake','pearl',
               [frame(*q) for q in [(-.014,-.006,-.025),(-.012,-.004,-.004),
                (-.003,-.001,.011),(.011,.004,.016),(.023,.008,.012),
                (.033,.012,-.005),(.035,.013,-.031),(.008,.003,-.037)]],cyclic=True)
    body.sweep('Inlet shadow line','carbon',[frame(*q) for q in
               [(.028,.011,-.013),(.039,.014,-.014),(.052,.02,-.085),
                (.018,.006,-.105)]],cyclic=True)
    for i in range(4):
        slot=.132+i*.019
        body.sweep('Wing bleed vanes','darkmetal',
                   [[deck(x,slot+t-.005*sin(pi*(x-.745)/.342),y)
                     for t,y in [(-.006,-.046),(-.004,-.030),(.000,-.024),
                        (.004,-.023),(.008,-.033),(.015,-.065),(.01,-.064)]]
                    for x in stations(.745,1.087,5)])
    mouth_x=stations(.66,1.18,8)
    for i in range(3):
        row=[]
        for x in mouth_x:
            f,r,c,d,roll=sections(CRESCENT,x)
            y=deck(x,0)[1]-.063-i*.034
            row.append([(sign*x, y+h, f-z) for z,h in
                        [(.044,0),(.058,.008),(.125,.018),(.13,.002),(.055,-.005)]])
        body.sweep('Ram inlet stator','darkmetal',row)
    body.sweep('Lower lip of ram inlet','carbon',
               [[(sign*x,sections(CRESCENT,x)[2]-sections(CRESCENT,x)[3]+h,
                  sections(CRESCENT,x)[0]-z) for z,h in
                  [(.013,-.019),(.025,.004),(.08,.008),(.265,.014),(.29,-.024),(.054,-.044)]]
                for x in mouth_x])
    for x,t in [(.57,.081),(.681,.236),(.69,.61),(1.151,.092),(1.61,.092),
                (1.617,.646),(1.731,.595),(1.971,.644),(2.063,.067)]:
        p=Vector(deck(x,t,.001))
        body.latch(p, Vector(deck(x+.001,t,.001))-p, Vector(deck(x,t+.001,.001))-p)


# Tub section (Z, beam radius, top edge Y, belly Y).
TUB = [
    (-2.885,.106,.336,.184),(-2.36,.202,.401,.136),(-1.81,.321,.508,.108),
    (-1.15,.405,.561,.085),(-.49,.503,.581,.078),(.19,.519,.572,.080),
    (.79,.508,.552,.086),(1.23,.450,.520,.091),(1.74,.371,.473,.096),
    (2.15,.279,.412,.108),(2.67,.168,.326,.124),(3.09,.066,.228,.143),
    (3.20,.027,.197,.157),
]


def nose(x,z,offset=0):
    w, h, b = sections(TUB,z)
    ridge = min(1, (3.22-z)*5)
    return (x*w,h+ridge*(.051-.013*x*x-.067*x**8)-.022*max(0,z-2.2)*x**8+offset,z)


def hull(body):
    # The shallow U-shaped tub supports the sill, leaving room for the seat.
    rings = []
    for z in [-2.918,-2.68,-2.36,-2.02,-1.81,-1.49,-1.15,-.81,-.49,-.18,
              .19,.54,.79,1.03,1.23,1.47,1.74,1.96,2.15,2.4,2.67,2.88,3.09,3.177]:
        w, top, bottom = sections(TUB,z)
        w*=1-.105*max(0,(z-2.38)/.82)
        floor = mix(top,bottom,max(0,min(.60,(z+1.24)*.89,(1.85-z)*.8)))
        edge = [(w*.69,floor),(w*.776,top-.018),(w*.874,top-.022),
                (w*.997,mix(top,bottom,.27)),(w,mix(top,bottom,.56)),
                (w*.829,mix(top,bottom,.81)),(w*.62,bottom)]
        rings.append([(-x,y,z) for x,y in edge[::-1]]+[(x,y,z) for x,y in edge])
    body.sweep('Compact graphite monocoque','carbon',rings)
    # Split the prow at the emitter trough. Crown, shoulders and flank all
    # shorten as the upper shells run out against the centreline ferrule.
    for sign in (-1,1):
        for fore,aft in [(3.157,2.095),(2.085,1.768)]:
            rows=[]
            for z in stations(fore,aft,8):
                w, h, b = sections(TUB,z)
                inside = min(.39,.037/w)
                # Cut back the wing roots to meet the cockpit sill.
                rows.append([nose(sign*mix(inside,1,t),z-max(0,1.996-z)*t*t*1.36)
                             for t in [0,.10,.32,.50,.74,.835,.91,.968,1]])
            body.plate('Ceramic prow','pearl',rows,.027)
        # Place the nav lens on the side wall in physical units to keep its
        # seating consistent as the radius of the prow contracts.
        lens=[]
        bead=[]
        for z in [1.511,1.594,1.664,1.752,1.84,1.95,2.043,2.147]:
            width,height,_=sections(TUB,z)
            h=height-.068
            lip=.016 if 1.59<z<2.05 else -.009
            bead.append([(sign*(width+x),h+d,z) for x,d in
                         [(-.048,-.035),(-.022,.027),(lip-.008,.026),(lip,.016),
                          (lip,-.012),(lip-.015,-.029)]])
            if 1.59<z<2.05:
                cut=.003 if z in [1.594,2.043] else .011
                lens.append([(sign*(width+x),h+dy*cut,z) for x,dy in
                             [(.012,-1),(.019,-1),(.021,-.62),(.021,.67),(.016,1),(.012,1)]])
        body.sweep('Navigation bezel','darkmetal',bead)
        body.sweep('Side navigation lens','dimcyan',lens)
        for z in [1.84,2.035,2.154]:
            pt=Vector(nose(sign*.72,z,.001))
            body.latch(pt,Vector(nose(sign*.74,z,.001))-pt,Vector(nose(sign*.72,z+.004,.001))-pt)
    body.sweep('Prow centre channel','edge',
               [[(u*w, nose(0,z)[1]+h, z) for u,h in
                 [(-1,-.027),(-.98,-.007),(-.8,-.006),(.8,-.006),(.98,-.007),(1,-.027),
                  (.8,-.055),(-.8,-.055)]]
                for z in stations(1.739,3.155,16)
                for w in [min(.041,sections(TUB,z)[0]*.435)]])
    for name,mat,w,h in [('Reflector bezel','darkmetal',.032,.0),('Nose slit','dimcyan',.015,.003)]:
        body.sweep(name,mat,
                   [[(u*width,nose(0,z)[1]+h+d,z) for u,d in
                     [(-1,-.024),(-1,-.004),(-.95,0),(.95,0),(1,-.004),(1,-.024)]]
                    for t in [-1,-.991,-.970,-.94,-.82,-.65,-.39,0,.39,.65,.82,.94,.97,.991,1]
                    for z in [2.593+(.3-h*6)*t]
                    for width in [w*(1.0-.44*t**4)*max(.14,1-((max(0,abs(t)-.97)/.03)**2))**.5]])
    body.sweep('Prow ferrule','metal',
               [[(x*w,h+d,z) for x,d in [(-1,-.036),(-.86,-.01),(-.5,.0),
                  (.5,.0),(.86,-.01),(1,-.036),(.55,-.047),(-.55,-.047)]]
                for z,w,h in [(3.149,.049,.226),(3.169,.047,.223),(3.2,.032,.209)]])

    # Paired levitation runners use two load-carrying plates apiece. A
    # continuous bottom bus sets the same contact datum as the old chassis.
    for sign in [-1,1]:
        # A profiled rail supports three swept struts. The slots between
        # them remain open from all around the underside of the crescent.
        def rail_row(z,x,w,h):
            return [(sign*(x+u*w),h+v,z) for u,v in
                    [(-1,.017),(-.91,.038),(-.50,.049),(.43,.047),(.85,.039),
                     (1,.026),(.965,.008),(.67,-.009),(-.77,-.009)]]
        runners=[(1.290,.550,.031,.061),(1.181,.561,.074,.057),
                 (1.048,.581,.091,.049),(.88,.597,.098,.041),(.525,.604,.102,.039),
                 (-.46,.60,.098,.039),(-1.346,.597,.095,.039),(-1.617,.62,.074,.045),
                 (-1.700,.635,.033,.053)]
        body.sweep('Induction plate','edge',[rail_row(*row) for row in runners])
        body.sweep('Runner induction strip','dimcyan',
                   [[(sign*(x+u),y,z) for u,y in
                     [(-.022,.011741666),(.022,.011741666),(.022,.047),(-.022,.047)]]
                    for z,x,w,h in runners[2:-1]])
        for z in [.858,-.20,-1.263]:
            def shoe(y,x,w,length,shift):
                return [(sign*(x+u*w),y,z+shift+v*length) for u,v in
                        [(-.48,.98),(.32,1.0),(.88,.67),(1,-.02),(.66,-.74),(.03,-1),
                         (-.71,-.80),(-1,-.23),(-.98,.43)]]
            body.sweep('Induction mounting cleat','carbon',
                       [shoe(.411,.529,.088,.183,-.128),shoe(.341,.543,.066,.151,-.099),
                        shoe(.226,.574,.041,.091,-.033),shoe(.148,.589,.044,.101,.009),
                        shoe(.089,.6,.067,.14,.035)])
            body.sweep('Induction clevis','darkmetal',
                       [shoe(.070,.598,.083,.181,.036),shoe(.093,.598,.085,.175,.034),
                        shoe(.112,.594,.061,.14,.028),shoe(.116,.593,.057,.133,.026)])
            body.sweep('Wing mounting flange','edge',
                       [shoe(.327,.549,.067,.159,-.091),shoe(.357,.54,.091,.187,-.102),
                        shoe(.42,.53,.101,.209,-.13)])


def cockpit(body):
    # Z, half-width at sill, coaming height, glass crown.
    belt=[(-1.007,.048,.561,.580),(-.803,.168,.565,.667),(-.49,.265,.576,.757),
          (-.115,.323,.574,.814),(.283,.348,.572,.839),(.732,.336,.564,.810),
          (1.13,.278,.555,.757),(1.434,.178,.545,.669),(1.72,.032,.512,.522)]
    def canopy(z,angle,off=0):
        w,h,peak=sections(belt,z)
        return ((w+off)*sin(angle),h+(peak-h+off)*max(0,cos(angle))**.79,z)
    zs=stations(1.72,-1.007,36)
    angles=stations(-pi/2,pi/2,22)
    vertices=[canopy(z,a) for z in zs for a in angles]
    n=len(angles)
    faces=[(i,i+1,i+n+1,i+n) for j in range(len(zs)-1)
           for k in range(n-1) for i in [j*n+k]]
    body.mesh('Low smoked flight canopy',vertices,faces,'glass',smooth=True)
    body.sweep('Windscreen nose seal','edge',
               [[(x*w,h-d,z) for x,d in [(-1,.018),(-.81,.004),(-.48,0),(.48,0),
                      (.81,.004),(1,.018),(.92,.048),(-.92,.048)]]
                for z,w,h in [(1.697,.058,.517),(1.720,.050,.523),
                              (1.748,.042,.520),(1.766,.038,.516)]])
    for sign in [-1,1]:
        # Join the sill directly to the curved cut in the forward shell.
        # Keep the black land below the seal, including under the glass.
        landing=[]
        for t in [0,.10,.20,.32,.42,.50,.62,.74,.835,.91,.968,1]:
            inside=.037/sections(TUB,1.768)[0]
            x,y,z=nose(mix(inside,1,t),1.768-.31008*t*t)
            aft=1.72-.430*t
            w,h,_=sections(belt,aft)
            landing.append([(sign*a,b,c) for a,b,c in [
                (w-.016,h-.067,aft),(w-.004,h-.013,aft),(w+.014,h-.006,aft),
                (mix(w,x,.49),mix(h,y,.49)-.006,mix(aft,z,.49)),
                (x,y-.007,z),(x-.003,y-.022,z+.014),
                (x-.027*t,y-.053,z),(.88*w,h-.10,aft)]])
        body.sweep('Windscreen landing','edge',landing)
        sill=[]
        gasket=[]
        for z in zs:
            w,h,peak=sections(belt,z)
            span,y,bottom=sections(TUB,z)
            s=max(w+.058,span*(.96-.215*max(0,(z-1.338)/.38)))
            h-=max(0,z-1.302)*.184
            sill.append([(sign*x,v,z) for x,v in
                         [(w-.014,h-.079),(w-.005,h-.016),(w+.022,h-.003),
                          (mix(w,s,.52),h-.004),(mix(w,s,.81),h-.020),
                          (s,y-.029),(s-.027,y-.131),(.82*w,h-.194)]])
            gasket.append([(sign*(w+x),sections(belt,z)[1]+v,z) for x,v in
                           [(-.011,-.023),(-.003,.005),(.010,.006),(.018,-.002),(.016,-.019)]])
        body.sweep('Bonded canopy surround','carbon',sill)
        body.sweep('Perimeter seal','edge',gasket)
        strip=[]
        for z in zs[1:-2]:
            w,h,peak=sections(belt,z)
            strip.append([(sign*(w+x),h+v,z) for x,v in
                          [(.016,-.006),(.020,.002),(.027,.002),(.030,-.008)]])
        body.sweep('Seal retainer','darkmetal',strip)
        # Lock the tub into the wing root below the canopy rail.
        body.sweep('Wing root flange','carbon',
                   [[(sign*x,y,z) for x,y in [(.303,.329),(.381,h),(.436,h+.013),
                     (.514,h+.002),(.64,h-.078),(.63,.302),(.364,.196)]]
                    for z,h in [(.89,.447),(.76,.539),(.183,.554),(-.67,.568),(-1.42,.501)]])
        # A narrow painted sill gives the canopy a distinct outer return.
        body.sweep('Sill inlay','pearl2',
                   [[(sign*(w+x),h+v,z) for x,v in
                     [(.030,-.025),(.034,-.003),(.056,-.001),(.083,-.007),(.095,-.031)]]
                    for z in zs[4:-4] for w,h,peak in [sections(belt,z)]])
    for z in [-.574,.947]:
        body.sweep('Canopy bow','edge',
                   [[canopy(z+dz,a,h) for dz,h in
                     [(-.021,-.014),(-.019,.007),(-.012,.012),(.012,.012),
                      (.019,.007),(.021,-.014)]] for a in angles])

    # A reclined seat, head restraint and console establish scale below the glass.
    seat=[(.478,.164,.31,.15),(.165,.209,.342,.194),(-.091,.212,.394,.22),
          (-.259,.195,.565,.427),(-.357,.138,.679,.55),(-.425,.102,.71,.637)]
    body.sweep('Composite bucket','edge',
               [[(u*w, mix(b,h,v), z) for u,v in [(-1,.65),(-.94,1),(-.72,.95),
                 (-.64,.64),(0,.60),(.64,.64),(.72,.95),(.94,1),(1,.65),(.84,0),(-.84,0)]]
                for z,w,h,b in seat])
    body.sweep('Head rest','carbon',
               [[(x,y,z) for x,y in [(-.109,.617),(-.10,.665),(-.062,.695),
                 (.062,.695),(.1,.665),(.109,.617)]] for z in [-.361,-.265]],.016,segments=2)
    for sign in [-1,1]:
        body.sweep('Harness','accent', [[(sign*(x+dx),y+dy,z)
                   for dx,dy in [(-.018,0),(.018,0),(.02,-.009),(-.018,-.009)]]
                   for z,x,y in [(.298,.09,.301),(.037,.106,.325),(-.063,.114,.392),
                                 (-.18,.11,.53),(-.26,.093,.627),(-.341,.066,.68)]])
        body.sweep('Side console','carbon',
                   [[(sign*x,y,z) for x,y in [(.213,.354),(.217,.490),(.237,.504),
                      (.29,.494),(.30,.331)]] for z in [-.208,.05,.511,.815]],.005)
        for z in [.13,.28,.432,.521]:
            body.sweep('Console control','dimcyan' if z==.28 else 'darkmetal',
                       [[(sign*x,y,t) for x,y in [(.229,.502),(.234,.509),(.266,.509),
                         (.27,.495)]] for t in [z,z+.036]])
    body.sweep('Instrument hood','edge',
               [[(x*w, h-d, z) for x,d in [(-1,.122),(-.888,.031),(-.572,.004),(0,0),
                 (.572,.004),(.888,.031),(1,.122),(.725,.181),(-.725,.181)]]
                for z,w,h in [(.625,.260,.583),(.79,.269,.585),(1.12,.240,.569),
                              (1.447,.155,.523),(1.703,.039,.514)]],.007)
    body.sweep('Display glass','carbon',
               [[(x,y,z) for x,y in [(-.145,.553),(.145,.553),(.137,.472),(-.137,.472)]]
                for z in [.594,.631]],.006)
    for x in [-.099,-.032,.035,.102]:
        body.sweep('Telemetry','dimcyan',
                   [[(x+u,v,z) for u,v in [(-.030,.535),(.026,.535),(.026,.526),(-.030,.526)]]
                    for z in [.591,.595]])


def nacelle(body, sign):
    # Hollow scoop. The lower half sits inside the wing and feeds a small
    # plenum ahead of the drive casing. The crown carries two service skins.
    # The bell sweeps back towards the outside. Its upper edge laps
    # underneath the removable cowl while the sill meets the wing skin.
    def section(z,w,h,b):
        half = [(0,1),(.555,.989),(.757,.937),(.903,.824),(.983,.651),
                (1,.464),(.974,.212),(.862,.056),(.682,0)]
        shape = half+[(-u,v) for u,v in reversed(half[1:])]
        return [(sign*(1.15+u*w),mix(b,h,t),z-.036*u+.048*t) for u,t in shape]
    body.sweep('Cold inlet bell','carbon',
               [section(*row) for row in [
                (-.422,.286,.913,.631),(-.301,.267,.923,.633),(-.217,.268,.927,.659),
                (-.188,.241,.901,.682),(-.218,.214,.877,.704),
                (-.372,.173,.846,.730),(-.571,.17,.836,.717),
                (-.581,.231,.88,.658)]],cyclic=True)
    body.sweep('Inlet flange','pearl2',
               [section(*row) for row in [
                (-.226,.270,.927,.656),(-.210,.274,.931,.661),(-.187,.261,.920,.674),
                (-.175,.249,.909,.677),(-.17,.236,.894,.681),
                (-.183,.224,.882,.691),(-.211,.218,.877,.702)]],cyclic=True)
    body.sweep('Rolled scoop return','machined',
               [section(*row) for row in [
                (-.19,.226,.883,.689),(-.183,.224,.88,.692),
                (-.188,.218,.874,.699),(-.214,.216,.87,.705)]],cyclic=True)
    body.sweep('Plenum','vent',[section(-.471,.221,.871,.645),
                                 section(-.712,.25,.854,.531)])
    # Staggered turning vanes curve away from the light, each with a
    # pressed nose. The outer pair terminates against the radiused bell.
    for i in range(-3,4):
        blade, edge = [],[]
        for t in (0,1):
            x = .053*i+.035*(t-.42)
            z = -.203-.033*i/3+.028*(1-t)-.002*abs(i)
            blade.append([(sign*(1.15+x+u),.706+t*.167,z+d) for u,d in
                          [(-.017,-.117),(-.013,-.042),(-.006,-.003),
                           (.001,.004),(.008,-.002),(.006,-.019),
                           (.002,-.048),(.004,-.129)]])
            edge.append([(sign*(1.15+x+u),.721+t*.139,z+d) for u,d in
                         [(-.008,-.008),(-.006,.003),(-.002,.006),
                          (.005,.005),(.009,-.002),(.004,-.010)]])
        body.sweep('Plenum turning vane','darkmetal',blade)
        body.sweep('Turning vane nose','machined',edge)
    body.sweep('Plenum tray','edge',
               [[(sign*(1.15+u*w),h+d,z-.036*u) for u,d in
                 [(-1,.018),(-.89,.004),(-.3,-.007),(.3,-.007),(.89,.004),
                  (1,.018),(.86,-.065),(-.85,-.065)]]
                for z,w,h in [(-.51,.244,.733),(-.331,.226,.738),(-.194,.209,.743)]])
    # The status lens sits in a narrow reveal above the lower return.
    sections_sill = [(-.229,.766,-.061),(-.205,.762,-.03),(-.181,.757,-.012),
                     (-.136,.753,0),(0,.751,.009),(.136,.753,0),
                     (.181,.757,-.012),(.205,.762,-.03),(.229,.766,-.061)]
    for name, mat, cross, span in [
        ('Lower inlet sill','edge',[(-.017,-.256),(-.004,-.199),(.005,-.152),
         (.002,-.136),(-.011,-.129),(-.038,-.134),(-.069,-.19),(-.053,-.241)],.24),
        ('Inlet threshold','vent',[(-.006,-.223),(.007,-.173),(.006,-.145),
                                       (.001,-.137),(-.006,-.139)],.211),
        ('Inlet lens seat','edge',[(.000,-.144),(-.004,-.129),
                                  (-.027,-.128),(-.033,-.145)],.193),
        ('Inlet status','dimcyan',[(-.009,-.135),(-.012,-.126),(-.016,-.125),
                                   (-.020,-.128),(-.021,-.134)],.154)]:
        body.sweep(name, mat,
            [[(sign*(1.15+u),h+d,z+dz-.036*u/.256) for d,z in cross]
             for u,h,dz in sections_sill if abs(u)<span])
    body.sweep('Cooling manifold','edge',[section(*row) for row in
               [(-.49,.291,.852,.497),(-.835,.34,.879,.465),(-1.27,.376,.89,.44),
                (-1.585,.37,.882,.421),(-2.048,.349,.866,.46)]])
    cowl=[(-2.087,.362,.887),(-1.79,.385,.915),(-1.321,.407,.943),
          (-.895,.382,.959),(-.547,.341,.961),(-.231,.275,.942)]
    for a,b in [(-.244,-.753),(-.765,-1.429),(-1.442,-2.064)]:
        rows=[]
        for z in stations(a,b,5):
            w,h=sections(cowl,z)
            rows.append([(sign*(1.15+x*w),h-d,z) for x,d in
                [(-1,.201),(-.991,.134),(-.943,.095),(-.673,.029),(-.602,.013),
                 (-.438,.003),(0,0),(.438,.003),(.602,.013),(.673,.029),
                 (.943,.095),(.991,.134),(1,.201)]])
        body.plate('Upper intake cowl','pearl',rows,.029)
        for u in [-.42,.42]:
            z=b+.056
            w,h=sections(cowl,z)
            body.latch((sign*(1.15+u*w),h-.002,z),(1,0,0),(0,0,1))
    # The edge bearer follows the same stations as the swept skirt.
    # A continuous dark reveal separates the two pressings.
    hem = [(z,*sections(cowl,z)) for a,b in
           [(-.244,-.753),(-.765,-1.429),(-1.442,-2.064)] for z in stations(a,b,5)]
    for side in [-1,1]:
        body.sweep('Shroud rail','edge',
                   [[(sign*(1.15+side*(w+x)),h-d,z) for x,d in
                     [(-.046,.161),(-.011,.18),(-.005,.201),(-.005,.219),
                      (-.033,.239),(-.05,.214)]] for z,w,h in hem])
        body.sweep('Cowling lower return','pearl2',
                   [[(sign*(1.15+side*(w+dx)),h-d,z) for dx,d in
                     [(-.051,.234),(-.019,.211),(-.005,.211),(.003,.221),
                      (-.003,.239),(-.041,.281),(-.102,.343),(-.127,.329)]]
                    for z,w,h in hem])
        body.sweep('Intake cheek','carbon',
                   [[(sign*(1.15+side*w*x),h-d,z) for x,d in
                     [(.92,.137),(.99,.193),(.995,.227),(.944,.264),(.817,.336),(.692,.263)]]
                    for z,w,h in cowl])
    # Leading and trailing edges of the thin foil converge toward the painted cap.
    def foil(t):
        lead=mix(-1.692,-2.38,t)
        trail=mix(-2.421,-2.826,t)
        centre=1.263+.193*t
        chord=lead-trail
        return [(sign*(centre+u*(.044-.025*t)+.045*v),.926+.574*t+v*.01680684,
                 lead-v*chord) for u,v in [(0,0),(.46,.022),(.83,.099),(1,.28),(.82,.593),
                    (.27,.993),(0,1),(-.27,.993),(-.82,.593),(-1,.28),(-.83,.099),(-.46,.022)]]
    body.sweep('Canted stabiliser','pearl',[foil(t) for t in [0,.186,.498,.754,.918]])
    body.sweep('Fin end band','accent',[foil(.918),foil(.99),foil(1)])
    body.sweep('Leading fin guard','carbon',
               [[(sign*(1.263+.193*t+x),.926+.574*t,-1.692-.688*t-d) for x,d in
                 [(0,-.007),(.012,0),(.017,.023),(.0,.033),(-.016,.023),(-.012,.001)]]
                for t in [0,.5,.918]])
    # A bonded metallic saddle fastens to the cold shoulder, with a short
    # cantilever carrying the foot of the fin above the hot aft petals.
    seat=[(-1.458,.077,.019,.951),(-1.592,.092,.088,.973),
          (-1.78,.121,.117,.983),(-1.943,.137,.123,.974),
          (-2.060,.153,.113,.963),(-2.195,.162,.101,.959),
          (-2.39,.173,.077,.956),(-2.483,.174,.038,.947)]
    body.sweep('Stabiliser shoe','pearl2',
               [[(sign*(1.15+u+x*w),h-d,z) for x,d in
                 [(-1,.053),(-.971,.027),(-.61,.005),(-.39,.003),(.31,0),
                  (.573,.003),(.931,.03),(1,.051),(.98,.061),(-.95,.061)]]
                for z,u,w,h in seat[:5]])
    body.sweep('Stabiliser ferrule','darkmetal',
               [[(sign*(1.15+u+x*w),h-d,z) for x,d in
                 [(-1,.053),(-.971,.027),(-.61,.005),(-.39,.003),(.31,0),
                  (.573,.003),(.931,.03),(1,.051),(.98,.065),(-.95,.065)]]
                for z,u,w,h in [(-2.069,.153,.111,.963),*seat[5:]]])
    body.sweep('Saddle strap','metal',
               [[(sign*(1.15+u+x*w),h-d,z) for x,d in
                 [(-1,.073),(-.965,.030),(-.61,.004),(.61,.003),(.965,.030),(1,.073)]]
                for z,u,w,h in [(-2.285,.167,.09,.961),(-2.303,.169,.091,.965),
                                 (-2.338,.172,.091,.963),(-2.361,.172,.084,.959)]])
    body.sweep('Stabiliser bed','carbon',
               [[(sign*(1.15+u+x*w),h-d,z) for x,d in
                 [(-1,.07),(-.975,.05),(-.819,.043),(.932,.042),(.987,.065),(.80,d1),(-.86,d1)]]
                for z,u,w,h in seat for d1 in [.109 if z<-2.08 else .122]])
    body.sweep('Stabiliser bonding strip','darkmetal',
               [[(sign*(1.15+u+x*w),h-d,z) for x,d in
                 [(-.56,.025),(-.46,-.001),(-.29,-.006),(.34,-.004),(.50,.014),(.46,.027)]]
                for z,u,w,h in seat[1:-1]])
    for z,u,w,h in [seat[2],seat[4]]:
        body.latch((sign*(1.15+u-.77*w),h-.018,z),(1,.5*sign,0),(0,0,1))
    # Diagonal braces tie the cold casing to the main tub below the tail.
    for z in [-1.49,-1.77]:
        body.sweep('Aft diagonal','darkmetal',
                   [[(sign*x,y+v,z+u-.218*x) for u,v in [(-.071,-.041),(-.072,.039),
                     (-.053,.056),(.066,.056),(.086,.025),(.069,-.041)]]
                    for x,y in [(.21,.306),(.392,.317),(.685,.389),(.933,.42)]])


def tail(body):
    # A narrow heat outlet between the wing roots runs into a graphite tail.
    body.sweep('Spine collar','carbon',
               [[(u*w,h-d,z) for u,d in [(-1,.163),(-.937,.082),(-.529,.008),
                 (0,0),(.529,.008),(.937,.082),(1,.163),(.59,.215),(-.59,.215)]]
                for z,w,h in [(-.677,.273,.591),(-.932,.338,.659),(-1.127,.328,.590),
                 (-1.832,.249,.465),(-2.34,.193,.432),(-2.65,.127,.393),(-2.78,.095,.358)]])
    for sign in [-1,1]:
        body.sweep('Heat exchanger cheek','pearl2',
                   [[(sign*(.142+x*w),y-d,z) for x,d in [(0,.095),(0,.006),
                     (.11,.001),(.44,.006),(.95,.088),(.78,.141)]]
                    for z,w,y in [(-.966,.194,.655),(-1.208,.193,.662),
                         (-1.69,.134,.59),(-1.887,.119,.547),(-2.203,.055,.503)]])
    slope = [(-1.967,.539),(-1.887,.547),(-1.69,.59),
             (-1.208,.662),(-1.07,.659),(-.974,.655)]
    def slot(x,z,d):
        return (x,sections(slope,z)[0]+d,z)
    def rim(name,mat,rows):
        rings=[]
        for w,f,b,h in rows:
            loop = [(.098,f),(w-.009,f-.017),(w,f-.037),(w,-1.227),
                    (w,-1.49),(w,-1.7),(w,b+.059),(w-.01,b+.018),(.096,b)]
            rings.append([slot(x,z,h) for x,z in loop+[(-x,z) for x,z in reversed(loop)]])
        body.sweep(name,mat,rings,cyclic=True)
    rim('Spine extractor frame','pearl2',
        [(.168,-1.005,-1.946,-.055),(.159,-1.028,-1.929,.002),
         (.144,-1.046,-1.914,.013),(.126,-1.065,-1.894,.011),
         (.118,-1.077,-1.886,-.004),(.121,-1.077,-1.886,-.035)])
    rim('Recessed vent tray','edge',
        [(.132,-1.072,-1.891,-.027),(.119,-1.083,-1.877,-.011),
         (.111,-1.093,-1.863,-.024),(.105,-1.096,-1.851,-.093)])
    for k in range(7):
        z=-1.151-.103*k
        body.sweep('Spine radiator vane','darkmetal',
                   [[slot(x,z+u-.013*(1-(x/.119)**2),d)
                     for u,d in [(-.046,-.054),(-.014,-.025),(.012,-.013),
                         (.029,-.013),(.033,-.023),(.016,-.028),(-.034,-.062)]]
                    for x in (-.121,-.067,0,.067,.121)])
    body.sweep('Tail shroud','edge',
               [[(u*w,h-d,z) for u,d in [(-1,.099),(-.735,.012),(0,0),(.735,.012),
                    (1,.099),(.88,.131),(-.88,.131)]]
                for z,w,h in [(-1.904,.144,.557),(-2.16,.201,.524),(-2.338,.220,.495),
                 (-2.672,.17,.444),(-2.855,.134,.403),(-2.901,.097,.365)]])
    body.sweep('Tail shoulder gasket','carbon',[
        [(x*w,y-h,z) for x,h in [(-1,.082),(-.93,.059),(-.82,.052),
          (.82,.052),(.93,.059),(1,.082),(.867,.114),(-.867,.114)]]
        for z,w,y in [(-1.913,.149,.566),(-2.105,.178,.552),(-2.294,.217,.531),
                      (-2.472,.205,.505),(-2.695,.171,.465),(-2.783,.154,.448)]])
    body.sweep('Tail fairing','pearl2',
               [[(w*u,h-d,z) for u,d in [(-1,.078),(-.925,.043),(-.79,.019),(-.57,.006),
                  (0,0),(.57,.006),(.79,.019),(.925,.043),(1,.078),(.74,.09),(-.74,.09)]]
                for z,w,h in [(-1.925,.15,.565),(-2.105,.178,.552),(-2.294,.217,.531),
                     (-2.472,.205,.505),(-2.695,.171,.465),(-2.748,.156,.453)]])
    body.sweep('Tail light housing','darkmetal',
               [[(w*u,h-d,z) for u,d in [(-1,.1),(-.94,.052),(-.65,.014),(0,0),(.65,.014),
                      (.94,.052),(1,.1),(.86,.174),(.56,.2),(-.56,.2),(-.86,.174)]]
                for z,w,h in [(-2.755,.155,.451),(-2.835,.135,.422),(-2.866,.132,.414),(-2.895,.117,.386),
                              (-2.909,.096,.352)]])
    body.sweep('Keel cap','darkmetal',
               [[(x*w,y,z) for x,y in [(-1,.281),(-.86,.332),(-.62,.354),
                 (.62,.354),(.86,.332),(1,.281),(.72,.185),(-.72,.185)]]
                for z,w in [(-2.802,.128),(-2.89,.114),(-2.927,.082)]],.008)
    body.sweep('Tail lamp bezel','metal',
               [[(x*w,.293+y*h,z) for x,y in [(-1,.36),(-.84,1),(.84,1),(1,.36),
                    (1,-.36),(.84,-1),(-.84,-1),(-1,-.36)]]
                for z,w,h in [(-2.918,.079,.026),(-2.931,.078,.024),(-2.936,.073,.021),
                              (-2.936,.069,.014),(-2.927,.068,.013)]],cyclic=True)
    body.sweep('Tail status slit','dimcyan',
               [[(x,y,z) for y,z in [(.284,-2.931),(.302,-2.931),(.302,-2.901),(.284,-2.901)]]
                for x in [-.064,.064]])


def build_airframe(mesh):
    body=Body(mesh)
    hull(body)
    cockpit(body)
    tail(body)
    for sign in (-1,1):
        crescent(body,sign)
        nacelle(body,sign)
