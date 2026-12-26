"""Factory 07 service bay. Metres, Z up, service faces toward -Y."""

from math import cos, sin, pi, tau

import bpy
from mathutils import Vector as V
from mathutils.geometry import interpolate_bezier


def _finish(name, rgb, metal, rough, coat=0, glow=0):
    mat = bpy.data.materials.new('Service / ' + name)
    mat.use_nodes = True
    color = tuple(((c / 255 + .055) / 1.055) ** 2.4 for c in bytes.fromhex(rgb)) + (1,)
    mat.diffuse_color = color
    bs = mat.node_tree.nodes['Principled BSDF'].inputs
    bs['Base Color'].default_value = color
    bs['Metallic'].default_value = metal
    bs['Roughness'].default_value = rough
    bs['Coat Weight'].default_value = coat
    if glow:
        bs['Emission Color'].default_value = color
        bs['Emission Strength'].default_value = glow
    return mat


class _Parts:
    """Batch small hardware by assembly and edge radius."""

    def __init__(self, palette):
        self.palette = palette
        self.batches = {}

    def mesh(self, material, vertices, faces, bevel=0, smooth_faces=0):
        points, polygons, surfaces = self.batches.setdefault(bevel, ([], [], []))
        start = len(points)
        points.extend(vertices)
        for i, face in enumerate(faces):
            polygons.append(tuple(start + i for i in face))
            surfaces.append((material, i < smooth_faces))

    def finish(self, name):
        for edge, (points, faces, surfaces) in self.batches.items():
            geo = bpy.data.meshes.new(name)
            geo.from_pydata(points, [], faces)
            slots = {}
            for face, (material, smooth) in zip(geo.polygons, surfaces):
                if material not in slots:
                    slots[material] = len(slots)
                    geo.materials.append(self.palette[material])
                face.material_index = slots[material]
                face.use_smooth = smooth
            geo.update()
            obj = bpy.data.objects.new(name, geo)
            bpy.context.collection.objects.link(obj)
            if edge:
                bevel = obj.modifiers.new('Rolled edge', 'BEVEL')
                bevel.width = edge
                bevel.segments = 2
                bevel.harden_normals = True
        self.batches.clear()

    def plate(self, material, contour, y, depth, bevel=0):
        # Outline runs counterclockwise on the front elevation.
        n = len(contour)
        points = [(x, y + s * depth / 2, z) for s in (-1, 1) for x, z in contour]
        faces = [range(n), reversed(range(n, n * 2))]
        for i in range(n):
            j = (i + 1) % n
            faces.append((i, n + i, n + j, j))
        self.mesh(material, points, faces, bevel)

    def box(self, material, x, y, z, w, d, h, bevel=0):
        self.plate(material, [(x + i*w/2, z + j*h/2) for i, j in
                             ((-1, -1), (1, -1), (1, 1), (-1, 1))], y, d, bevel)

    def tube(self, material, path, radii, n):
        # Transport the ring frame along a hose or turned shaft.
        points, sides = [], []
        axis = None
        for i, (p, r) in enumerate(zip(path, radii)):
            normal = (path[min(len(path)-1, i+1)] - path[max(0, i-1)]).normalized()
            axis = normal.orthogonal().normalized() if axis is None else (axis - normal * normal.dot(axis)).normalized()
            other = normal.cross(axis)
            for j in range(n):
                angle = tau * j / n
                points.append(p + axis * (cos(angle) * r) + other * (sin(angle) * r))
                if i:
                    a, b = (i-1)*n + j, (i-1)*n + (j+1) % n
                    sides.append((a, b, b+n, a+n))
        caps = [reversed(range(n)), range(len(points)-n, len(points))]
        self.mesh(material, points, sides + caps, smooth_faces=len(sides) if n > 8 else 0)

    def shaft(self, material, start, end, radius, n=16):
        a, b = V(start), V(end)
        step = (b - a).normalized() * min(radius * .09, (b-a).length * .19)
        self.tube(material, (a, a+step, b-step, b), (radius*.92, radius, radius, radius*.92), n)

    def hose(self, *knots, r=.024):
        path = interpolate_bezier(*(V(p) for p in knots), 16)
        self.tube('rubber', path, [r] * len(path), 10)


