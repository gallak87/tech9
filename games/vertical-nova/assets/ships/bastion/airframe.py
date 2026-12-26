"""Bastion 09, low-slung twin hull. Game axes, metres."""
from math import cos, sin, pi, sqrt

# Sections along an individual outrigger. Half-breadth, crown and keel datum.
SECTIONS = [
    (3.328, .229, .502, .176), (3.16, .281, .551, .143),
    (2.85, .361, .622, .108), (2.51, .402, .673, .093),
    (2.08, .434, .696, .081), (1.49, .448, .723, .079),
    (.82, .467, .756, .082), (.38, .483, .773, .085),
    (-.31, .497, .791, .095), (-.78, .501, .798, .098),
    (-1.17, .487, .789, .105), (-1.67, .461, .755, .12),
    (-2.08, .415, .69, .132), (-2.38, .363, .65, .139)
]


def blend(a, b, t):
    return a+(b-a)*t


def spacing(start, end, count):
    return [blend(start,end,n/count) for n in range(count+1)]


def section(stations, z):
    """Hermite interpolation through the tooling stations."""
    for j, (a,b) in enumerate(zip(stations,stations[1:])):
        if z < b[0] and j < len(stations)-2:
            continue
        left, right = stations[max(0,j-1)], stations[min(len(stations)-1,j+2)]
        dz = b[0]-a[0]
        t = min(1,max(0,(z-a[0])/dz))
        row=[]
        for k in range(1,len(a)):
            m = (b[k]-left[k])*dz/(b[0]-left[0])
            n = (right[k]-a[k])*dz/(right[0]-a[0])
            row.append(blend(a[k],b[k],t*t*(3-2*t)) + t*(1-t)*blend(m,-n,t))
        return row


def sweep(mesh, name, mat, rings, radius=0, smooth=True, closed=False):
    n=len(rings[0])
    count=len(rings)
    faces=[]
    for j in range(count if closed else count-1):
        a,b = n*j, n*((j+1)%count)
        for i in range(n):
            k=(i+1)%n
            faces.append((a+i,a+k,b+k,b+i))
    if not closed:
        faces.extend([tuple(reversed(range(n))),tuple(range(b,b+n))])
    return mesh(name,[p for ring in rings for p in ring],faces,mat,radius,smooth)


