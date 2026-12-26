"""Factory 07's harbour, viewed from the open service bay along +Y."""

from math import cos, pi
from random import Random

import bpy


# Linear RGB. The bay sun is behind the glass, almost on the horizon.
SLATE = (0.036, 0.052, 0.088)
GLASS = (0.083, 0.142, 0.217)
ALLOY = (0.22, 0.29, 0.36)
REVEAL = (0.014, 0.021, 0.037)
SUNLIT = (0.8, 0.42, 0.23)
HORIZON = (0.80, 0.46, 0.41)
OFFICE = ((1.9, 0.92, 0.49), (0.48, 0.84, 1.3), (1.2, 0.85, 0.62))
BEACON = (5.4, 0.16, 0.035)


def scale(rgb, k):
    return tuple(v * k for v in rgb)


def city_material():
    mat = bpy.data.materials.new('Factory 07 / Harbour glass')
    mat.use_nodes = True
    mat.cycles.emission_sampling = 'NONE'
    tree = mat.node_tree
    bsdf = tree.nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value = 0.32
    bsdf.inputs['Metallic'].default_value = 0.47
    bsdf.inputs['Emission Strength'].default_value = 1
    for i, (name, socket) in enumerate((
        ('Facade', 'Base Color'), ('Dusk', 'Emission Color'),
    )):
        source = tree.nodes.new('ShaderNodeVertexColor')
        source.layer_name = name
        source.location = (-540, 280 - i * 340)
        tree.links.new(source.outputs['Color'], bsdf.inputs[socket])
    return mat


class District:
    """Batch the subpixel mullions, window lights and solid architecture together."""

    def __init__(self):
        self.xyz = []
        self.faces = []
        self.facade = []
        self.dusk = []

    def face(self, points, color, lit=False):
        first = len(self.xyz)
        self.faces.append(tuple(range(first, first + len(points))))
        for p in points:
            _, y, z = p
            # Amber aerial perspective washes out distant blocks. Preserve
            # local contrast on the rail and deepen the bases below the bay.
            depth = max(0, (y - 54) / 140)
            haze = min(0.85, 0.023 + 0.81 * depth ** 1.18)
            altitude = min(1, max(0.24, 0.84 + 0.021 * z))
            visibility = 1 - haze
            self.xyz.append(p)
            self.facade.extend((*scale(color, 0 if lit else visibility), 1))
            for c, h in zip(color, HORIZON):
                glow = c * (1 if lit else 0.24 * altitude)
                self.dusk.append(glow * visibility + h * haze * altitude)
            self.dusk.append(1)

    def finish(self, name, material):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.xyz, [], self.faces)
        for label, colors in (('Facade', self.facade), ('Dusk', self.dusk)):
            layer = mesh.color_attributes.new(name=label, type='FLOAT_COLOR', domain='POINT')
            layer.data.foreach_set('color', colors)
        mesh.materials.append(material)
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        return obj

    def strip(self, x, y, z, w, h, color, lit=False, lean=0, setback=0):
        a, b = x - w / 2, x + w / 2
        self.face([(a, y, z), (b, y, z), (b + lean, y + setback, z + h),
                   (a + lean, y + setback, z + h)], color, lit)

    def tower(self, x, y, base, top, w, d, color, taper=1, lean=0):
        # Chamfered shoulders catch the last strip of light from +Y.
        a, b = w / 2, d / 2
        c = min(a, b) * 0.32
        rim = [(-a+c, -b), (a-c, -b), (a, -b+c), (a, b-c),
               (a-c, b), (-a+c, b), (-a, b-c), (-a, -b+c)]
        bottom = [(x + u, y + v, base) for u, v in rim]
        cap = [(x + u*taper + lean, y + v*taper, top) for u, v in rim]
        for i, light in enumerate((1, 1.58, 0.7, 0.8, 1, 1, 0.82, 0.58)):
            j = (i + 1) % 8
            self.face([bottom[i], bottom[j], cap[j], cap[i]], scale(color, light))
        self.face(cap, color)
        self.face(bottom[::-1], REVEAL)


def block(city, rng, x, y, top, width):
    depth = width * rng.uniform(0.74, 1.22)
    glass = scale(rng.choice((GLASS, SLATE, SLATE, ALLOY)), rng.uniform(0.61, 1.04))
    city.tower(x, y, -30, top, width, depth, glass)
    front = y - depth / 2
    opening = width * 0.63
    foot = max(-14, top - 25)
    # Curtain-wall bands and small suites. Large areas are deliberately dark.
    interval = rng.uniform(0.36, 0.55) * (2 if y > 105 else 1)
    floors = int((top - foot) / interval)
    rhythm = rng.choice((1, 3, 5, 9))
    for row in range(1, floors):
        z = top - row * interval
        if row % rhythm == 0:
            city.strip(x, front - 0.016, z, opening, interval * 0.42, REVEAL)
        if rng.random() < 0.42:
            continue
        tint = rng.choice(OFFICE)
        for col in range(8):
            if rng.random() < 0.22:
                u = x + (col - 3.5) * opening / 8
                city.strip(u, front - 0.03, z, opening * 0.081, interval * 0.24, tint, True)
    for side in (-1, 1):
        city.strip(x + side * width * 0.325, front - 0.01, foot, 0.062, top - foot, ALLOY)
    if rng.random() < 0.48:
        city.strip(x + width * 0.31, front - 0.05, top - 4.1, 0.046, 3.9, SUNLIT, True)
    if rng.random() < 0.64:
        city.tower(x, y, top, top + 0.44, width * 0.75, depth * 0.7, REVEAL)
        city.tower(x, y, top + 0.44, top + 0.81, width * 0.46, depth * 0.58, glass)
    if rng.random() < 0.29:
        mast = x - width * 0.17
        city.tower(mast, y, top, top + 1.77, 0.06, 0.07, SLATE)
        city.strip(mast, y - 0.05, top + 1.68, 0.09, 0.09, BEACON, True)


