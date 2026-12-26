"""Needle 10. Reclined station, swept control decks and a V-section yoke."""
import workshop as w
from enclosure import Hood
import optics

colors=('623794','301b46','d3b5ff')
EYE=(.866,.11)
PIVOT=(0,.383,-.299)
PARTS={
    'Spear porcelain cap','Prow service panel','Cheek plate','Forward shoulder',
    'Inner intake carrier','Outboard intake knuckle','Intake bellmouth','Air trumpet',
    'Intake dark well','Intake curved vane','Intake vane nose','Recessed quarter turn',
    'Prow wear cap','Thermal nose joint','Axial nose stiffener','Prow inlay recess',
    'Lower prow pinstripe','Windscreen bedding','Composite flight tub',
    'Canopy perimeter gasket','Polished canopy channel','Latch shoe',
    'Reclining seat shell','Head restraint pad','Violet shoulder harness',
    'Canard seating collar','Forward canard','Foreplane end plate','Carbon leading edge',
    'Leading edge flash','Trailing edge seal','Canard root fairing','Scalloped instrument hood'
}


def build():
    # Satin anodised rail with a narrower polished return at the glazing seal.
    rail=w.paint['Lacquer'].node_tree.nodes.get('Principled BSDF').inputs
    rail['Metallic'].default_value=.624
    rail['Roughness'].default_value=.317
    rail['Coat Weight'].default_value=.28
    rail['Coat Roughness'].default_value=.216
    hood=Hood('needle',EYE)
    hood.install('needle',PARTS)
    hood.lining('Lacquer')
    w.column(PIVOT)
    w.footwell(.616,.978,.261)
    # Curved lower pan, with the pilot's legs below the line of the prow.
    w.shell('Pressure cell','Carbon',[(0,y,h,b,.16) for y,h,b in
            [(-.57,-.289,.259),(-.3,-.37,.296),(.083,-.406,.34),
             (.317,-.406,.335),(.801,-.388,.277),(1.01,-.372,.225)]],
            [(-1,1),(-.891,1),(-.802,-.752),(-.574,-.871),(.574,-.871),(.802,-.752),
             (.891,1),(1,1),(.868,-.77),(.617,-1),(-.617,-1),(-.868,-.77)])
    w.block('Lap latch','Steel',(0,.013,-.33),(.092,.063,.042),.005,.008)
    # Twin channels under the windscreen continue the shoulder panel breaks.
    w.shell('Deck','Graphite',[(0,y,h,b,d) for y,h,b,d in [
          (.603,-.275,.237,.094),(.86,-.286,.249,.085),(1.071,-.309,.216,.071),
          (1.243,-.332,.141,.07),(1.469,-.347,.024,.063)]],
          [(-1,-1),(-1,.4),(-.68,.96),(-.47,1),(.47,1),(.68,.96),(1,.4),(1,-1)])
    for s in (-1,1):
        wing(s)
    cluster()
    with w.steering(PIVOT):
        yoke()
    # Bright sky reflected off the violet rails. The paint atlas on the
    # exterior remains the sole source of the nose's clearcoat and normals.
    optics.bake(hood,(.324,.168,.659))