def sponson(mesh, s):
    def x(offset):
        return s*(1.28+offset)

    def body(name, mat, rings, *args, **kwargs):
        return sweep(mesh,name,mat,[[(x(u),v,z) for u,v,z in ring] for ring in rings],
                     *args,**kwargs)

    # A deep, narrow section carries the induction shoes. The shell is wider
    # than this spine to leave room for the lateral coolers and skirt returns.
    rings=[]
    for z in spacing(3.295,-2.34,16):
        w,h,k=section(SECTIONS,z)
        rings.append([(w*u,blend(k,h,t),z) for u,t in [
            (-.8,.685),(-.71,.787),(.71,.787),(.8,.685),(.781,.235),
            (.591,.036),(.46,0),(-.46,0),(-.591,.036),(-.781,.235)]])
    body('Long narrow sponson skeleton','carbon',rings)
    for q in (-1,1):
        rings=[]
        for z in spacing(3.24,-2.11,16):
            w,h,k=section(SECTIONS,z)
            rings.append([(q*w*u,blend(k,h,t),z) for u,t in [
                (.49,.216),(.827,.236),(.924,.187),(.976,.119),
                (.971,.091),(.78,.033),(.717,.02),(.47,.019)]])
        body('Induction chine','edge',rings)

    # The ceramic turns the corner in two stages, with a soft deck crown,
    # a broad planar shoulder and a tight rolled shut line over the cooler.
    def crown(z,u):
        w,h,k=section(SECTIONS,z)
        fold=abs(u)-.612
        # Bias the numeral field toward the flank. The curved shoulder runs
        # back into the nominal deck datum at the edges of the service cover.
        if -1.026 < z < .205:
            gate=min(1,(z+1.026)/.31,(.205-z)/.42)
            roll=max(0,min(1,(.57-u)/1.13))
            h+=.057*gate*gate*(3-2*gate)*roll*min(1,(1-abs(u))/.422)
        return h-w*(.044*u*u+.81*(fold+sqrt(fold*fold+.002))*.5)

    def panel(name,mat,start,end,count,drop=.46,opening=None):
        for side in ([-1,1] if opening else [0]):
            rings=[]
            for z in spacing(start,end,count):
                w,h,k=section(SECTIONS,z)
                inner=opening(z)/w if opening else 0
                def half(q):
                    us = [inner,.5*(inner+.586),.586,.642,.704,.919,.959,.987]
                    strip=[(q*w*u,crown(z,q*u),z) for u in us]
                    low=blend(k,h,drop)
                    strip.extend((q*w*u,y,z) for u,y in [
                        (1,crown(z,1)-.013),(.994,low+.018),
                        (.963,low),(.891,low-.008),(.80,low+.005),
                        (.745,h-.192*w),(.59,h-.139*w)])
                    return strip
                if not side:
                    row=half(-1)[:0:-1]+half(1)+[(0,h-.14*w,z)]
                else:
                    row=half(side)
                    row.extend([(side*inner*w,h-.15*w,z),
                                (side*inner*w,crown(z,inner)-.015,z)])
                    row[0]=(side*(w*inner+.008),crown(z,inner)-.003,z)
                rings.append(row)
            body(name,mat,rings,.004)

    # The headlamp is recessed behind the metal aperture, and the painted
    # lower cheeks wrap the nose beneath the light instead of a flat cap.
    lamp=[(-.84,.417),(-.72,.453),(.72,.453),(.84,.417),
          (.858,.292),(.66,.235),(-.66,.235),(-.858,.292)]
    body('Chisel nose bezel','darkmetal',[
        [(u*w,.354+(y-.354)*f,z) for u,y in lamp]
        for z,w,f in [(3.225,.258,1.02),(3.30,.245,1.06),(3.321,.232,1.0),
                      (3.328,.211,.866),(3.314,.194,.74),(3.275,.194,.74)]],closed=True)
    body('Recessed driving lamp','vent',[
        [(u*w,.354+(y-.354)*.85,z) for u,y in lamp]
        for w,z in [(.232,3.259),(.213,3.302)]])
    # Seat the optical cassette in the dark cavity behind the cut-off.
    # Each end of the guide returns into the recessed reflector.
    aperture = [(-.84,1),(.84,1),(1,.46),(1,-.36),(.854,-1),
                (-.854,-1),(-1,-.36),(-1,.46)]
    def bezel(name,mat,rings,closed=False):
        body(name,mat,[[(u*w,y+v*h,z) for u,v in aperture]
                       for z,w,y,h in rings],closed=closed)
    bezel('Sealed lamp cassette','edge',[(3.282,.164,.368,.066),
          (3.305,.163,.368,.058),(3.317,.151,.365,.053)])
    bezel('Reflector chamfer','metal',[(3.307,.152,.376,.037),
          (3.32,.158,.376,.035),(3.326,.15,.376,.028),(3.326,.144,.376,.023),
          (3.312,.134,.376,.019)],True)
    bezel('High intensity light pipe','dimcyan',[(3.313,.136,.377,.015),
          (3.319,.138,.377,.014),(3.322,.126,.377,.009)])
    bezel('Split lower valance','carbon',[(3.287,.144,.303,.029),
          (3.31,.14,.302,.022),(3.317,.123,.302,.014)])
    # A lower flange continues beneath the face of the lamp into the
    # folded vent jambs, sealing the cut ends of the induction chines.
    for q in (-1,1):
        body('Chisel reinforcing return','darkmetal',[
            [(q*w*u,blend(k,h,v),z) for u,v in [
                (.688,.106),(.834,.281),(.974,.32),(.988,.208),
                (.944,.155),(.772,.074)]]
            for z in [3.298,3.255,3.116,2.958,2.818]
            for w,h,k in [section(SECTIONS,z)]])
    panel('Chisel leading shroud','pearl',3.297,2.836,4,.31)
    panel('Bow service shroud','pearl',2.825,2.141,4,.66)
    panel('Front locked collar','accent',2.13,1.971,2,.17)
    panel('Rear collar land','pearl',1.963,1.84,1,.27)

    # Tapered, recessed cooling duct. The broad front collector feeds a
    # narrower series of cambered blades carried between two hollow rails.
    def throat(z):
        return blend(.086,.213,(z-.537)/1.291)
    panel('Split exchanger surround','pearl',1.828,.537,8,.685,throat)
    rings=[]
    for z in spacing(1.827,.532,4):
        w,h,k=section(SECTIONS,z)
        t=throat(z)
        rings.append([(u*(t+.012),h+v,z) for u,v in [
             (-1,-.012),(-.942,-.012),(-.88,-.127),(.88,-.127),
             (.942,-.012),(1,-.012),(.976,-.154),(-.976,-.154)]])
    body('Inner wall of exchanger','vent',rings)
    # The rolled collar returns under the two side shells. The front
    # corners have a larger radius than the taper at the trailing edge.
    profiles=[]
    for dx,dz,height in [(.017,.006,-.039),(.014,.011,-.003),(.006,.016,.009),
                         (-.011,.023,.014),(-.024,.038,.005),
                         (-.029,.044,-.015),(-.027,.042,-.101),(.011,.019,-.123)]:
        f,b=1.836-dz,.525+dz
        profile=[(f,.719),(f-.018,.928),(f-.045,1),(1.32,1),
                 (.948,1),(b+.043,1),(b+.012,.889),(b,.71)]
        profiles.append([(q*u*(throat(z)+dx),section(SECTIONS,z)[1]+height,z)
                         for q in (-1,1) for z,u in (profile if q==1 else profile[::-1])])
    body('Sponson inlet bell','pearl2',profiles,closed=True)
    for i in range(8):
        z0=1.695-.143*i
        body('Swept exchanger lamina','darkmetal',[
            [(u*(throat(z0+dz)-.013),section(SECTIONS,z0)[1]+dy-.012*u*u,
              z0+dz-.021*u*u) for dz,dy in [
             (.039,-.081),(.026,-.038),(.016,-.025),(-.004,-.022),
             (-.021,-.029),(-.065,-.108),(-.056,-.116),(-.012,-.054)]]
             for u in (-1,0,1)])
    for z,t,sign in [(1.831,.215,-1),(.534,.089,1)]:
        body('Collector end plate','vent',[
            [(u*t,section(SECTIONS,z)[1]+h,z+dz*sign) for dz,h in [
                 (-.015,-.028),(.011,-.024),(.032,-.048),(.025,-.125),
                 (-.012,-.129)]]
            for u in (-1,1)])
    # Aft skins are individual pressings. Vary the depth of the returns
    # so that the outer thermal vents are contained inside the planform.
    panel('Exchanger outlet shroud','pearl',.525,.217,2,.26)
    panel('Continuous number panel','pearl',.205,-1.026,12,.31)
    panel('Gusseted aft shoulder','pearl',-1.043,-1.67,4,.596)

    for q in (-1,1):
        for front,back in [(2.842,2.118),(1.939,.526),(-1.04,-1.685)]:
            rings=[]
            for z in spacing(front,back,5):
                w,h,k=section(SECTIONS,z)
                rings.append([(q*w*u,blend(k,h,t),z) for u,t in [
                    (.746,.73),(.91,.691),(.918,.614),(.873,.604),
                    (.858,.267),(.91,.237),(.916,.16),(.756,.157)]])
            body('Outer exchanger cradle','vent',rings)
            # Fold the upper and lower sills around the ends of each fin.
            for level in (.196,.649 if front>0 else .588):
                body('Gallery sill','edge',[
                    [(q*w*u,blend(k,h,level+dh),z) for u,dh in [
                        (.838,.041),(.967,.031),(.984,.006),(.967,-.029),
                        (.918,-.047),(.827,-.04)]]
                    for z in spacing(front,back,2)
                    for w,h,k in [section(SECTIONS,z)]],smooth=False)
            # End castings continue the lower rail up the wall of the vent;
            # the hollow frame remains behind the adjacent ceramic roll.
            for z,sign in [(front,-1),(back,1)]:
                body('Folded intake jamb','darkmetal',[
                    [(q*w*u,blend(k,h,t),z+sign*v) for u,v in [
                        (.752,-.022),(.953,-.018),(.984,.002),(.985,.015),
                        (.95,.031),(.786,.033)]]
                    for t in (.151,.654)
                    for w,h,k in [section(SECTIONS,z)]],smooth=False)
            if front>0:
                # Staggered inner passages run behind the lateral foils.
                # The return face catches the cool light between the blades.
                for t in (.389,.507):
                    body('Heat exchanger core rail','edge',[
                        [(q*w*u,blend(k,h,t+dh),z) for u,dh in [
                            (.793,-.022),(.848,-.021),(.875,-.011),(.881,.002),
                            (.861,.024),(.816,.029)]]
                        for z in spacing(front-.015,back+.015,3)
                        for w,h,k in [section(SECTIONS,z)]],smooth=False)
            blades=5 if front>2 else 8 if front>0 else 4
            for z in spacing(front-.082,back+.079,blades-1):
                if q<0 and (.526<z<.95 or -1.674<z<-1.25):
                    continue
                # Fold the nose back on itself. The shallow crown catches
                # a narrow highlight, leaving the return in shadow.
                body('Canted side cooling foil','darkmetal',[
                    [(q*w*u,blend(k,h,t),z+offset+v) for u,v in [
                      (.829,-.061),(.947,-.029),(.975,-.016),(.983,.007),
                      (.974,.022),(.939,.023),(.894,.009),(.823,-.026)]]
                    for offset,t in [(-.063,.169),(.026,.431),(.067,.669 if front>0 else .61)]
                    for w,h,k in [section(SECTIONS,z+offset)]])
    for z in (.73,-1.46):
        # Mount the cross braces to a solid bearing plate, clear of the fins.
        body('Spar socket','darkmetal',[
            [(-section(SECTIONS,z+v)[0]*u,y,z+v) for u,y in [
                (.672,.183),(.953,.175),(1.025,.226),(1.025,.427),
                (.961,.489),(.757,.529),(.66,.461)]]
            for v in (-.179,.179)],.012)

    # The skid does not float below the hull. Shallow transverse shoes key
    # into the central rib; the active surface establishes the hover datum.
    body('Induction keel','darkmetal',[
        [(u,y,z) for u,y in [(-.139,.122),(.139,.122),(.122,.040),(.081,.019),
                             (-.081,.019),(-.122,.040)]]
        for z in (1.603,1.467,-1.636,-1.734)])
    body('Skid status line','dimcyan',[
        [(u,y,z) for u,y in [(-.023,.026),(.023,.026),(.017,.011741666),
                             (-.017,.011741666)]]
        for z in (1.33,-1.54)])
    for z in (1.404,.83,-.956,-1.517):
        body('Keel grooved return','edge',[
            [(u,y,z+v) for u,y in [(-.15,.088),(-.118,.035),(-.068,.016),
            (.068,.016),(.118,.035),(.15,.088),(.14,.118),(-.14,.118)]]
            for v in (-.023,.023)],smooth=False)

    # Outboard sacrificial rubbing strip, let into a black elastomer plinth.
    for name,mat,shape in [
        ('Recessed flank rub rail','edge',
         [(-.097,.045),(-.024,.045),(-.009,.028),(-.009,-.027),(-.037,-.045),(-.10,-.045)]),
        ('Forged rail insert','darkmetal',
         [(-.038,.023),(-.007,.022),(0,.012),(0,-.012),(-.012,-.019),(-.037,-.022)])]:
        body(name,mat,[[(w+u,y+v,z) for u,v in shape] for z,w,y in [
                (.332,.477,.26),(.25,.493,.255),(-.46,.524,.246),
                (-.76,.531303139,.245),(-.96,.525,.271),(-1.098,.502,.344)]])
    # The flush latch is set below the crest of a two-step perimeter lip.
    # The relief follows the curved outboard wall of the numbered panel.
    hatch=[(.116,.543),(.052,.574),(-.519,.574),(-.803,.535),(-.914,.435),
           (-.851,.378),(-.081,.378),(.093,.436)]
    def side_point(z,y,depth):
        return (section(SECTIONS,z)[0]+depth,y,z)
    body('Outboard service rebate','darkmetal',[
        [side_point(blend(-.36,z,r),blend(.47,y,r),depth) for z,y in hatch]
        for r,depth in [(1,-.029),(1,.008),(.95,.017),(.831,.017),(.79,.007),
                        (.79,-.025)]],closed=True,smooth=False)
    body('Flush service hatch','edge',[
        [side_point(blend(-.36,z,r),blend(.47,y,r),depth) for z,y in hatch]
        for r,depth in [(.85,-.021),(.85,.011)]],smooth=False)
    for offset in (.473,.516):
        body('Side panel extraction rib','metal',[
            [side_point(z,offset+dy+.06*(z+.38),depth) for depth,dy in [
                (.006,-.009),(.015,-.009),(.019,-.003),(.018,.006),(.008,.009)]]
            for z in (-.213,-.437,-.649)],smooth=False)
    body('Service catch','accent',[
        [side_point(z,y,depth) for z,y in [(-.024,.452),(-.118,.452),(-.103,.518),(-.034,.518)]]
        for depth in (.005,.019)],.003)
    # The aft cowling rises over the cold side of the pressure sleeve,
    # running out onto an inset graphite gasket ahead of the expansion race.
    body('Engine transom skirt','carbon',[
        [(w*u,blend(k,h,v),z) for u,v in [
            (-.727,0),(-.97,.151),(-1,.228),(-1,.717),(-.971,.802),
            (-.71,.965),(-.585,1),(.585,1),(.71,.965),(.971,.802),
            (1,.717),(1,.228),(.97,.151),(.727,0)]]
        for z,w,h,k in [(-1.635,.428,.681,.144),(-1.687,.432,.689,.118),
                        (-1.99,.438,.83,.12),(-2.321,.413,.852,.149)]],.008)
    # Separate saddle halves carry a narrow duct below their inboard hems.
    # The warm clips are captive in the duct and follow the changing crown.
    saddles=[
        (-1.68,.461,.754,.528,.051),(-1.705,.455,.771,.546,.065),
        (-1.858,.454,.894,.617,.087),(-1.91,.451,.912,.628,.101),
        (-2.136,.452,.922326982,.685,.113),(-2.224,.449,.917,.679,.116),
        (-2.387,.436,.904,.662,.118)]
    for q in (-1,1):
        body('Formed propulsion cover','pearl2',[
            [(q*u,h+v,z) for u,v in [
                (slot,-.076),(slot,-.013),(slot+.008,-.003),(slot+.021,0),
                (.519*w,-.003),(.602*w,-.008),(.639*w,-.018),(.666*w,-.033),
                (.934*w,-.128),(.988*w,-.156),(.998*w,-.173),(.994*w,k-h+.021),(.976*w,k-h+.008),
                (.937*w,k-h),(.853*w,k-h+.008),(.697*w,-.113),(.53*w,-.072)]]
            for z,w,h,k,slot in saddles])
        # A floating coupling allows the trailing cover to expand relative
        # to the cold casing. The sloping return nests within the cover hem.
        socket=[(-.283,.069),(-.213,.116),(.135,.116),(.243,.083),(.291,.038),
                (.274,-.078),(.223,-.115),(-.189,-.115),(-.282,-.079)]
        body('Cold casing socket','darkmetal',[
            [(q*(depth-.108*(dz*r)**2),.487+r*dy,-2.062+r*dz) for dz,dy in socket]
            for r,depth in [(1,.396),(1,.448),(.925,.458),(.785,.458),
                            (.736,.447),(.736,.402)]],closed=True,smooth=False)
        body('Casing isolator pad','edge',[
            [(q*(depth-.108*(dz*r)**2),.487+r*dy,-2.062+r*dz) for dz,dy in socket]
            for depth,r in [(.409,.856),(.45,.793)]],smooth=False)
        body('Heat expansion link','metal',[
            [(q*depth,.487+dy*r,-2.062+dz*r) for dz,dy in [
                (-.193,.013),(-.152,.041),(.147,.041),(.193,.017),
                (.193,-.017),(.152,-.041),(-.134,-.041),(-.193,-.017)]]
            for depth,r in [(.436,1),(.46,1),(.466,.926)]],smooth=False)
        for z in (-2.205,-1.919):
            body('Link anchor','darkmetal',[
                [(q*depth,.487+r*sin(a*pi/5),z+r*cos(a*pi/5)) for a in range(10)]
                for depth,r in [(.463,.02),(.47,.019),(.47,.009),(.461,.009)]],
                closed=True,smooth=False)
    body('Exhaust bypass duct','vent',[
        [(u*(slot+.018),h+v,z) for u,v in [
            (-1,-.023),(-.845,-.024),(-.761,-.046),(.761,-.046),
            (.845,-.024),(1,-.023),(.985,-.102),(-.985,-.102)]]
        for z,w,h,k,slot in saddles])
    body('Stepped heat shield','darkmetal',[
        [(u*slot,h+v,z) for u,v in [(-.7,-.051),(-.74,-.028),(-.512,-.017),
            (.512,-.017),(.74,-.028),(.7,-.051)]]
        for z,w,h,k,slot in saddles])
    for z in (-1.868,-2.271):
        w,h,k,slot=section(saddles,z)
        body('Shield clamp','metal',[
            [(u*slot,h+v,z+t) for u,v in [
                (-1,-.03),(-.98,-.012),(-.62,-.009),(.62,-.009),(.98,-.012),
                (1,-.03),(.79,-.046),(-.79,-.046)]]
            for t in (-.02,.02)],.003)
    body('Drive cover seal','edge',[
        [(u*w,h+v,z) for u,v in [(-.97,-.187),(-.61,-.021),(-.56,0),(.56,0),
                                  (.61,-.021),(.97,-.187),(.90,-.21),(-.90,-.21)]]
        for z,w,h in [(-2.347,.437,.892),(-2.414,.423,.89),(-2.433,.403,.864)]])
    body('Flank brass insert','accent',[
        [(w*u,crown(z,u)+v,z) for u,v in [
            (.52,-.011),(.52,.002),(.585,.004),(.644,.004),(.697,.003),(.737,.002),
            (.737,-.016),(.68,-.018),(.577,-.016)]]
        for z in spacing(-1.088,-1.626,4) for w,_,_ in [section(SECTIONS,z)]])

    # Service latches sit on the flat of the crown, inside the fold.
    for u,z in [(-.42,2.226),(.42,2.226),(-.52,1.894),(.52,1.894),
                (-.46,.32),(.46,.32),(-.50,-.144),(.50,-.144),
                (-.44,-1.154),(.42,-1.154)]:
        w,h,k=section(SECTIONS,z)
        body('Ceramic captive latch','darkmetal',[
            [(u*w+r*cos(a),crown(z+r*sin(a),u+r*cos(a)/w)+dy,z+r*sin(a))
             for a in [j*pi/4 for j in range(8)]]
            for r,dy in [(.017,-.009),(.016,.003),(.009,.004),(.006,.001)]],smooth=False)