def _arm(p):
    y = 9.98
    x = -8.15
    p.box('graphite', x, y, .082, 1.24, 1.16, .164, .031)
    p.box('red', x, y, .201, 1.16, 1.08, .09, .018)
    for i in (-1, 1):
        for j in (-1, 1):
            pin = (x+i*.492, y+j*.448)
            p.shaft('steel', (*pin, .243), (*pin, .295), .056, 6)
    for mat, low, high, radius in (
        ('rubber', .24, .34, .488), ('steel', .33, .379, .463),
        ('red', .377, .576, .447), ('graphite', .573, .643, .415),
    ):
        p.shaft(mat, (x, y, low), (x, y, high), radius, 28)
    p.plate('red', [(-8.54,.635), (-7.76,.635), (-7.86,1.05), (-8.44,1.05)], y, .52, .035)
    # Alternating hazard marks on the plinth.
    for i in range(6):
        u = x - .48 + i*.158
        p.plate('amber', [(u,.036), (u+.08,.036), (u+.143,.13), (u+.063,.13)], y-.583, .009)

    shoulder, elbow, wrist = (x, 1.03), (-8.81, 2.42), (-6.69, 3.235)
    for a, b, width, tip, depth in ((shoulder, elbow, .278, .224, .42),
                                     (elbow, wrist, .198, .136, .338)):
        along = (V(b)-V(a)).normalized()
        across = V((-along.y, along.x))
        def link(mat, start, end, ra, rb, offset, thick, edge):
            outline = []
            for t, r, phase in ((end, rb, -.5), (start, ra, .5)):
                for j in range(9):
                    angle = pi * (phase + j/8)
                    outline.append(V(a).lerp(V(b), t) + (along*cos(angle)+across*sin(angle))*r)
            p.plate(mat, outline, y+offset, thick, edge)
        link('red', 0, 1, width, tip, 0, depth, .033)
        link('graphite', .26, .76, width*.50, tip*.46, -depth/2, .023, .008)
        link('red', .28, .75, width*.39, tip*.32, -depth/2-.013, .024, .007)
    # A counterbalance ram runs parallel to the lifting arm.
    a, b = V((-7.792, y-.034, .805)), V((-8.34, y-.034, 2.219))
    p.shaft('steel', a, b, .062)
    p.shaft('graphite', a, a.lerp(b, .61), .104)
    p.shaft('metal', a.lerp(b, .55), a.lerp(b, .62), .112)
    p.shaft('red', b, (elbow[0], y, elbow[1]), .096)
    for j in range(2):
        k = y-.072+j*.125
        p.hose((-8.42,k,1.10), (-8.87,k,1.13), (-9.30,k,2.32), (-8.93,k,2.52), r=.033)
        p.hose((-8.86,k,2.5), (-8.87,k,2.94), (-7.72,k,3.15), (-6.72,k,3.31), r=.031)
    p.finish('07 / Lift and slew drive')

    for (u, z), r, inset in ((shoulder,.327,.295), (elbow,.266,.246), (wrist,.176,.208)):
        for mat, rear, front, scale in (
            ('red', -.83, 1, 1), ('rubber', .99, 1.09, .84),
            ('metal', 1.08, 1.16, .72), ('graphite', 1.15, 1.20, .60),
            ('steel', 1.19, 1.24, .31), ('graphite', 1.23, 1.25, .19),
        ):
            p.shaft(mat, (u, y-inset*rear, z), (u, y-inset*front, z), r*scale, 24)
        for i in range(8):
            t = tau*i/8
            hx, hz = u + cos(t)*r*.482, z + sin(t)*r*.482
            p.shaft('steel', (hx,y-inset*1.195,hz), (hx,y-inset*1.24,hz), r*.056, 6)

    # Rotary coupling, pneumatic carriage, opposed steel fingers and rubber shoes.
    g = -6.54
    p.shaft('graphite', (wrist[0],y,wrist[1]), (g,y,2.988), .128)
    for mat, lo, hi, r in (('metal',2.934,3.038,.132), ('rubber',2.862,2.94,.118),
                           ('red',2.792,2.87,.137), ('steel',2.73,2.80,.099)):
        p.shaft(mat, (g,y,lo), (g,y,hi), r)
    p.box('graphite', g,y,2.70,.45,.218,.124,.016)
    p.box('amber', g,y-.112,2.705,.125,.01,.032)
    for sign in (-1,1):
        u = g+sign*.162
        p.box('metal', u,y,2.608,.104,.162,.096,.01)
        outline = [(g+sign*dx,z) for dx,z in ((.104,2.372),(.166,2.372),(.23,2.518),
                                              (.197,2.598),(.131,2.598),(.164,2.518))]
        p.plate('steel', outline[::sign], y, .08, .01)
        p.box('rubber', g+sign*.102,y,2.398,.038,.096,.069,.006)
    p.finish('07 / Servo reducers and clamp')