def wing(s):
    # The longitudinal shoulder bends into the corner of the binnacle.
    shell=[(.285,-.267,-.255,.041,.053),(.3,.104,-.226,.041,.059),
           (.318,.275,-.197,.026,.049),(.313,.416,-.188,.024,.044),
           (.301,.49,-.19,.029,.043),(.256,.602,-.193,.058,.043),(.186,.794,-.212,.067,.032),
           (.143,1.008,-.233,.062,.023),(.087,1.235,-.261,.031,.011)]
    w.shell('Formed shoulder','Carbon',shell,[(-.96,-.76),(-1,.231),(-.84,.667),
           (-.582,.928),(-.327,1),(.57,.99),(.845,.667),(1,.03),(.923,-1)],s)
    w.shell('Violet spline','Lacquer',shell,[(-.697,.866),(-.582,.96),(-.323,1.028),
           (-.124,1.022),(-.072,.907),(-.41,.693)],s)
    w.shell('Recessed brightwork','Steel',shell,[(-.138,1.018),(-.062,1.04),
           (.08,1.028),(.101,.946),(-.127,.95)],s)
    w.shell('Blade reveal','Steel',shell,[(-.965,.386),(-.908,.632),
           (-.791,.771),(-.694,.588),(-.951,.246)],s)
    w.shell('Blade key','Alloy',shell,[(-.866,.689),(-.813,.754),
           (-.764,.791),(-.639,.677)],s)
    # Each deck carries a canted rotary control, travel scale and brake lever.
    with w.local((.26*s,.521,-.227),(-.551,0,-s*.78),.87):
        outline=[(-.088,.055),(-.068,.073),(.055,.069),(.092,.033),
                 (.093,-.044),(.078,-.062),(-.053,-.071),(-.087,-.042)]
        for mat,y,k,thick in [('Carbon',-.018,1.083,.132),('Steel',-.031,1,.035),
                             ('Seal',-.037,.951,.018),('Graphite',-.038,.899,.008)]:
            w.panel('Trim deck',mat,[(s*x*k,h*k) for x,h in outline],y,thick,.005)
        w.encoder(-s*.041,-.039,.003,.018)
        for j in range(15):
            with w.local((-s*.041,-.039,.003),(0,s*(j-7)*.31,0)):
                w.block('Tick','PilotLight' if j==7 else 'Alloy',(0,0,.03),
                        (.0016,.001,.006 if j%2==0 else .0035),0)
        w.block('Brake gate','Seal',(s*.022,-.042,-.002),(.068,.016,.093),.005,.008)
        for x in [-.023,.023]:
            w.block('Guide','Steel',(s*(.022+x),-.052,0),(.009,.019,.081),.003,.005)
            w.screw(s*(.022+x),-.063,-.021,.003)
        w.block('Clevis','Alloy',(s*.022,-.057,.021),(.053,.018,.016),.004)
        with w.local((s*.022,-.06,.018),(-.48,0,0)):
            w.block('Roller','Steel',(0,0,-.014),(.03,.026,.041),.005,.006)
            w.block('Pull tab','Alloy',(0,-.012,-.031),(.039,.018,.026),.003,.005)
            w.block('Release','Lacquer',(0,-.022,-.031),(.031,.006,.017),.002,.003)
            w.block('Detent','PilotLight',(0,-.025,-.031),(.017,.0015,.0017),.0003)
        for i in range(3):
            w.block('Travel scale','Alloy',(s*.061,-.039,-.014+i*.013),(.009,.002,.0016),0)
        for i in range(5):
            w.block('Pilot lamps','PilotLight' if i<2 else 'Steel',(s*(.001+i*.01),-.039,.048),(.006,.004,.0025),.0006)
        for x,z in [(-.064,.048),(.07,-.037),(-.056,-.041)]:
            w.screw(x*s,-.039,z,.004)
    # Clamp the brake circuit under the edge of the selector. Both ends
    # terminate in real collars, the lower one on the bulkhead by the pedal.
    with w.local((s*.268,.492,-.293),(-.18,0,-s*.58)):
        w.block('Cable gland','Carbon',(0,.017,0),(.087,.081,.043),.005,.009)
        w.block('Crimp plate','Steel',(0,-.024,.001),(.067,.011,.03),.002,.006)
        for u in [-.025,.025]:
            w.screw(u,-.03,.001,.004)
        w.cap('Ferrule','Alloy',0,-.029,0,.016,.009,24)
        w.cap('Strain relief','Seal',0,-.038,0,.014,.008,20)
    w.tube('Pedal line','Steel',[(s*.247,.458,-.284),(s*.241,.446,-.294),
           (s*.24,.446,-.323),(s*.253,.483,-.345),
           (s*.224,.59,-.345),(s*.135,.916,-.393),(s*.135,.967,-.405)],.0105,5,16)
    w.cap('Pressure port','Steel',s*.135,.952,-.401,.022,.014)


