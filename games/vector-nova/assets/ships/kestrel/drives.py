"""Kestrel's paired induction drives. All dimensions in flight-frame metres.

The octagonal tooling is common to the nacelle, clamp shoes and nozzle. The
individual petals have a crowned face and rolled edges that fold under the
machined band. This keeps the lapped seams open without a second coplanar cap.
"""
from math import cos, sin, tau


# Clockwise looking from the bow. The broad flats carry the mounting shoes.
CORNERS = ((-.586, 1), (.586, 1), (1, .55), (1, -.55),
           (.586, -1), (-.586, -1), (-1, -.55), (-1, .55))


def build_drives(mesh):
    for sign, side in ((-1, 'L'), (1, 'R')):
        def point(i, s, r, u):
            """Position by flat index, aft distance, radial scale, flat fraction."""
            a, b = CORNERS[i], CORNERS[(i+1) % 8]
            return (sign * .955 + r * (a[0] + u * (b[0]-a[0])),
                    .448 + .91 * r * (a[1] + u * (b[1]-a[1])), -s)

        def form(name, mat, rows, close=False, caps=False, smooth=False):
            n, count = len(rows[0]), len(rows)
            faces = []
            for j in range(count if close else count-1):
                a, b = j*n, ((j+1) % count)*n
                for k in range(n):
                    l = (k+1) % n
                    faces.append((a+k, a+l, b+l, b+k))
            if caps:
                faces += [tuple(reversed(range(n))), tuple(range((count-1)*n, count*n))]
            return mesh(name+' '+side, [p for row in rows for p in row],
                        faces, mat, smooth=smooth)

        def ring(name, mat, profile, solid=False, clipped=True):
            # Adjacent flats meet on a small intermediate facet to catch strip lights.
            ends = (.036, .964) if clipped else (0,)
            form(name, mat, [[point(i, s, r, u) for i in range(8) for u in ends]
                             for s, r in profile], close=not solid, caps=solid)

        def tile(name, mat, i, sections, crown=.002, shift=0):
            # Three-dimensional folded pressings. Long side flanges and the
            # inner return are integrated into the profile, without modifiers.
            rows = []
            for s, r, half_span, depth in sections:
                lip = min(.009 if i % 2 == 0 else .017, half_span*.28)
                roll = min(.005, depth*.60)
                row = [(-half_span, -depth), (-half_span, -roll),
                       (-half_span+lip, 0)]
                if crown:
                    row.append((0, crown))
                row += [(half_span-lip, 0), (half_span, -roll), (half_span, -depth)]
                rows.append([point(i, s, r+h, .5+shift+u) for u, h in row])
            form(name+' '+str(i), mat, rows, caps=True, smooth=bool(crown))

        def socket(i, s, seat):
            # Turned lock-collar with a recessed six-sided drive. The inner
            # return passes into the bridge, leaving the steel floor visible.
            rows = []
            for height, radius in ((-.006, .017), (.004, .018), (.008, .014),
                                   (.008, .008), (-.006, .008)):
                r = seat + height
                row = []
                for k in range(12):
                    a = tau*k/12
                    d = radius * (.866 if radius == .008 and k%2 else 1)
                    t = d*cos(a)/((1.172 if i%4 == 0 else 1.001)*r)
                    row.append(point(i, s+d*sin(a), r, .5+t))
                rows.append(row)
            form('Captive bridge collar '+str(i), 'metal', rows, close=True)

        ring('Integrated graphite power housing', 'carbon',
             [(1.27, .261), (1.49, .348), (1.70, .38), (2.24, .383),
              (2.32, .376), (2.38, .351), (2.67, .345)], solid=True)
        # Rolled corner panels on each shoulder catch glancing light before
        # the clamp ring. The outer edge tucks under the fin mounting plinth.
        for i in [1,7]:
            tile('Graphite nacelle shoulder','carbon',i,
                 [(1.501,.343,.336,.017),(1.646,.385,.463,.018),
                  (1.81,.395,.477,.024),(2.147,.396,.472,.026),
                  (2.226,.387,.45,.018),(2.247,.38,.407,.016)],crown=.012)
            tile('Nacelle rolled return','darkmetal',i,
                 [(1.713,.381,.034,.015),(1.805,.401,.039,.02),
                  (2.195,.397,.039,.02),(2.241,.383,.034,.015)],
                 shift=.417 if i==1 else -.417)
        ring('Thermal break', 'vent',
             [(2.26, .372), (2.52, .391), (2.69, .393), (2.90, .383),
              (3.18, .353), (3.18, .317), (2.59, .310), (2.26, .311)])
        ring('Forward collector flange', 'darkmetal',
             [(2.252, .384), (2.264, .391), (2.29, .391), (2.30, .376),
              (2.252, .373)])
        ring('Collector parting line', 'machined',
             [(2.31, .378), (2.316, .389), (2.334, .389), (2.339, .379),
              (2.31, .370)])
        for i in range(8):
            tile('Cold-side shingle', 'metal' if i%2 == 0 else 'darkmetal', i,
                 [(2.338, .384, .411, .019), (2.37, .401, .47, .028),
                  (2.44, .412, .474, .032), (2.563, .415, .474, .034),
                  (2.58, .406, .456, .025)])
            # A shorter return at each diagonal exposes a knuckle of the
            # underlying sleeve between the broad outer panels.
            cut = .042 if i % 2 else 0
            tile('Flared titanium petal', 'metal', i,
                 [(2.684+cut, .403, .395, .019), (2.718+cut, .421, .463, .035),
                  (2.798, .422, .474, .036), (2.985, .406, .474, .04),
                  (3.132-cut, .381+cut*.19, .457, .033),
                  (3.157-cut, .370+cut*.19, .387, .023)], crown=.004)
        ring('Recessed joint race', 'darkmetal',
             [(2.596, .391), (2.602, .403), (2.67, .404), (2.678, .392),
              (2.67, .387), (2.596, .387)])
        ring('Titanium lockwire', 'machined',
             [(2.62, .401), (2.624, .41), (2.641, .41), (2.645, .401)])
        for i in (0, 2, 4, 6):
            tile('Sliding bridge', 'darkmetal', i,
                 [(2.474, .422, .081, .016), (2.508, .431, .14, .024),
                  (2.701, .433, .14, .034), (2.793, .436, .118, .023),
                  (2.869, .423, .078, .012)], crown=0)
            tile('Spring tongue', 'machined', i,
                 [(2.541, .430, .048, .005), (2.558, .437, .059, .009),
                  (2.719, .44, .048, .011), (2.761, .435, .033, .007)], crown=0)
            socket(i, 2.513, .431)
            socket(i, 2.797, .435)
            for shift in (-.319, .319):
                tile('Petal swage', 'darkmetal', i,
                     [(2.742, .424, .023, .013), (2.806, .429, .033, .012),
                      (2.986, .413, .026, .011), (3.112, .387, .013, .008)],
                     crown=0, shift=shift)

        # The last turning forms a continuous rolled edge, not a cap. A return
        # step exposes two narrow flanges around the mouth of the throat.
        ring('Refractory jacket', 'darkmetal',
             [(3.048, .369), (3.15, .361), (3.172, .369), (3.20, .365),
              (3.213, .350), (3.213, .315), (3.195, .303), (3.048, .286)])
        ring('Lip chamfer', 'machined',
             [(3.151, .356), (3.16, .375), (3.172, .375), (3.178, .364)])
        ring('Exit seal', 'metal',
             [(3.195, .326), (3.215, .334), (3.22, .323), (3.22, .303),
              (3.20, .294), (3.172, .295)])
        ring('Throat ceramic', 'vent',
             [(3.19, .300), (3.19, .295), (3.107, .270), (2.86, .223),
              (2.76, .205), (2.76, .270)])
        ring('Light guide', 'darkmetal',
             [(3.128, .278), (3.114, .267), (3.082, .244), (3.011, .240),
              (3.011, .265)])
        ring('Plasma annulus', 'cyan',
             [(3.113, .269), (3.119, .262), (3.118, .249),
              (3.110, .244), (3.082, .244), (3.077, .268)])
        ring('Annulus backing', 'metal',
             [(3.077, .25), (3.077, .236), (3.058, .236), (3.042, .249)],
             clipped=False)
        ring('Vortex race', 'darkmetal',
             [(3.031, .246), (3.029, .223), (3.014, .222), (2.94, .232),
              (2.95, .242), (3.035, .251)], clipped=False)
        for i in range(8):
            tile('Emitter divider', 'darkmetal', i,
                 [(3.047, .258, .029, .033), (3.113, .274, .038, .048),
                  (3.139, .282, .031, .043), (3.16, .289, .018, .019)],
                 crown=0, shift=.441)
            for shift in (-.22, .18):
                tile('Stator blade', 'darkmetal', i,
                     [(2.877, .226, .042, .040), (3.014, .245, .029, .030)],
                     crown=0, shift=shift)
        ring('Diffuser vane cuff', 'machined',
             [(2.937, .223), (2.941, .2), (2.927, .199), (2.914, .224)],
             clipped=False)
        ring('Reactor diffuser', 'cyan',
             [(2.72, .223), (2.832, .211), (2.867, .166), (2.837, .128),
              (2.805, .070)], solid=True, clipped=False)
        ring('Exciter', 'metal',
             [(2.77, .121), (2.845, .121), (2.931, .085), (2.931, .064),
              (2.824, .062)], clipped=False)
        ring('Exciter lip', 'machined',
             [(2.914, .096), (2.938, .082), (2.938, .07), (2.923, .07)],
             clipped=False)
        # A dark annular return shadows the centre of the emitter. The
        # luminous disk and the outer band sit at two different depths.
        ring('Emitter cup', 'darkmetal',
             [(2.914,.092),(2.947,.073),(2.950,.055),(2.934,.041),
              (2.909,.038),(2.896,.071)], clipped=False)
        ring('Emitter halo', 'cyan',
             [(2.911,.065),(2.944,.057),(2.941,.047),(2.913,.042)], clipped=False)
        ring('Ion source', 'cyan', [(2.861,.045),(2.922,.034)],
             solid=True, clipped=False)
        for i in (0, 3, 5):
            tile('Core suspension', 'darkmetal', i,
                 [(2.83, .24, .074, .155), (2.883, .235, .074, .159),
                  (2.934, .23, .041, .15)], crown=0)

        # Cooling gallery and formed fins in the exposed outer cheek.
        i = 2 if sign == 1 else 6
        tile('Cheek plinth', 'darkmetal', i,
             [(1.766, .385, .208, .021), (1.84, .4, .387, .03),
              (2.195, .402, .392, .032), (2.225, .387, .338, .018)], crown=0)
        tile('Cooling gallery', 'vent', i,
             [(1.849, .405, .292, .014), (2.169, .407, .307, .016)], crown=0)
        for j in range(5):
            s = 1.866 + j*.063
            tile('Cheek vane', 'metal', i,
                 [(s, .406, .24, .009), (s+.041, .426, .26, .01),
                  (s+.047, .424, .26, .01)], crown=0)
