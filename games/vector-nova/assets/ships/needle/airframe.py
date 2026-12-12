"""Needle 10. Stations run from the single prow to the central drive in game metres."""
from math import cos, sin, pi, sqrt
from mathutils import Vector


def mix(a, b, t):
    return a + (b - a) * t


def steps(start, end, n):
    return [mix(start, end, i / n) for i in range(n + 1)]


def section(table, z):
    """Interpolate the cross section, with tangents weighted by axial distance."""
    for i, (a, b) in enumerate(zip(table, table[1:])):
        if z < b[0] and i < len(table) - 2:
            continue
        lead, tail = table[max(0, i - 1)], table[min(len(table) - 1, i + 2)]
        dz = b[0] - a[0]
        t = min(1, max(0, (z - a[0]) / dz))
        out = []
        for j in range(1, len(a)):
            slope_a = (b[j] - lead[j]) / (b[0] - lead[0])
            slope_b = (tail[j] - a[j]) / (tail[0] - a[0])
            out.append(mix(a[j], b[j], t*t*(3-2*t))
                       + t*(1-t)*dz*mix(slope_a, -slope_b, t))
        return out


# Z, axial socket, outboard chine, crown, depth at the chine, belly.
# The cockpit and drive wells sit inside a continuous folded shoulder.
HULL = [
    (3.50, .009, .023, .237, .026, .158),
    (3.20, .024, .102, .304, .049, .133),
    (2.70, .052, .231, .401, .071, .110),
    (2.13, .104, .381, .517, .091, .092),
    (1.72, .171, .484, .596, .116, .081),
    (1.19, .310, .620, .660, .151, .080),
    (.62, .420, .779, .710, .169, .082),
    (.15, .453, .970, .760, .185, .086),
    (-.56, .462, 1.134, .791, .185, .096),
    (-1.115, .464, 1.101, .809, .192, .109),
    (-1.78, .508, .996, .846, .212, .122),
    (-2.13, .562, .849, .880, .239, .124),
    (-2.38, .589, .683, .902, .275, .132),
]


def deck(sign, u, z, rise=0):
    """Soft crown, steep outer shoulder and returned edge."""
    inner, outer, y, depth, _ = section(HULL, z)
    roll = (.053 * (u-.48)**2 + .040 * (1-u)**6
            + .25 * (u - .74 + sqrt((u-.74)**2 + .0012))
            + .08 * u**19)
    return (sign * mix(inner, outer, u), y - depth * 3.23 * roll + rise, z)