def cluster():
    with w.local((0,.514,-.221),(-.381,0,0)):
        profile=[(-.185,.033),(-.134,.072),(-.041,.084),(.041,.084),(.134,.072),
                 (.185,.033),(.164,-.059),(.079,-.077),(-.079,-.077),(-.164,-.059)]
        for mat,y,k,thick in [('Carbon',-.004,1.079,.139),('Lacquer',-.013,1.016,.036),
                              ('Steel',-.019,.978,.022),('Seal',-.026,.934,.021)]:
            w.panel('Visor',mat,[(x*k,h*k) for x,h in profile],y,thick,.005)
        with w.local((0,-.027,0)):
            w.display(.278,.094)
        w.revs(.007,.013,-.028,.061,-.0013,True)
        for s in (-1,1):
            w.screw(s*.154,-.025,.012,.005)
            w.screw(s*.146,-.025,-.038,.004)
        w.plate('NEEDLE 10',(-.099,-.027,-.058),(0,0,0),.53)


def socket():
    # A soft radius around the face, tangent to the overmould at the rear.
    def rim(y,r):
        return [(x+r*w.cos(a),y,z-r*w.sin(a)) for j,(x,z) in
                enumerate([(.009,-.037),(-.009,-.037),(-.009,.037),(.009,.037)])
                for a in w.np.linspace(j*w.pi/2,(j+1)*w.pi/2,9)]
    w.loft('Grip socket','Graphite',[rim(y,r) for y,r in [
            (-.024,.012),(-.024,.014),(-.0238,.016),(-.0229,.0185),(-.021,.021),
            (-.018,.023),(-.014,.024),(.006,.024),(.015,.022),(.023,.015)]])
    w.loft('Parting bead','Steel',[rim(y,r) for y,r in [
            (-.016,.0235),(-.015,.0243),(-.012,.0243),(-.011,.0238)]],loop=True)


def yoke():
    w.lathe('Steering spindle','Steel',(0,.002,0),
            [(-.027,.047),(-.023,.051),(-.014,.049),(.009,.051),(.034,.036)],36)
    w.cap('Recess','Graphite',0,-.025,0,.044,.005,32)
    w.cap('Shield','Carbon',0,-.029,0,.032,.004,32)
    w.badge(-.034,0)
    for s in [-1,1]:
        blade=[(.022,-.021),(.028,.026),(.066,.021),(.13,.071),(.15,.038),(.107,-.008),(.062,-.025)]
        w.panel('Fork','Steel',[(s*x,z) for x,z in blade],-.012,.043,.006)
        w.panel('Anodised spine','Lacquer',[(s*x,z) for x,z in [
                (.047,.013),(.067,.012),(.13,.061),(.131,.042),(.091,.002),(.055,-.01)]],-.015,.01,.003)
        w.tube('Grip','Rubber',[(s*x,y,z) for x,y,z in [
                (.143,.009,.077),(.167,.009,.068),(.192,.001,.012),
                (.18,.01,-.053),(.159,.028,-.074)]],[.02,.026,.023,.024,.018],6,26)
        w.tube('Return','Carbon',[(s*.026,.011,-.021),(s*.07,.024,-.051),
               (s*.13,.027,-.07),(s*.163,.028,-.071)],.016,4,12)
        with w.local((s*.145,-.014,.032),(0,s*.294,-s*.171)):
            w.block('Paddle','Alloy',(0,.056,.014),(.061,.012,.117),.004,.014)
            socket()
            w.key(0,-.024,.029,.014,'Steel')
            w.cap('Push face','Lacquer',0,-.038,.029,.011,.003,24)
            w.block('Thumb index','Alloy',(0,-.041,.029),(.01,.001,.002),.0004)
            w.encoder(0,-.024,-.018,.013)
            w.screw(s*.014,-.025,-.041,.003)
            w.screw(-s*.014,-.025,-.041,.003)