def _chest(p, x, drawers):
    y = 10.99
    for dx in (-.58, .58):
        for dy in (-.312,.312):
            u, k = x+dx, y+dy
            p.shaft('rubber', (u,k-.045,.083), (u,k+.045,.083), .083)
            p.shaft('steel', (u,k-.054,.083), (u,k+.054,.083), .044, 12)
            p.box('metal',u,k,.151,.077,.112,.126,.008)
    p.box('graphite',x,y,.638,1.416,.858,.866,.027)
    p.box('rubber',x,y-.426,.644,1.332,.034,.788,.01)
    p.box('steel',x,y,1.078,1.467,.916,.054,.011)
    p.box('rubber',x,y,1.115,1.45,.902,.028,.008)
    p.box('red',x,y-.445,1.007,1.30,.051,.056,.01)
    for i,h in enumerate(drawers):
        top = .968 - sum(drawers[:i])
        p.box('graphite',x,y-.45,top-h/2,1.283,.068,h-.012,.009)
        p.box('metal',x,y-.5,top-.023,1.24,.052,.022,.005)
        p.box('steel',x,y-.528,top-.018,1.233,.012,.012)
    if len(drawers) == 3:
        for s in (-1,1):
            p.box('graphite',x+s*.324,y-.45,.463,.636,.068,.392,.012)
            p.box('metal',x+s*.055,y-.5,.519,.021,.041,.191,.005)
    p.shaft('steel',(x+.56,y-.467,1.007),(x+.56,y-.483,1.007),.018,12)
    p.finish('07 / Rolling cabinet')


def _bench(p):
    _chest(p, -6.27, [.086,.086,.086,.112,.137,.198])
    _chest(p, -4.729, [.1,.1,.1])
    for j, x in enumerate((-6.32, -5.39)):
        y = 11.227
        p.box('metal',x,y,1.383,.071,.079,.508,.009)
        p.box('graphite',x,y,1.152,.442,.272,.046,.01)
        p.box('graphite',x,y,1.783,.90,.074,.533,.022)
        p.box('glass',x,y-.038,1.783,.847,.009,.477)
        p.box('led',x-.298,y-.044,1.97,.178,.004,.012)
        p.box('led',x+.38,y-.044,1.97,.026,.004,.012)
        for i in range(5):
            w = .11 + .087 * (1 + sin(i*3.8+j))
            p.box('trace',x-.383+w/2,y-.044,1.89-.06*i,w,.004,.013)
        for i in range(16):
            h = .061 + .062*(1+sin(i*.52+j*4)) + .048*sin(i*.96+1)
            p.box('trace' if i%7 else 'amber',x+.011+i*.024,y-.044,1.61+h/2,.015,.004,h)
    for j, x in enumerate((-4.65, -4.519, -4.381)):
        h = 1.352 + .043*j
        for mat, lo, hi, r in (('metal',1.13,h,.054), ('red',1.165,h-.04,.056),
                               ('graphite',h,h+.036,.033)):
            p.shaft(mat,(x,11,lo),(x,11,hi),r,12)
    # Driver rack and laid-out socket rail on the forward lip of the bench.
    p.box('graphite',-5.14,10.829,1.198,.378,.145,.134,.009)
    for j in range(5):
        x = -5.28 + j*.07
        h = 1.304 + .016*j
        p.shaft('steel',(x,10.83,1.26),(x,10.83,h),.009,8)
        p.shaft('red' if j%2 else 'rubber',(x,10.83,h),(x,10.83,h+.118),.025,10)
    p.box('rubber',-6.177,10.726,1.145,.519,.11,.032,.007)
    for i in range(7):
        x = -6.388 + .068*i
        p.shaft('steel',(x,10.726,1.16),(x,10.726,1.201+.007*i),.016+.002*i,10)
    p.finish('07 / Diagnostics and hand tools')


def build():
    parts = _Parts({
        'red': _finish('Vermilion enamel', 'cc3424', .28, .279, .46),
        'rubber': _finish('Rubber', '1e1e20', 0, .64),
        'graphite': _finish('Powder coat', '35383d', .41, .342, .19),
        'metal': _finish('Gunmetal', '82878c', .79, .312),
        'steel': _finish('Bright steel', 'd2d1ca', .92, .223),
        'amber': _finish('Signal yellow', 'efa635', .13, .38),
        'glass': _finish('Display glass', '09212a', .12, .24, .38, .33),
        'trace': _finish('Telemetry', '569cac', .04, .44, glow=.72),
        'led': _finish('Status', 'b4ebfc', .03, .32, glow=1.4),
    })
    _arm(parts)
    _bench(parts)