def collector(city, x, y, top, side):
    """A split crown cradles a stack of intake rings above the terminal."""
    city.tower(x, y, -30, top - 7, 4.4, 4.7, SLATE, 0.68)
    city.tower(x, y, top - 7, top - 2, 1.43, 2.2, GLASS, 0.5)
    for i in range(5):
        z = top - 5.0 + i * 0.39
        size = 3.1 - i * 0.27
        city.tower(x, y, z, z + 0.16, size, size, ALLOY, 0.91)
        city.strip(x, y - size / 2 - 0.01, z, size * 0.62, 0.055, OFFICE[0], True)
    for hand in (-1, 1):
        tip = top - (0 if hand == side else 1.38)
        # The blades flare out over the terminal, then draw back together.
        base = x + hand * 1.05
        shoulder = x + hand * 1.93
        city.tower(base, y, -30, top - 7.3, 1.3, 5.0, GLASS, 0.77, shoulder - base)
        city.tower(shoulder, y, top - 7.3, tip, 1.0, 3.85, ALLOY, 0.055, -hand * 1.1)
        city.strip(shoulder, y - 1.97, top - 7.3, 0.073, tip - top + 7.3,
                   OFFICE[1], True, lean=-hand * 1.1, setback=1.82)
        city.strip(shoulder - hand * 1.1, y - 0.15, tip - 0.05, 0.088, 0.12, BEACON, True)
        for i in range(12):
            city.strip(shoulder - 0.03 * hand * i, y - 2.52,
                       top - 7.65 - 0.37 * i, 0.51, 0.081, OFFICE[2], True)


def skyrail(city):
    # An elevated line curls away from the hangar towards the eastern terminal.
    def edge(t, dz, back=0):
        return (-31 + 81*t, 56 + 6*cos(pi*t)**2 + back, 1.14 + 2.3*t + 0.56*cos(2*pi*t) + dz)

    for i in range(72):
        a, b = i / 72, (i + 1) / 72
        for lo, hi, color, lit in (
            (-0.52, -0.36, REVEAL, False), (-0.36, -0.09, SLATE, False),
            (-0.09, -0.045, OFFICE[0], True), (-0.045, 0, ALLOY, False),
        ):
            city.face([edge(a, lo), edge(b, lo), edge(b, hi), edge(a, hi)], color, lit)
        city.face([edge(a, 0), edge(b, 0), edge(b, 0, 1.4), edge(a, 0, 1.4)], SLATE)
        if i % 7 == 0:
            x, y, z = edge(a, -0.52, 0.55)
            city.tower(x, y, -30, z - 0.6, 0.43, 0.68, SLATE)
            city.tower(x, y, z - 0.6, z, 0.43, 0.68, SLATE, 2.4)


def build():
    rng = Random(7021)
    mat = city_material()
    objects = []
    for distance, pitch, height in ((173, 9, 22), (123, 6, 19), (89, 4.9, 15), (65, 4, 10)):
        city = District()
        x = -49
        while x < 122:
            w = pitch * rng.uniform(0.54, 1.17)
            y = distance + rng.uniform(-1, 1) * pitch
            sight = x / (y + 15)
            valley = max(0, 1 - abs(sight - 0.12) / 0.096)
            top = rng.uniform(0.49, 1.07) * height * (1 - 0.64 * valley)
            # Leave the sun path above even the rooftop aerials.
            if abs(x - 0.12 * (y + 15)) < w * 0.65 + 0.9:
                top = min(top, 4.9 + 0.045 * (y + 15) - 2.8)
            if distance == 65 and min(abs(sight + 0.099), abs(sight - 0.243)) < 0.038:
                top *= 0.55
            if distance != 89 or min(abs(x + 8.7), abs(x - 24.3)) > 5.2:
                block(city, rng, x, y, top, w)
            x += w + rng.uniform(0.08, 1.8)
        objects.append(city.finish(f'Factory 07 / Waterfront {distance}', mat))
    landmarks = District()
    collector(landmarks, -8.7, 73, 20.1, -1)
    collector(landmarks, 24.3, 85, 17.8, 1)
    skyrail(landmarks)
    objects.append(landmarks.finish('Factory 07 / Collector terminals', mat))
    return objects
