"""Section tooling for the three player drives, in flight-frame metres.

Each cold casing joins the hot shroud at a captive sliding joint. Petals
turn down at both edges and open onto a stepped ceramic throat. The axial
coordinate is measured forward from the exhaust plane of the current hull.
"""
from math import sin, cos, tau


def build_drives(mesh, hull, anchors):
    # Shoulders, waist and axial lengths stay distinct at chase distance.
    radius, corner, waist, split, lip = {
        'shrike':  (.360, .69, .535, .40, .855),
        'bastion': (.430, .65, .575, .46, .905),
        'needle':  (.610, .60, .605, .49, .935),
    }[hull]
    octagon = ((-corner,1), (corner,1), (1,waist), (1,-waist),
               (corner,-1), (-corner,-1), (-1,-waist), (-1,waist))

    for label, (x, y, z) in anchors.items():
        side = label[-1]
        plane = z + .015

        def at(facet, s, r, u):
            p, q = octagon[facet], octagon[(facet+1) % 8]
            return (x+radius*r*(p[0]+u*(q[0]-p[0])),
                    y+radius*.85*r*(p[1]+u*(q[1]-p[1])), plane+s)

        def loft(name, mat, rows, loop=False, smooth=False):
            n = len(rows[0])
            faces = []
            for j in range(len(rows) if loop else len(rows)-1):
                a, b = n*j, n*((j+1) % len(rows))
                for i in range(n):
                    k = (i+1) % n
                    faces.append((a+i,a+k,b+k,b+i))
            if not loop:
                faces += [tuple(range(n)),tuple(range(len(rows)*n-1,(len(rows)-1)*n-1,-1))]
            mesh(name+' '+side, [p for row in rows for p in row], faces, mat, smooth=smooth)

        def ring(name, mat, path, closed=True, clipped=True):
            stops = (.035,.965) if clipped else (0,)
            loft(name, mat, [[at(i,s,r,t) for i in range(8) for t in stops]
                              for s,r in path], closed)

        def blade(name, mat, i, path, offset=.5, roll=.02, depth=.038, crown=0):
            rows = []
            for s,r,w in path:
                a = min(w*.36,roll)
                points = [(-w,-depth),(-w,-roll*.66),(-w+a,0)]
                if crown:
                    points.append((0,crown))
                points += [(w-a,0),(w,-roll*.66),(w,-depth)]
                rows.append([at(i,s,r+h,offset+t) for t,h in points])
            loft(name,mat,rows,smooth=bool(crown))

        def latch(i,s,level):
            rows = []
            for h,r in ((-.018,.036),(.006,.042),(.014,.035),(.014,.020),(-.012,.020)):
                row = []
                span = (2*corner if i%4==0 else 2*waist)*(level+h)
                for j in range(12):
                    a = j*tau/12
                    size = r*(.866 if r==.020 and j%2 else 1)
                    row.append(at(i,s+radius*size*sin(a),level+h,.5+size*cos(a)/span))
                rows.append(row)
            loft('Recessed hex socket','darkmetal',rows,True)

        ring('Graphite power housing','carbon',
             [(1.55,.733),(1.39,.854),(1.105,.968),(.92,.99),(.848,.975),
              (.793,.922),(.612,.902)],False)
        ring('Heat sink sleeve','vent',
             [(.89,.925),(.78,.972),(split,.996),(.19,.975),(.035,lip-.023),
              (.037,lip-.128),(.28,.746),(.87,.779)])
        ring('Cold junction flange','darkmetal',
             [(.865,.965),(.845,1.011),(.814,1.011),(.804,.951),(.870,.943)])
        ring('Expansion race','metal',
             [(split+.065,.995),(split+.045,1.026),(split-.043,1.026),
              (split-.053,1.002),(split-.04,.982),(split+.063,.974)])
        ring('Bright retainer','machined',
             [(split+.013,1.02),(split+.008,1.036),(split-.008,1.036),(split-.014,1.02)])
        for i in range(8):
            # A stagger at the diagonals leaves the expansion race visible.
            cut = .022 if i%2 else 0
            blade('Folded manifold cuff','darkmetal' if i%2 else 'metal',i,
                  [(.806,.976,.39),(.774,1.021,.453),(.724,1.039,.465),
                   (split+.082+cut,1.063,.473),(split+.048+cut,1.037,.435)],
                  depth=.068,crown=.012)
            blade('Hot shroud','metal',i,
                  [(split-.039-cut,1.037,.414),(split-.064-cut,1.074,.461),
                   (split-.12,1.078,.465),(.152,lip+.103,.461),
                   (.077,lip+.037,.42),(.056,lip,.384)],
                  depth=.075,crown=.013)
            if i%2 == 0:
                blade('Retaining spring','darkmetal',i,
                      [(split+.207,1.071,.067),(split+.144,1.091,.121),
                       (split-.098,1.10,.117),(split-.174,1.072,.072)],
                      depth=.063)
                blade('Hardened tongue','machined',i,
                      [(split+.115,1.093,.041),(split+.066,1.107,.051),
                       (split-.073,1.110,.044),(split-.09,1.096,.032)],roll=.007,depth=.018)
                if i == 0 or (i == 2 and x>=0) or (i == 6 and x<=0):
                    blade('Lock indicator','accent',i,[(split+.041,1.108,.049),
                          (split+.035,1.113,.050),(split+.003,1.113,.049),
                          (split-.002,1.108,.044)],roll=.005,depth=.012)
                latch(i,split+.149,1.09)
                latch(i,split-.120,1.093)
                for u in (.163,.837):
                    blade('Shroud rib','darkmetal',i,[(split-.074,1.075,.024),
                          (split-.118,1.092,.026),(.157,lip+.117,.030),
                          (.098,lip+.069,.014)],u,.009,.021)
            elif hull=='needle':
                for s in (.61,.67,.73):
                    blade('Radial breathing slot','vent',i,
                          [(s+.022,1.062,.269),(s,1.068,.30)],depth=.044)
        ring('Exit seat','darkmetal',
             [(.126,lip-.014),(.073,lip+.014),(.053,lip+.017),(.014,lip-.008),
              (.004,lip-.046),(.022,lip-.102),(.127,lip-.122)])
        if hull == 'needle':
            # The larger outlet has a separate burnished contact ring
            # recessed behind the rolled, heat-tinted retaining edge.
            ring('Nozzle retainer','metal',[
                 (.047,lip+.012),(.026,lip+.023),(.015,lip+.017),
                 (.003,lip-.012),(0,lip-.034),(.004,lip-.05),
                 (.016,lip-.061),(.019,lip-.092),(.01,lip-.101),
                 (.017,lip-.111),(.045,lip-.108)])
            ring('Turned inner lip','darkmetal',[
                 (.018,lip-.052),(.011,lip-.058),(.011,lip-.071),
                 (.018,lip-.081),(.025,lip-.085)])
        else:
            ring('Turned nozzle lip','machined',
                 [(.043,lip+.005),(.022,lip+.019),(.009,lip+.012),(0,lip-.015),
                  (0,lip-.082),(.017,lip-.105),(.042,lip-.104)])
        ring('Ceramic throat','vent',
             [(.017,lip-.104),(.092,lip-.132),(.226,.617),(.521,.47),(.568,.758),(.042,lip-.078)])
        ring('Aperture seat','metal',
             [(.064,lip-.123),(.082,lip-.157),(.111,lip-.175),(.136,lip-.134)])
        ring('Guide reflector','machined',
             [(.096,lip-.159),(.109,lip-.181),(.14,lip-.196),(.157,lip-.15)])
        # The optical guide comprises eight seated segments. An axial return
        # catches the blue spill without flattening the whole rim to white.
        for i in range(8):
            blade('Arc guide','cyan',i,[(.092,lip-.153,.415),
                  (.101,lip-.166,.465),(.124,lip-.18,.464),
                  (.135,lip-.174,.436)],depth=.047,roll=.008)
            blade('Arc socket','darkmetal',i,[(.066,lip-.117,.034),
                  (.102,lip-.154,.044),(.156,lip-.178,.046)],
                  offset=.972,depth=.072,roll=.008)
        ring('Guide inner return','darkmetal',
             [(.134,lip-.20),(.159,lip-.23),(.195,.608),(.16,.688)],clipped=False)
        if hull == 'needle':
            # Trap the leading edges of the stators inside a separate race.
            # Both returns end in front of the recessed inner light guide.
            ring('Stator bearing race','darkmetal',[
                (.294,.61),(.288,.563),(.293,.536),(.309,.508),
                (.328,.503),(.341,.523),(.345,.591)],clipped=False)
        for i in range(8):
            for u in ((.288,.711) if hull=='needle' else (.21,.53,.81)):
                if hull=='needle':
                    blade('Axial guide vane','metal',i,[(.198,.64,.029),
                          (.232,.628,.043),(.282,.603,.048),(.319,.592,.036)],
                          u,.011,.066,crown=.006)
                else:
                    blade('Vortex stator','darkmetal',i,[(.195,.630,.038),
                          (.339,.576,.067),(.39,.562,.048)],u,.014,.075)
            if i in (0,3,5):
                blade('Core support','darkmetal',i,
                      [(.288,.538,.041),(.355,.557,.13),(.47,.552,.14)],
                      depth=.388)
        ring('Diffuser','metal',[(.335,.574),(.317,.503),(.363,.461),(.492,.569)],clipped=False)
        ring('Inner ion return','cyan' if hull=='needle' else 'dimcyan',[(.396,.513),(.412,.478),(.432,.445),(.49,.567)],clipped=False)
        ring('Refractory rim','darkmetal',[(.438,.467),(.421,.395),
             (.446,.377),(.512,.398),(.493,.474)])
        ring('Deep pressure cup','vent',[(.501,.534),(.53,.41),(.537,.18)],False,False)
        ring('Core cone','darkmetal',
             [(.551,.291),(.421,.275),(.33,.21),(.299,.18),(.287,.149),(.407,.118)])
        ring('Emitter bezel','machined',[(.331,.206),(.305,.203),(.288,.18),(.295,.166)])
        ring('Emitter shadow line','vent',
             [(.299,.172),(.292,.129),(.312,.103),(.397,.089),(.408,.169)])
        ring('Pilot annulus','cyan',
             [(.313,.125),(.305,.102),(.317,.088),(.365,.086),(.361,.133)])
        ring('Concentrator','metal',[(.313,.085),(.311,.071),(.329,.055),(.366,.068)])
        ring('Ion source','cyan',[(.398,.063),(.341,.065),(.333,.043)],False)