def bridges(mesh,s):
    # Raised roots on the center tub. Faces follow the sweep between the
    # offset attachment pads, and the lower diagonal leaves a triangular gap.
    for z in (.845,-1.296):
        def rail(name,mat,rows,profile):
            sweep(mesh,name,mat,[[(s*x,y+dy,z+offset+dz) for dy,dz in profile]
                                for x,y,offset in rows])
        rail('Open channel cross bridge','darkmetal',[
            (.271,.271,0),(.444,.304,-.026),(.733,.301,-.102),(.991,.249,-.174)],
            [(.055,.104),(.072,.076),(.073,-.066),(.048,-.096),
             (-.049,-.086),(-.072,-.055),(-.071,.076),(-.06,.099)])
        rail('Open channel diagonal','carbon',[
            (.255,.229,-.521),(.444,.22,-.426),(.819,.24,-.147),(.931,.265,-.126)],
            [(.03,.049),(.043,.026),(.043,-.035),(.024,-.05),
             (-.023,-.049),(-.042,-.023),(-.04,.041)])
        rail('Bridge bearing flange','metal',[
            (.353,.315,-.012),(.492,.333,-.038),(.715,.33,-.099),(.868,.312,-.14)],
            [(.022,.057),(.056,.044),(.058,-.035),(.032,-.053),(-.01,-.041),(-.01,.047)])
        # The twin outboard cheeks terminate in a turned vertical bearing.
        # The sloped inner fairing spreads the load into the monocoque.
        rail('Wing box inner shoulder','pearl2',[
            (.323,.345,-.01),(.422,.351,-.018),(.49,.346,-.039),
            (.561,.334,-.052),(.636,.316,-.079)],[
            (.014,.121),(.074,.114),(.104,.068),(.107,-.019),
            (.061,-.132),(-.036,-.134),(-.088,-.074),(-.087,.079)])
        # Swaged cuff around the inboard socket with a polished bevel.
        rail('Bridge socket','darkmetal',[
            (.398,.335,-.018),(.429,.341,-.021),(.472,.337,-.032),(.49,.334,-.037)],[
            (.064,.139),(.108,.111),(.128,.052),(.119,-.075),
            (.049,-.147),(-.06,-.143),(-.102,-.074),(-.098,.103)])
        rail('Socket shoulder','metal',[
            (.456,.338,-.026),(.463,.337,-.030),(.481,.335,-.035)],[
            (.066,.14),(.111,.112),(.128,.054),(.12,-.077),
            (.053,-.147),(-.025,-.142),(-.034,.125)])
        rail('Bearing sleeve','carbon',[
            (.538,.302,-.053),(.651,.305,-.073),(.741,.298,-.099),(.804,.28,-.12)],[
            (.072,.119),(.114,.054),(.114,-.032),(.075,-.115),
            (-.055,-.126),(-.09,-.079),(-.089,.086),(-.061,.12)])
        for mat,rows in [
            ('metal',[(.389,.096),(.429,.101),(.438,.091),(.438,.068),(.39,.06)]),
            ('darkmetal',[(.41,.08),(.443,.054),(.444,.034),(.417,.031)])]:
            sweep(mesh,'Trunnion seat',mat,[
                [(s*(.687+r*cos(t*pi/6)),y,z-.087+r*sin(t*pi/6)) for t in range(12)]
                for y,r in rows],closed=True,smooth=False)
        for x,y,offset in [(.441,.297,-.025),(.758,.294,-.103)]:
            rail('Spar ferrule','edge',[(x+dx,y,offset-dx*.24) for dx in (-.026,.026)],
                 [(.073,.112),(.104,.069),(.10,-.068),(.058,-.113),
                  (-.067,-.10),(-.101,-.052),(-.101,.062),(-.063,.107)])