def build_airframe(mesh):
    def loft(name, mat, spans, bevel=0, smooth=True, loop=False):
        stride = len(spans[0])
        assert all(len(ring) == stride for ring in spans)
        size = len(spans) * stride
        faces = []
        for k in range(len(spans) - 1 + int(loop)):
            for i in range(stride):
                a = k * stride + i
                b = k * stride + (i + 1) % stride
                faces.append((a, b, (b + stride) % size, (a + stride) % size))
        if not loop:
            faces += [tuple(reversed(range(stride))), tuple(range(size - stride, size))]
        return mesh(name, [p for ring in spans for p in ring], faces, mat, bevel, smooth)

    def line(name, mat, a, b, width, height, bevel=0):
        axis = (Vector(b) - Vector(a)).normalized()
        right = Vector((0, 1, 0)).cross(axis).normalized()
        up = axis.cross(right)
        loft(name, mat, [[Vector(p) + right * (i*width/2) + up * (j*height/2)
                          for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]]
                         for p in [a, b]], bevel, False)

    def fastener(point, along, across, radius=.016):
        """Captive heads normal to the receiving panel, with an inset socket."""
        p = Vector(point)
        a = (Vector(along)-p).normalized()
        n = a.cross(Vector(across)-p).normalized()
        if n.y < 0:
            n.negate()
        b = n.cross(a)
        loop = [a*cos(i*pi/3) + b*sin(i*pi/3) for i in range(6)]
        for mat, rings in [('edge', [(1,-.004), (1,.002), (.82,.003)]),
                           ('metal', [(.74,.001), (.74,.004), (.35,.004), (.3,.002)])]:
            loft('Recessed quarter turn', mat, [[p+n*h+d*radius*r for d in loop]
                                                for r,h in rings], smooth=False)

    # An undercut carbon tub supports the nose and the overhanging air ducts.
    tub = []
    for z, inner, outer, height, depth, belly in HULL:
        if z == 3.50:
            z = 3.405
        tip = min(1, (3.6-z) / 1.3)
        crown = height - depth * (1.52 if z < 1.72 else 1.09)
        half = [(outer*.43, crown), (outer*.82, crown-.018*tip),
                (outer*.91, height-depth-.035*tip), (outer*.96, height-depth-.084*tip),
                (outer*.84, belly+.067*tip), (outer*.61, belly+.014*tip),
                (outer*.35, belly)]
        tub.append([(x,y,z) for x,y in half] + [(-x,y,z) for x,y in reversed(half)])
    loft('Full spear monocoque', 'carbon', tub)

    # Longitudinal panel breaks are swept back with the local airfoil.
    def joint(i, u):
        return [3.334-.027*u, 2.607-.147*u, 1.807-.192*u, .955-.208*u,
                .135-.159*u, -.614-.172*u, -1.291-.163*u,
                -1.800-.154*u, -2.053-.096*u][i]

    rails = [0, .06, .162, .304, .51, .695, .748, .835, .926, .971, 1]
    for s in (-1, 1):
        def foil(u, z, h=0):
            return deck(s, u, z, h)

        def panel(name, first, last, rails, count, mat='pearl'):
            spans = []
            for t in steps(0, 1, count):
                row = []
                for u in rails:
                    z = mix(joint(first, u)-.004, joint(last, u)+.004, t)
                    row.append(foil(u, z))
                x, y, z = row[-1]
                _, _, _, depth, _ = section(HULL, z)
                if rails[-1] == 1:
                    row += [(x-s*depth*.063, y-depth*.230, z),
                            (x-s*depth*.162, y-depth*.351, z)]
                base = []
                for u in reversed(rails):
                    if rails[-1] == 1:
                        u = u - .124 * u**4
                    z = mix(joint(first, u)-.004, joint(last, u)+.004, t)
                    base.append(foil(u, z, -.72*depth))
                spans.append(row + base)
            loft(name, mat, spans, .0045 if first else .0018)

        for i, name in enumerate(['Spear porcelain cap', 'Prow service panel',
                                  'Cheek plate', 'Forward shoulder']):
            panel(name, i, i+1, rails, 4)
        panel('Inner intake carrier', 4, 5, rails[:4], 4)
        panel('Outboard intake knuckle', 4, 5, rails[6:], 4)
        panel('Race identification panel', 5, 6, rails, 4)
        panel('Tail pivot cowl', 6, 7, rails, 4)
        panel('Aft shoulder taper', 7, 8, rails, 4)

        # The opening is built between fitted skins. Its metal lip turns in
        # to meet the dark duct walls and a recessed row of rolled vanes.
        def intake(u, v, h):
            u = mix(.304, .748, u)
            return foil(u, mix(joint(4, u), joint(5, u), v), h)

        def rim(name, mat, profile):
            rings = []
            for du, dv, h in profile:
                border = [(du+.082,dv), (.5,dv), (1-du-.082,dv),
                          (1-du,dv+.038), (1-du,.35), (1-du,.69),
                          (1-du,.962-dv), (.918-du,1-dv), (.5,1-dv),
                          (du+.082,1-dv), (du,.962-dv), (du,.69),
                          (du,.35), (du,dv+.038)]
                rings.append([intake(a,b,h) for a,b in border])
            loft(name, mat, rings, loop=True)

        rim('Intake bellmouth', 'pearl',
            [(-.062,-.027,-.036),(-.041,-.016,-.005),(-.009,-.004,.011),
             (.042,.015,.018),(.084,.027,.012),(.106,.039,-.003),
             (.103,.039,-.035),(.011,.017,-.066)])
        rim('Air trumpet', 'carbon',
            [(.084,.026,-.021), (.107,.041,-.013), (.136,.048,-.026),
             (.165,.071,-.129), (.027,.014,-.156)])
        floor = [(0,0), (1,0), (1,1), (0,1)]
        loft('Intake dark well', 'vent', [[intake(u,v,h) for u,v in floor]
                                          for h in (-.131,-.157)])
        for i in range(6):
            v = .155 + i*.137
            rows, lip = [],[]
            for u in [.09,.274,.5,.726,.91]:
                bow = sin(pi*u)
                def blade(path):
                    return [intake(u,v+dv-.055*bow,h+.017*bow) for dv,h in path]
                rows.append(blade([(-.039,-.078),(-.033,-.055),(-.017,-.047),
                                   (.011,-.043),(.041,-.052),(.089,-.121),
                                   (.078,-.132),(.009,-.066)]))
                lip.append(blade([(-.036,-.063),(-.029,-.051),(-.009,-.043),
                                  (.014,-.041),(.005,-.051)]))
            loft('Intake curved vane', 'edge', rows)
            loft('Intake vane nose', 'darkmetal', lip)
        for u,z in [(.65,1.501), (.31,.827), (.789,.096), (.156,-.566),
                    (.79,-.808), (.12,-1.23), (.77,-1.552)]:
            fastener(foil(u,z), foil(u+.01,z), foil(u,z+.01))

    # Narrow replaceable nose ferrule and axial sill. These close the centre
    # of the prow up to the cockpit and support the inner edges of the skins.
    nose = []
    for z in [3.50, 3.491, 3.457, 3.395, 3.338, 3.317, 3.295]:
        _, w, h, d, b = section(HULL, z)
        w *= .94 if z == 3.50 else 1.027
        nose.append([(w*u, mix(b-.003,h+.009,v), z) for u,v in
                     [(-1,.634), (-.942,.815), (-.78,.953), (-.49,.985), (0,1),
                      (.49,.985), (.78,.953), (.942,.815), (1,.634), (.969,.364),
                      (.789,.09), (.42,0), (-.42,0), (-.789,.09), (-.969,.364)]])
    loft('Prow wear cap', 'machined', nose[:5])
    loft('Thermal nose joint', 'darkmetal', nose[4:])
    bridge = []
    for z in [3.36, 3.24, 2.70, 2.31, 2.04, 1.76, 1.628, 1.55, 1.493, 1.42, 1.325, 1.245]:
        x, y, _ = deck(1, 0, z)
        # Return the stiffener under the cowl. The outer lands stay flush
        # with the ceramic skins while the centre clears the windscreen.
        def crown_drop(u):
            return .094*min(1,max(0,(1.57-z-.23*abs(u)**2)/.105))
        bridge.append([(u*x, y+v*min(1,x/.14)-crown_drop(u), z) for u,v in
                       [(-1.17,-.046),(-.92,-.008),(-.58,.006),(0,.013),
                        (.58,.006),(.92,-.008),(1.17,-.046),(.78,-.121),(-.78,-.121)]])
    loft('Axial nose stiffener', 'carbon', bridge)
    for s in (-1,1):
        rows = []
        border = []
        for z in [3.211, 3.155, 3.025, 2.716, 2.391, 2.071, 1.844, 1.741]:
            x,y,_ = deck(s,1,z)
            d = section(HULL,z)[3]
            r = min(1, (3.218-z)/.073, (z-1.716)/.129)
            rows.append([(x+s*u*d, y+d*(r*v-.723), z) for u,v in
                         [(-.138,.137),(-.022,.137),(.004,.087),(.003,-.095),(-.132,-.137)]])
            border.append([(x+s*u*d, y+d*(r*v-.723), z) for u,v in
                           [(-.318,.228),(-.008,.201),(-.018,.152),(-.018,-.134),
                            (-.009,-.203),(-.318,-.218)]])
        loft('Prow inlay recess', 'darkmetal', border)
        loft('Lower prow pinstripe', 'accent', rows)

    # The clear shell is a single outward-facing surface, with the seals and
    # transverse bows generated at the very same station parameters.
    canopy = [
        (1.559,.016,.574,.018), (1.478,.109,.584,.071),
        (1.235,.231,.601,.153), (.925,.310,.608,.225),
        (.504,.359,.620,.290), (.075,.378,.632,.311),
        (-.343,.361,.659,.260), (-.688,.311,.689,.194),
        (-.925,.236,.726,.117), (-1.070,.154,.756,.048)
    ]
    def glazing(u, z, h=0):
        w, sill, rise = section(canopy,z)
        return w*sin(pi*u/2), sill+rise*max(0,cos(pi*u/2))**.846+h, z

    zs = [z for a,b in zip(canopy,canopy[1:]) for z in steps(a[0],b[0],3)[:-1]]
    zs.append(canopy[-1][0])
    us = steps(-1,1,20)
    n = len(us)
    mesh('Low smoked flight canopy', [glazing(u,z) for z in zs for u in us],
         [(j,j+1,j+1+n,j+n) for i in range(len(zs)-1)
          for j in range(n*i,n*i+n-1)], 'glass', smooth=True)
    # A curled rubber shoe cups the rounded leading tip of the glazing.
    # Roll it down into the main channel as the cockpit opens up.
    shoe = []
    for z in [1.598,1.582,1.568]+zs[:9]:
        w,sill,_ = section(canopy,z)
        h = sill + .034 - .015*max(0,(1.396-z)/.37)
        w += .012
        if z>1.559:
            w *= 1-(z-1.559)*19
            h -= (z-1.559)*.64
        shoe.append([(w*u,h+dy,z) for u,dy in [
            (-1.11,-.059),(-1.07,-.011),(-1,-.002),(-.91,0),
            (-.82,-.011),(-.70,-.021),(0,-.018),(.70,-.021),
            (.82,-.011),(.91,0),(1,-.002),(1.07,-.011),(1.11,-.059),
            (.89,-.124),(-.89,-.124)]])
    loft('Windscreen bedding','vent',shoe)
    for s in (-1, 1):
        seat = []
        seal = []
        rail = []
        for z in zs:
            w, sill, rise = section(canopy,z)
            x, y, _ = deck(1,0,z)
            dx = x - w
            setback = .067*max(0,1-(1.56-z)/.141)
            seat.append([(s*u,v,z) for u,v in
                         [(w-.006,sill-setback), (w+.015,sill+.014-setback),
                          (w+.017+.30*dx, mix(sill,y,.34)+.018-setback),
                          (x-.005,y-.003), (x+.019,y-.073),
                          (x-.014,.422), (.758*w,.446), (w-.034,sill-.071)]])
            seal.append([(s*(w+u),sill+h-setback,z) for u,h in
                         [(-.016,-.009),(-.006,.020),(.011,.017),
                          (.018,.004),(.007,-.021)]])
            rail.append([(s*(w+u),sill+h-setback,z) for u,h in
                         [(.012,.016),(.015,.023),(.024,.021),(.028,.010),(.021,.003)]])
        loft('Composite flight tub', 'edge', seat)
        loft('Canopy perimeter gasket', 'vent', seal)
        loft('Polished canopy channel', 'machined', rail)
        for z in [.81,.039,-.477]:
            w,y,_ = section(canopy,z)
            line('Latch shoe','metal',(s*(w+.031),y+.021,z+.043),
                 (s*(w+.031),y+.025,z-.038), .042, .028, .006)
    for station, sweep in [(1.188,.14),(-.509,.206),(-.798,.102)]:
        loft('Flush cockpit hoop', 'carbon', [
            [glazing(u,station-sweep*u*u+dz,h) for dz,h in
             [(-.023,-.014),(-.015,.006),(.013,.007),(.024,-.002),(.021,-.020)]]
            for u in us])
    for s in (-1,1):
        loft('Windshield edge tape','edge',[
            [glazing(s*(.744+u),z,h) for u,h in
             [(-.022,-.005),(-.021,.004),(.011,.004),(.024,-.011)]]
            for z in zs[1:]])
    # A matte tray isolates the glazing from polished structural surfaces.
    # Wrap the sides up behind the harness and below the edge of each console.
    well = []
    for z,floor in [(1.552,.585),(1.49,.612),(1.426,.623),(1.275,.64),(1.063,.644),
                    (.868,.635),(.698,.611),(.571,.522),(.328,.495),
                    (.069,.485),(-.205,.516),(-.408,.596),(-.54,.714),
                    (-.717,.752),(-.953,.734)]:
        w,sill,_ = section(canopy,z)
        well.append([(u*w,y,z) for u,y in [
            (-1,sill),(-.9,sill-.016),(-.64,floor-.014),(0,floor),
            (.64,floor-.014),(.9,sill-.016),(1,sill),(.978,.399),(-.978,.399)]])
    loft('Anti-glare cockpit well','vent',well)
    # Reclined driver's shell, rolled side pads and shoulder harness.
    loft('Reclining seat shell', 'edge', [
        [(w*u, h+v, z) for u,v in [(-1,.059),(-.96,.091),(-.77,.085),(-.6,.024),
         (0,.021),(.6,.024),(.77,.085),(.96,.091),(1,.059),(.78,-.049),(-.78,-.049)]]
        for z,w,h in [(.311,.181,.517),(.045,.212,.500),(-.279,.209,.596),
                      (-.416,.183,.707),(-.510,.142,.748)]])
    loft('Head restraint pad','carbon', [
        [(w*u,h+v,z) for u,v in [(-1,.032),(-.77,.075),(.77,.075),(1,.032),
                                   (.84,-.046),(-.84,-.046)]]
        for z,w,h in [(-.39,.094,.756),(-.432,.125,.773),(-.505,.123,.774),(-.575,.094,.741)]])
    for s in (-1,1):
        loft('Violet shoulder harness','accent', [
            [(s*(x+u),h+v,z) for u,v in [(-.022,-.012),(-.021,.012),(.022,.012),(.022,-.012)]]
            for z,x,h in [(.060,.073,.531),(-.164,.092,.598),(-.329,.097,.689),
                          (-.383,.094,.771),(-.454,.094,.780)]])
        loft('Auxiliary side switch panel','edge', [
            [(s*(x+u),h+v,z) for u,v in [(-.044,-.044),(-.041,.002),(.024,.018),
                                          (.055,.001),(.043,-.055)]]
            for z,x,h in [(.64,.246,.578),(.398,.262,.589),(-.02,.27,.579),(-.31,.225,.553)]])
        line('Cockpit trace light','dimcyan',(s*.26,.604,.222),(s*.26,.604,.412),.009,.005)
        line('Yoke grip','carbon',(s*.12,.567,.394),(s*.148,.688,.451),.04,.045,.007)
        line('Yoke hub','darkmetal',(s*.124,.591,.41),(0,.596,.543),.057,.041,.006)
    loft('Scalloped instrument hood','edge', [
        [(u*w,h+v,z) for u,v in [(-1,-.052),(-.78,.01),(-.52,.038),(.52,.038),
                                  (.78,.01),(1,-.052),(.88,-.115),(-.88,-.115)]]
        for z,w,h in [(1.012,.159,.596),(.853,.193,.647),(.683,.209,.666),
                      (.632,.206,.657)]], .006)
    for i in range(11):
        x=(i-5)*.017
        line('Rev indicator','dimcyan' if i < 7 else 'accent',(x-.006,.671,.631),
             (x+.006,.671,.631), .012,.009)
    line('Yoke display','dimcyan',(-.053,.635,.63),(.053,.635,.63),.012,.006)

    # The single drive sits beneath a shallow spine. The radiator relief is
    # deepest forward of the drive body and narrows toward the collar.
    spine = [(-.77,.287,.861), (-1.047,.403,.886), (-1.431,.465,1.011),
             (-1.773,.547,1.130), (-2.071,.597,1.172),
             (-2.377,.617,1.201), (-2.596,.613,1.189)]
    def crown(u, z, lift=0):
        w,h = section(spine,z)
        q = abs(u)
        # Transition the arch onto the clipped octagon of the engine. Keep
        # the two angled flats clear of the drive's rising corner.
        t = max(0, min(1, (-z-1.83)/.623))
        t = t*t*(3-2*t)
        arch = .052*q*q+.331*(q-.56+sqrt((q-.56)**2+.0024))
        flat = .013*q*q+.269*(q-.569+sqrt((q-.569)**2+.001))
        return u*(w+.026*t), h+lift-mix(arch,flat,t), z

    def dorsal(name, mat, rails, start, end, count):
        rings = []
        for z in steps(start,end,count):
            points = [crown(u,z) for u in rails]
            rings.append(points + [(u*section(spine,z)[0],.571,z) for u in
                                  [rails[-1], rails[0]]])
        loft(name,mat,rings,.007)

    upper = [0,.24,.387,.542,.612,.848,.959,1]
    hull = [-u for u in upper[:0:-1]] + upper
    # Register the front rim of the spine on the last canopy hoop instead
    # of clipping a flat dorsal panel through the curved rear glass.
    sockets = []
    for t in (0,.07,.25,.54,.81,1):
        row = []
        for u in hull:
            z = -.798-.102*u*u
            x,y,_ = glazing(u,z,.001)
            a,b,c = crown(u,-1.198)
            row.append((mix(x,a,t),mix(y,b,t)+.019*sin(pi*t),mix(z,c,t)))
        sockets.append(row+[(row[-1][0],.562,row[-1][2]),(row[0][0],.562,row[0][2])])
    loft('Canopy tail socket','carbon',sockets)
    dorsal('Dorsal arch','pearl2',hull,-1.207,-1.489,3)
    for s in (-1,1):
        dorsal('Dorsal inlet runner','pearl2',[s*u for u in upper[2:]],-1.5,-2.265,6)
    dorsal('Compression shoulder','pearl2',hull,-2.277,-2.523,4)
    loft('Compressor collar','darkmetal',[
        [crown(u,z,h) for u in hull]+[(s*.609,.678,z) for s in (1,-1)]
        for z,h in [(-2.516,-.015),(-2.537,-.004),(-2.566,-.006),(-2.589,-.019)]])
    def radiator(u,v,h):
        return crown(.387*u, -1.492-.78*v, h)
    loft('Recessed carbon heat sink', 'vent', [
        [radiator(u,v,h) for u,h in [(-1.08,-.169),(-1.08,-.012),(-.90,-.012),
         (-.815,-.132),(.815,-.132),(.90,-.012),(1.08,-.012),(1.08,-.169)]]
        for v in steps(0,1,8)])

    # The aperture is bounded by a continuous rolled flange. The flaps rise
    # from the plenum and return down behind their trailing edges.
    bezels = []
    for du,dv,h in [(-.049,-.022,-.022),(-.043,-.019,.009),(-.008,-.008,.018),
                    (.076,.029,.013),(.132,.049,-.004),(.149,.051,-.073)]:
        width = 1-du
        outline = [(-width+.18,dv),(0,dv),(width-.18,dv),(width,dv+.047),
                   (width,.35),(width,.65),(width,.953-dv),(width-.18,1-dv),
                   (0,1-dv),(-width+.18,1-dv),(-width,.953-dv),(-width,.65),
                   (-width,.35),(-width,dv+.047)]
        bezels.append([radiator(u,v,h) for u,v in outline])
    loft('Dorsal radiator return flange','darkmetal',bezels,loop=True)
    for i in range(6):
        v = .108 + .133*i
        loft('Dorsal radiator flap', 'edge', [
            [radiator(u,v+.061*u*u+dv,h+.022*(1-u*u)) for dv,h in
             [(-.054,-.098),(-.024,-.047),(.005,-.032),(.038,-.029),(.064,-.043),
              (.075,-.069),(.032,-.052),(.004,-.053),(-.038,-.103)]]
            for u in (-.914,-.72,-.41,0,.41,.72,.914)])
        loft('Radiator folded nose', 'metal', [
            [radiator(u,v+.061*u*u+dv,h+.022*(1-u*u)) for dv,h in
             [(-.005,-.039),(.012,-.028),(.021,-.027),(.022,-.035)]]
            for u in (-.904,-.72,-.41,0,.41,.72,.904)])
    for s in (-1,1):
        for z in (-1.43,-1.66,-2.206,-2.489):
            fastener(crown(s*.68,z),crown(s*.69,z),crown(s*.68,z+.017))

    # Joint covers taper into the metal nozzle carrier and brace the wing.
    # The ceramic return stops before the inner and outer rails converge.
    for s in (-1,1):
        # Index the nozzle socket on the deck seam to preserve the highlight
        # all the way to the return. A narrow polished band clamps the socket.
        def socket(t, rise):
            ring = []
            for u in rails:
                z = mix(joint(8,u), -2.389-.036*u, t)
                x,y,_ = deck(s,u,z,rise)
                x += s*u**8*rise
                ring.append((x,y-.049*t**2,z))
            ring.extend([(x-s*.006,y-.049,z),(x-s*.021,y-.101,z),
                         (x-s*.089,.590-rise,z),(s*.531,.616,z+.018),
                         (s*.505,.734,z+.034)])
            return ring
        loft('Aft bridge casting','darkmetal',[
            socket(t,h) for t,h in [(-.027,-.019),(.054,-.009),(.403,-.005),
                                    (.789,-.002),(1,0)]])
        loft('Aft service collar','machined',[
            socket(t,h) for t,h in [(.018,-.006),(.042,.006),(.198,.006),(.226,-.009)]])
        loft('Wing torsion joint','carbon',[
            [(s*(x+u*w),h+v,z) for u,v in [(-1,-.168),(-1,.042),(-.796,.097),
              (.357,.051),(.88,-.025),(.95,-.084),(.767,-.143),(.213,-.177)]]
            for z,x,w,h in [(-1.319,.901,.150,.494),(-1.654,.911,.177,.512),
                            (-1.862,.877,.207,.503),(-2.041,.853,.207,.472),
                            (-2.228,.731,.177,.456),(-2.317,.675,.113,.451)]])
        loft('Pressure bulkhead','carbon',[
            [(s*(x+u*w),h+v,z) for u,v in
             [(-1,-.120),(-.785,.015),(-.103,.017),(.935,-.018),(1,-.117),
              (.983,-.225),(-.788,-.239)]]
            for z,x,w,h in [(-.779,.397,.067,.754),(-.971,.366,.114,.775),
                             (-1.114,.372,.119,.792),(-1.331,.395,.104,.798),
                             (-1.63,.439,.11,.801)]])

    # Compact hollow side exchangers remain visible below the ceramic chine.
    for s in (-1,1):
        def side_bay(u,v,dx=0):
            z = mix(.486,-1.365,v) - .186*u
            _,w,h,d,_ = section(HULL,z)
            x = w*(.925+.059*u)+dx
            return s*x, mix(.237,h-d*1.395,u), z

        loft('Heat exchanger housing','vent',[
            [side_bay(u,v,offset) for u,offset in
             [(0,-.127),(0,.016),(.076,.025),(.128,.004),(.896,.004),
              (.951,.018),(1,.018),(1,-.127)]]
            for v in steps(0,1,9)])
        for i in range(11):
            v = .064+.072*i
            loft('Heat exchanger vane','darkmetal',[
                [side_bay(u,v+dv,dx) for dv,dx in
                 [(-.023,-.019),(-.018,.024),(-.009,.031),(.001,.029),(.027,-.012)]]
                for u in (.063,.54,.931)])
        for a,b in [(.008,.048),(.816,.853)]:
            loft('Heat exchanger end cap','darkmetal',[
                [side_bay(u,v,dx-.026*max(0,(u-.812)/.129)) for v,dx in
                 [(a,-.074),(a,.021),(a+.009,.038),(b,.036),(b+.01,.017),(b,-.063)]]
                for u in (-.041,.354,.719,.88,.941)],.004)
        loft('Sill reinforcement','darkmetal',[
            [side_bay(u,v,dx) for u,dx in
             [(-.171,-.116),(-.144,.005),(-.058,.026),(.032,.019),(.034,-.124)]]
            for v in steps(-.051,1.016,12)])
        loft('Exchanger header','carbon',[
            [side_bay(u,v,dx) for u,dx in
             [(.931,-.054),(.935,.032),(.968,.034),(1.046,.020),(1.101,-.006),
              (1.166,-.101)]]
            for v in steps(-.033,.976,14)])
        ribbon = []
        for v in steps(.047,.945,14):
            scale = min(1,(v-.039)*17,(.956-v)*17)
            ribbon.append([side_bay(.992+u*scale,v,dx) for u,dx in
                           [(-.042,.011),(-.035,.039),(.039,.031),(.044,.006)]])
        loft('Side intake livery key','accent',ribbon)

        # Swept bronze root blades tuck under the chine and bear against the
        # front exchanger pillar. The separate cap closes the canard socket.
        loft('Canard seating collar','pearl2', [
            [(s*(x+u*w),h+v,z) for u,v in [(-1,-.012),(-.15,.006),(.74,.014),
                (1,-.021),(.923,-.092),(.445,-.13),(-1,-.121)]]
            for z,x,w,h in [(1.33,.503,.046,.541),(1.137,.572,.056,.544),
                            (.81,.672,.060,.562),(.591,.739,.064,.577),
                            (.364,.812,.091,.587),(.299,.832,.081,.573),(.228,.873,.047,.549)]],.004)
        # Swept tips use the same wing section as their roots, with a rolled
        # leading edge, sharpened trailing edge and a light negative dihedral.
        def wing(x, u, v, forward=False):
            if forward:
                t = (x-.498)/.768
                nose = mix(1.183,.294,t)
                tail = mix(.513,.121,t)
                centre = .398-.091*t
                thickness = .053-.033*t
            else:
                t = (x-.766)/(2.0418426-.766)
                nose = mix(-.712,-2.712,t)
                tail = mix(-1.936,-2.659,(x-.766)/.735) if x<=1.501 else mix(-2.659,-2.815,(x-1.501)/.5408426)
                centre = .436-.165*t+.035*sin(pi*t)
                thickness = .122-.098*t
            camber = .095-.47*u+.34*sin(pi*u)
            return (s*x,centre+thickness*(v+camber),mix(nose,tail,u))

        foil_section = [(0,.21),(.025,.58),(.09,.865),(.158,.969),(.253,1),(.393,.967),
                        (.533,.891),(.713,.649),(.774,.556),(.814,.465),(.932,.287),
                        (.971,.182),(1,.062),(1,-.142),(.776,-.378),
                        (.426,-.693),(.192,-.749),(.043,-.517),(0,-.208)]
        def blade(name, mat, xs, fore=False):
            loft(name,mat,[[wing(x,u,v,fore) for u,v in foil_section] for x in xs])

        blade('Swept tail wing'+str(s),'pearl',[.766,.91,1.086,1.296,1.501,1.702,1.782])
        blade('Violet outboard stripe','accent',[1.782,1.861])
        blade('Tail compression cap','pearl',[1.861,1.977])
        blade('Tail tip shoe','darkmetal',[1.977,2.0418426])
        blade('Forward canard','pearl',[.498,.602,.756,.991,1.158,1.231],True)
        blade('Foreplane end plate','darkmetal',[1.231,1.266],True)
        for forward, interval in [(True,[.574,.629,.771,1.052,1.215]),
                                  (False,[.973,1.074,1.298,1.50,1.708,1.919,1.981])]:
            loft('Carbon leading edge','carbon', [
                [wing(x,u,v,forward) for u,v in
                 [(-.009,-.251),(-.009,.287),(.032,.739),(.096,.919),(.146,1.002),
                  (.154,-.716),(.088,-.668),(.038,-.612)]]
                for x in interval])
            loft('Leading edge flash','accent', [
                [wing(x,u,v,forward) for u,v in
                 [(.043,.737),(.052,.838),(.09,.946),(.101,.939),(.081,.695)]]
                for x in interval])
            loft('Trailing edge seal','edge', [
                [wing(x,u,v,forward) for u,v in
                 [(.773,.569),(.784,.591),(.803,.532),(.811,.383),(.774,.393)]]
                for x in interval])
        # A recessed actuator and a broad blade socket replace the exposed
        # leading spar and carry the fins all the way into the wing.
        # A swept pylon wraps the foreplane pivot and curves down to the
        # bottom of the radiator. Its return becomes the first rounded vane.
        loft('Canard root fairing','darkmetal',[
            [(s*(x+w*u),y+h*t,z) for u,h in
             [(-1,.012),(-.92,.103),(-.42,.141),(.38,.146),(.81,.104),
              (1,.051),(.98,.007),(.734,-.044),(.105,-.083),(-.92,-.083)]]
            for x,w,y,z,t in [(.503,.037,.419,1.221,.38),(.562,.052,.403,1.151,.62),
                               (.603,.079,.395,1.055,.84),
                               (.717,.103,.387,.807,.99),(.782,.114,.383,.584,1.09),
                               (.831,.119,.374,.449,1.17),(.864,.102,.367,.368,1.22),
                               (.884,.051,.366,.293,1.19)]])
        loft('Exchanger leading lip','machined',[
            [side_bay(u,v+dv,dx-inset) for dv,dx in
             [(-.042,-.056),(-.026,.012),(-.014,.043),(.014,.045),(.025,.027),(.028,-.066)]]
            for u,v,inset in [(-.034,.021,0),(.055,.018,0),(.273,.013,0),
                              (.617,-.008,0),(.806,-.003,.018),(.905,.009,.034),
                              (.953,.022,.058)]])
        root = [(-1.393,.999,.054,.522),(-1.654,1.032,.113,.591),
                (-1.896,1.072,.142,.603),(-2.198,1.112,.135,.579),
                (-2.351,1.135,.082,.557),(-2.426,1.142,.055,.524)]
        loft('Stabiliser pivot mount','carbon',[
            [(s*(x+u*w),h+v,z) for u,v in
             [(-1,-.184),(-.914,-.034),(-.61,.012),(.244,.063),
              (.656,.032),(.943,-.022),(1,-.184),(.714,-.224),(-.695,-.224)]]
            for z,x,w,h in root])
        loft('Stabiliser hinge shoe','darkmetal',[
            [(s*(x+w*u),h+v,z) for u,v in
              [(-1,-.081),(-.95,.057),(-.714,.091),(.654,.099),(.971,.064),
               (1,-.081),(.69,-.106),(-.69,-.106)]]
            for z,x,w,h in [(-2.291,1.132,.092,.526),(-2.375,1.139,.092,.534),
                            (-2.425,1.152,.086,.516),(-2.456,1.154,.075,.482),
                            (-2.478,1.152,.071,.463),(-2.493,1.152,.058,.456)]])
        loft('Hinge tail light socket','edge',[
            [(s*(1.152+w*u),.456+h*v,z) for u,v in
             [(-1,.7),(-.714,1),(.714,1),(1,.7),(1,-.7),(.69,-1),(-.69,-1),(-1,-.7)]]
            for z,w,h in [(-2.482,.059,.060),(-2.502,.052,.058),(-2.506,.047,.051)]])
        line('Fin witness mark','dimcyan',(s*1.117,.459,-2.507),(s*1.187,.459,-2.507),.004,.015)

        def fin(t,u,v):
            z = mix(mix(-1.528,-2.361,t),mix(-2.39,-2.81,t),u)
            y = mix(.478,1.48680687,t)+(.028-.045*t)*(.997-u)
            x = 1.025+.244*t+u*(.114-.051*t)+v*(.078-.051*t)
            x += .023*sin(t*pi)*sin(u*pi)
            return (s*x,y,z)

        airfoil = [(0,0),(.035,.551),(.111,.853),(.224,1),(.362,.962),(.511,.80),
                   (.797,.397),(.858,.337),(.973,.195),(.997,.146),(.997,-.146),
                   (.973,-.195),(.858,-.337),(.797,-.397),(.511,-.80),(.362,-.962),
                   (.224,-1),(.111,-.853),(.035,-.551)]
        for name,mat,levels in [('Canted stabiliser','pearl',[0,.144,.33,.65,.921]),
                                ('Tail fin cap','accent',[.921,.991,1])]:
            loft(name,mat,[[fin(t,u,v) for u,v in airfoil] for t in levels])
        for mat, shape, a, b in [
            ('carbon',[(-.012,0),(.031,.612),(.105,.923),(.187,1.011),(.187,-1.011),
                       (.105,-.923),(.031,-.612)],.07,.939),
            ('accent',[(.099,.924),(.112,.975),(.168,1.017),(.171,-1.017),(.112,-.975),
                        (.099,-.924)],.203,.864),
            ('edge',[(.872,.351),(.884,.331),(.884,-.331),(.872,-.351)],.128,.92)]:
            loft('Fin leading edge inlay',mat,[
                [fin(t,u,v) for u,v in shape] for t in steps(a,b,5)])

        # Tapered blade saddles span both sides of the rudder root. They
        # follow the first stations of the moulded fin around its pivot.
        loft('Fin root cuff','darkmetal',[
            [fin(t-drop*u**4,u,v*width) for u,v in airfoil]
            for t,width,drop in [(.079,1.474,.06),(.135,1.29,.07),
                                 (.171,1.18,.072),(.18,1.021,.073)]])
        loft('Tail plane shoulder socket','carbon',[
            [(s*(x+u*w),y+h,z) for u,h in
             [(-1,-.139),(-.98,.055),(-.71,.098),(.281,.094),(.846,.056),
              (1,.021),(.939,-.043),(.314,-.088)]]
            for x,w,y,z in [(.971,.066,.394,-1.101),(1.024,.091,.406,-1.238),
                            (1.081,.117,.417,-1.431),(1.097,.129,.409,-1.646)]])

        # Below the belly the removable skids carry a narrow induction light.
        shoe = [(1.343,.052,.087),(1.261,.09,.055),(.945,.107,.022),
                (-1.186,.109,.022),(-1.566,.095,.039),(-1.756,.055,.071)]
        loft('Induction shoe','darkmetal',[
            [(s*(.30+u*w),h+dy,z) for u,dy in
             [(-.77,.096),(-1,.047),(-.77,.005),(-.58,0),(.58,0),(.84,.01),
              (1,.043),(.81,.095)]]
            for z,w,h in shoe])
        loft('Recessed induction guide','dimcyan',[
            [(s*(.30+u),h,z) for u,h in
             [(-.026,.026),(-.017,.011741666),(.017,.011741666),(.026,.026)]]
            for z in (.941,-1.175)])

        # Ventral thrust runners flank the induction skids. A corrugated
        # floor between them sheds heat in the slipstream.
        loft('Ventral rail', 'darkmetal',[
            [(s*(x+u*w),h+v,z) for u,v in
             [(-.88,.046),(-1,.015),(-.675,-.008),(.239,-.012),(.888,.016),(.74,.062)]]
            for z,x,w,h in [(1.494,.396,.031,.102),(1.239,.428,.051,.091),
                           (.310,.528,.064,.082),(-.43,.595,.073,.094),
                           (-1.33,.563,.065,.103),(-1.743,.459,.044,.117)]])
    for z in steps(.49,-1.31,12):
        y = section(HULL,z)[4]-.015
        loft('Transverse cooling flute','darkmetal', [
            [(x,y+dy,z+dz) for dy,dz in [(.035,.047),(.008,.048),(-.007,.009),
                                        (.016,-.057),(.044,-.063)]]
            for x in (-.191,-.075,.075,.191)])
