"""Mineralised upper jaw and exposed cortex. Coordinates are in kit space."""
import math
from math import sin, cos, tau
from mathutils import Vector, noise


def build_jaw(skull, cranial_point, mesh, bone, chalk, seam):
    # Angle around the actual mouth, root radius, exposed length, retained
    # fraction, and sweep. Missing crowns leave the socket open to daylight.
    dentition = [
        (.19, 9, 34, .63, 11), (.39, 12, 56, 1, 21),
        (.61, 10, 40, .91, 9), (.80, 10, 45, .28, 14),
        (1.00, 11, 49, .98, 17), (1.19, 7, 36, .78, 12),
        (1.38, 9, 40, 0, 12), (1.60, 11, 44, 1, 12),
        (1.79, 7, 32, .59, 8), (2.01, 11, 49, .92, 10),
        (2.20, 9, 38, 0, 13), (2.43, 12, 58, 1, 16),
        (2.67, 9, 45, .88, 15), (2.89, 11, 39, .35, 18),
    ]
    segments = 18
    for index, (angle, radius, length, retained, sweep) in enumerate(dentition):
        inner = Vector(cranial_point(0, angle, 0))
        outer = Vector(cranial_point(0, angle, 1))
        anchor = inner.lerp(outer, .34)
        anchor.z -= 2
        rake = cos(angle) * (.36 + .07 * cos(index))
        def loft(name, profile, material):
            vertices, faces = [], []
            for row, (drop, size, back) in enumerate(profile):
                t = drop / length
                center = anchor + Vector((-drop*rake, -drop, back))
                for i in range(segments):
                    a = tau*i/segments
                    flute = 1+.069*sin(a*5+index+t)+.039*cos(a*8-index+t*2)
                    r = radius * size * flute
                    # Flattened cutting edge, longitudinal flutes, uneven fractures.
                    jag = sin(3*a+index)*.6 + cos(5*a+t)*.34
                    fracture = retained < .95 and row == len(profile)-1 and material == chalk
                    vertices.append(tuple(center + Vector((
                        r*cos(a), r*(.25*sin(a)-rake*cos(a)+jag*(.43 if fracture else .07)),
                        r*(1.17*sin(a)+.12*cos(2*a))))))
                    if row:
                        k = row*segments+i
                        n = row*segments+(i+1)%segments
                        faces.append((k-segments, n-segments, n, k))
            faces.extend((tuple(reversed(range(segments))), tuple(range(len(vertices)-segments,len(vertices)))))
            mesh(name, vertices, faces, material, skull)

        # Roll the cortex under the lip and back up the wall of the socket.
        loft('Alveolar process', [(-15,.78,10),(-10,1.36,7),(-3,1.38,2),
             (3,1.21,0),(6,1.04,-.5),(6.8,.85,-.5),(4,.79,0),(-4,.55,2)], bone)
        loft('Infilling sediment', [(-3,.75,2),(3,.88,0),(5,.81,-.5),
             (6,.71,-.5),(2,.39,.25)], seam)
        if retained:
            ts = [retained*i/9 for i in range(10)]
            loft('Striated recurved enamel', [(length*t, .71*(1-t)**.74+.037,
                 sweep*t*t-5*t) for t in ts], chalk)


def erode_cortex(modules):
    # A continuous field in kit coordinates keeps split material boundaries
    # coincident. Protect the actual sub-road receivers and landing surfaces.
    for root in modules:
        for obj in root.children:
            if obj.type != 'MESH':
                continue
            for vertex in obj.data.vertices:
                p = vertex.co
                weight = max(0, min(1, (p.z-12)/20))
                if root.name == 'skull':
                    weight *= .78 if 'chalk' in obj.name else 1.3
                if not weight:
                    continue
                coarse = noise.noise_vector(p*.042, noise_basis='PERLIN_ORIGINAL')
                fine = noise.noise_vector(p*.143, noise_basis='PERLIN_ORIGINAL')
                p += weight*(coarse*3.5 + fine*.95)
            obj.data.update()