# The folded canopy has a broad center and a tighter tumblehome at the sills.
# Width, sill elevation and glazing crown are independent curves.
GLASS = [
    (1.025,.189,.487,.503),(.926,.237,.505,.56),(.642,.294,.536,.687),
    (.318,.326,.554,.778),(.02,.331,.563,.812),(-.38,.317,.57,.797),
    (-.64,.293,.583,.753),(-.84,.252,.589,.685),(-.987,.203,.59,.607)]


def capsule(mesh):
    def shell(name,mat,shape,stations,radius=0):
        sweep(mesh,name,mat,[[(w*u,blend(k,h,t),z) for u,t in shape]
                             for z,w,h,k in stations],radius)

    # Flat chisel prow and central keel extend into the low radiator transom.
    shell('Recessed central cockpit bridge','carbon',
          [(-.942,.83),(-.727,.984),(-.56,1),(.56,1),(.727,.984),(.942,.83),
           (.98,.72),(.888,.167),(.72,.028),(.575,0),(-.575,0),(-.72,.028),
           (-.888,.167),(-.98,.72)],[
        (1.333,.224,.357,.139),(1.148,.355,.4,.097),(.81,.428,.411,.086),
        (.31,.455,.395,.08),(-.375,.449,.397,.08),(-.807,.414,.457,.086),
        (-1.158,.369,.584,.097),(-1.664,.336,.487,.102),
        (-2.261,.292,.394,.118),(-2.788,.252,.37,.128)])
    # The prow is a duct. Its composite lip turns back under the
    # ceramic hood and into the keel on either side of the opening.
    chin = [(-.74,1),(.74,1),(.918,.91),(1,.69),(.899,.204),
            (.724,.021),(.569,0),(-.569,0),(-.724,.021),(-.899,.204),
            (-1,.69),(-.918,.91)]
    sweep(mesh,'Prow diffuser','carbon',[
        [(x*w,blend(bottom,top,y),z+.024*y) for x,y in chin]
        for z,w,top,bottom in [(1.217,.32,.407,.118),(1.313,.266,.391,.121),
            (1.376,.237,.387,.133),(1.402,.226,.378,.149),
            (1.406,.212,.359,.168),(1.376,.201,.351,.187),
            (1.327,.192,.333,.196)]],closed=True)
    shell('Ceramic cockpit brow','pearl',
          [(-1,.42),(-.953,.72),(-.648,.918),(-.544,.972),(0,1),(.544,.972),
           (.648,.918),(.953,.72),(1,.42),(.883,.004),(-.883,.004)],[
        (1.346,.218,.402,.374),(1.313,.246,.417,.361),
        (1.206,.305,.463,.347),(1.084,.366,.508,.339),(1.011,.38,.523,.336)],.004)
    shell('Recessed center prow','vent',chin,[
        (1.353,.217,.367,.158),(1.295,.227,.373,.159)])
    for q in (-1,1):
        sweep(mesh,'Prow cheek','pearl2',[
            [(q*(w+u),y+v,z) for u,v in [(-.07,-.087),(-.006,-.064),(.016,-.04),
                                         (.021,.024),(-.009,.053),(-.047,.046)]]
            for z,w,y in [(1.304,.252,.313),(1.23,.306,.325),(1.135,.337,.341),
                          (1.011,.366,.367),(.932,.384,.372)]])
    sweep(mesh,'Machined chin frame','darkmetal',[
        [(x*w,blend(b,h,y),z+.024*y) for x,y in chin]
        for z,w,b,h in [(1.359,.206,.168,.36),(1.389,.21,.174,.355),
                        (1.393,.201,.182,.349),(1.381,.19,.194,.34)]],closed=True)
    for i,y in enumerate((.209,.25,.291,.332)):
        w=.162+.011*i
        sweep(mesh,'Prow return','darkmetal',[
            [(u*w,y+h,z+.009*(1-u*u)) for z,h in
             [(1.341,.014),(1.377,.009),(1.383,.004),(1.38,-.004),
              (1.352,-.012),(1.339,-.008)]] for u in (-1,0,1)])

    def glass(t,z,dy=0):
        w,b,h=section(GLASS,z)
        a=t*pi*.5
        return (w*sin(a),blend(b,h,max(0,cos(a))**.649)+dy,z)

    zs=spacing(1.024,-.985,35)
    us=spacing(-1,1,22)
    n=len(us)
    faces=[(i,i+1,i+n+1,i+n) for i in range(n*(len(zs)-1)) if i%n!=n-1]
    mesh('Low smoked flight canopy',[glass(u,z) for z in zs for u in us],faces,'glass',smooth=True)
    # A dark peripheral seal beds each ceramic cheek into the tub.
    for s in (-1,1):
        sweep(mesh,'Sill joint','carbon',[
            [(s*(w+u),y+v,z) for u,v in [
                (.016,-.126),(.12,-.079),(.132,-.105),(.081,-.226),(-.061,-.237)]]
            for z in spacing(1.026,-.963,16) for w,y,h in [section(GLASS,z)]])
        for name,mat,shape in [
            ('Glazing saddle','edge',[(-.048,-.174),(-.028,-.031),(-.008,.01),
                (.012,.018),(.048,.012),(.073,-.03),(.08,-.20)]),
            ('Pearl gunwale','pearl',[(.035,-.017),(.049,.016),(.067,.018),
                (.117,.007),(.136,-.019),(.14,-.056),(.117,-.093),(.021,-.104)]),
            ('Bonded frame return','machined',[(.018,.009),(.021,.02),
                (.027,.02),(.03,.009)]),
        ]:
            sweep(mesh,name,mat,[[(s*(w+u),b+dy,z) for u,dy in shape]
                  for z in spacing(.99,-.981,19) for w,b,h in [section(GLASS,z)]])
        # The windscreen surround returns over the exposed ends of the
        # coaming where the cockpit cheeks meet the forward cross bridge.
        sweep(mesh,'Windscreen corner shoe','darkmetal',[
            [(s*(x+dx),y+dy,z) for x,y in [
                (.204,.482),(.217,.52),(.236,.527),(.287,.521),(.325,.51),
                (.352,.489),(.382,.442),(.391,.416),(.379,.372),(.34,.339),(.215,.354)]]
            for z,dx,dy in [(1.019,-.006,-.007),(1.009,0,0),(.978,.002,.004),
                            (.969,-.003,-.008)]],smooth=False)
        sweep(mesh,'Quarter light post','edge',[
            [glass(s*(.613+u),z,h) for u,h in [(-.026,-.008),(-.021,.006),(.016,.008),(.023,-.008)]]
            for z in spacing(.918,-.822,20)])
    for z,retreat in [(.949,.159),(-.501,.224),(-.806,.099)]:
        sweep(mesh,'Canopy arch','carbon',[
            [glass(t,z+dz-retreat*t*t,dy) for dz,dy in [
                (-.032,-.009),(-.025,.01),(.011,.012),(.031,.003),(.03,-.013)]]
            for t in us])

    shell('Low belt catch','metal',[(-1,.194),(-.78,.978),(.78,.978),(1,.194),(.76,0),(-.76,0)],
          [(.185,.071,.452,.415),(.122,.064,.471,.425)],.004)
    shell('Suspended racing bucket','edge',
          [(-.98,.27),(-.95,.948),(-.843,1),(-.696,.952),(-.612,.441),(.612,.441),
           (.696,.952),(.843,1),(.95,.948),(.98,.27),(.69,0),(-.69,0)],[
        (.292,.211,.492,.346),(.064,.232,.532,.357),(-.198,.241,.596,.383),
        (-.345,.233,.694,.46),(-.443,.21,.707,.581)],.008)
    shell('Head restraint','carbon',
          [(-.94,.218),(-.985,.822),(-.663,.98),(.663,.98),(.985,.822),(.94,.218),
           (.704,.05),(-.704,.05)],[(-.359,.127,.728,.611),(-.412,.131,.742,.619),
                                      (-.499,.113,.736,.62)],.009)
    for s in (-1,1):
        sweep(mesh,'Orange harness webbing','accent',[
             [(s*(x+u),y+v,z) for u,v in [(-.028,.009),(.025,.009),(.029,-.009),(-.028,-.009)]]
             for z,x,y in [(.172,.048,.413),(.07,.066,.451),(-.202,.087,.494),(-.344,.108,.593),
                          (-.415,.122,.665),(-.462,.127,.667)]])
        sweep(mesh,'Cockpit sidepod','carbon',[
             [(s*(x+u),y+v,z) for u,v in [(-.038,.024),(.024,.029),(.046,-.012),
                                          (.024,-.068),(-.049,-.073)]]
             for z,x,y in [(.686,.22,.518),(.342,.245,.534),(-.088,.247,.516)]])
        for z in (.164,.244,.324):
            sweep(mesh,'Console switch','metal',[
                 [(s*x,y,z+v) for x,y in [(.226,.552),(.235,.572),(.251,.571),(.259,.552)]]
                 for v in (-.015,.015)])
        sweep(mesh,'Yoke grip','edge',[
             [(s*(x+u),y,z+v) for u,v in [(-.022,.022),(.022,.022),(.026,-.012),
                                           (.017,-.026),(-.017,-.026)]]
             for x,y,z in [(0,.469,.506),(.127,.513,.415),(.138,.606,.395)]])
    shell('Instrument shroud','edge',
          [(-1,.424),(-.789,.928),(-.528,.999),(.528,.999),(.789,.928),(1,.424),
           (.834,0),(-.834,0)],[(.719,.141,.594,.355),(.556,.202,.626,.437),
                                (.481,.178,.617,.489)],.011)
    shell('Instrument illumination','dimcyan',
          [(-1,1),(1,1),(1,0),(-1,0)],[(.479,.108,.596,.585),(.49,.108,.596,.585)])

    bridge=[(-.886,.374,.646,.432),(-.964,.381,.658,.473),
            (-1.047,.372,.654,.463),(-1.221,.363,.634,.432),
            (-1.47,.342,.603,.397)]
    crown=[(-1,.379),(-.94,.607),(-.718,.917),(-.616,.978),(0,1),
           (.616,.978),(.718,.917),(.94,.607),(1,.379),(.878,0),(-.878,0)]
    shell('Canopy afterpiece','carbon',crown,bridge[:3],.004)
    shell('Cockpit brass band','accent',crown,bridge[2:4],.003)
    shell('Radiator header','pearl2',crown,bridge[3:],.004)

    def radiator(z):
        return .6+.158*(z+1.47)
    for s in (-1,1):
        sweep(mesh,'Radiator rails','pearl2',[
            [(s*(u*w),radiator(z)+dy,z) for u,dy in [
                (.548,-.163),(.548,-.008),(.605,0),(.745,-.015),
                (.967,-.071),(.998,-.113),(.877,-.172)]]
            for z,w in [(-1.473,.34),(-2.197,.292),(-2.565,.263)]])
    # The heat outlet flares smoothly into the two longitudinal rails.
    def flare(z):
        return .183+.039*(z+1.47)
    rows=[]
    for dx,dt,h in [(.024,.006,-.076),(.017,.011,-.008),(.004,.017,.007),
                    (-.017,.031,.008),(-.034,.041,-.010),(-.04,.045,-.065)]:
        f,b=-1.463-dt,-2.57+dt
        profile=[(f,.748),(f-.013,.926),(f-.047,1),(b+.044,1),(b+.015,.937),(b,.74)]
        rows.append([(s*u*(flare(z)+dx),radiator(z)+h,z)
                     for s in (-1,1) for z,u in (profile if s==1 else profile[::-1])])
    sweep(mesh,'Spine rolled surround','pearl2',rows,closed=True)
    for z in spacing(-1.57,-2.452,8):
        sweep(mesh,'Tail radiator foil','darkmetal',[
            [(u*(flare(z)-.018),radiator(z)+dy-.008*u*u,z+v-.018*u*u)
             for v,dy in [(.052,-.069),(.034,-.037),(.014,-.022),(-.014,-.017),
                          (-.032,-.021),(-.038,-.031),(-.024,-.043),(.019,-.077)]]
            for u in (-1,0,1)])
    shell('Radiator closure','darkmetal',crown,[
        (-2.564,.262,.428,.216),(-2.692,.256,.414,.187),(-2.791,.234,.395,.175)],.007)
    sweep(mesh,'Tail light bezel','metal',[
        [(x*r,.304+dy*r,z) for x,dy in [
            (-.148,.037),(.148,.037),(.181,.011),(.163,-.042),
            (-.163,-.042),(-.181,.011)]]
        for r,z in [(1.05,-2.774),(1.05,-2.799),(.957,-2.808),(.85,-2.807),(.82,-2.777)]],
        closed=True,smooth=False)
    shell('Rear identification slit','dimcyan',[(-1,1),(1,1),(1,0),(-1,0)],
          [(-2.775,.141,.312,.296),(-2.797,.141,.312,.296)])


def build_airframe(mesh):
    capsule(mesh)
    for s in (-1,1):
        sponson(mesh,s)
        bridges(mesh,s)
