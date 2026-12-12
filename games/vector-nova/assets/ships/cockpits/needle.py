"""10 • single spine, a faceted low roof and two canted brake levers."""
import workshop as w

colors=('542288','321b4a','c4aaff')


def build():
    coat=w.paint['Lacquer'].node_tree.nodes.get('Principled BSDF').inputs
    coat['Coat Weight'].default_value=.54
    coat['Roughness'].default_value=.27
    arch=[(0,.212,.186),(.171,.242,.171),(.311,.328,.129),(.326,.341,.117),(.413,.384,.014),(.418,.391,-.011),(.393,.426,-.086),(.351,.462,-.149)]
    w.canopy(arch,'Alloy',.016,inset=True)
    pivot=(0,.387,-.292)
    w.column(pivot)
    w.block('Avionics carrier','Carbon',(0,.771,-.303),(.759,.164,.201),.023,.047)
    deck=[(0,.708,-.263,.364,.069),(0,.957,-.233,.323,.065),(0,1.315,-.269,.288,.074),(0,1.984,-.327,.214,.065),(0,2.668,-.37,.119,.044),(0,3.183,-.404,.031,.024),(0,3.289,-.415,.006,.012)]
    w.shell('Spear','Lacquer',deck,[(-1,-.63),(-1,-.056),(-.84,.229),(-.41,.72),(-.15,.972),(.15,.972),(.41,.72),(.84,.229),(1,-.056),(1,-.63)])
    w.shell('Knife ridge','Carbon',deck,[(-.132,.93),(-.128,1.01),(-.018,1.145),(.018,1.145),(.128,1.01),(.132,.93)])
    for s in (-1,1):
        w.shell('Pearl blade','Ceramic',deck,[(.471,.611),(.488,.706),(.575,.609),(.563,.501)],s)
        w.shell('Titanium crease','Alloy',deck,[(.118,.956),(.119,1.023),(.146,1.003),(.143,.951)],s)
        for span in (arch[:4],arch[4:7]):
            w.tube('Header seam','Lacquer',[(s*x,d-.018,z) for x,d,z in span],.005,4,10,.74)
        # Joint covers are forged to the raked canopy section.
        for a,b in [(2,4),(6,7)]:
            x,y,z=arch[a]
            u,v,t=arch[b]
            v1=w.V((s*(u-x),v-y,t-z))
            middle=(w.V((x*s,y,z))+w.V((u*s,v,t)))*.5
            align=(-v1).to_track_quat('Z','Y').to_euler()
            with w.local(middle,align):
                w.block('Joint cap','Steel',(0,0,0),(.045,.041,v1.length+.032),.006,.011)
                w.block('Scarf inset','Carbon',(0,-.019,0),(.035,.014,v1.length+.025),.003,.012)
                w.block('Titanium line','Lacquer',(0,-.027,0),(.006,.002,v1.length-.024),.0008)
                for h in (-.43,.43):
                    w.screw(0,-.027,h*v1.length,.005)
        rail=[(.34,-.252,-.068,.063,.062),(.395,.063,-.139,.067,.058),(.435,.316,-.175,.053,.061),(.404,.471,-.178,.042,.052),(.34,.625,-.208,.064,.049),(.239,.802,-.243,.102,.041)]
        w.shell('Longeron','Carbon',rail,[(-1,-1),(-1,.42),(-.58,.975),(.48,1),(1,.29),(1,-1)],s)
        w.shell('Plum line','Lacquer',rail,[(-1.04,.427),(-.594,1.004),(-.24,1.011),(-.862,.013)],s)
        w.shell('Sill contrast','Ceramic',rail,[(-1.042,.251),(-1.044,.412),(-.967,.519),(-.963,.192)],s)
        with w.local((s*.361,.469,-.149),(.22,-s*.316,-s*.392)):
            w.block('Keystone','Carbon',(0,0,0),(.069,.092,.081),.009,.015)
            w.block('Retainer','Steel',(0,-.05,0),(.057,.019,.061),.005,.013)
            w.block('Gasket','Inlay',(0,-.059,0),(.048,.009,.047),.003,.011)
            w.screw(0,-.064,0,.008)
        path=[(.22,.64,-.229),(.262,.589,-.215),(.317,.532,-.197),(.364,.479,-.174)]
        w.tube('Return web','Carbon',[(s*x,y+.025,z-.015) for x,y,z in path],.037,4,12)
        w.tube('Bezel extension','Steel',[(s*x,y,z) for x,y,z in path],.018,3,12)
        with w.local((s*.342,.504,-.248),(-.443,0,-s*.466)):
            def wing(points):
                return [(s*x,h) for x,h in points]
            profile=[(-.124,-.004),(-.092,.059),(.096,.107),(.126,.081),(.116,-.061),(.066,-.104),(-.084,-.114)]
            w.panel('Side pod','Carbon',wing(profile),-.041,.162,.012)
            w.panel('Body trim','Lacquer',wing([(x*.987,h*.963) for x,h in profile]),-.046,.038,.007)
            w.panel('Composite sleeve','Graphite',wing([(x*.966,h*.772-.012) for x,h in profile]),-.052,.042,.007)
            with w.local((0,0,-.024),(0,-s*.218,0)):
                w.block('Switch rim','Alloy',(0,-.052,0),(.192,.019,.092),.004,.023)
                w.block('Switch pack','Carbon',(0,-.061,0),(.184,.012,.082),.003,.021)
                w.encoder(-s*.014,-.067,0,.021)
                w.scale_ticks(-s*.014,-.068,0,.031,15)
                w.screw(-s*.066,-.067,0,.005)
                w.guard(s*.048,-.067,0,'Lacquer')
                w.screw(s*.071,-.068,.019,.004)
                w.screw(s*.071,-.068,-.019,.004)
                for j in range(9):
                    w.block('Power guide','PilotLight' if j==7 else 'Steel',(s*(j-4)*.016,-.053,.055),(.011,.006,.004),.0007)
    with w.local((0,.649,-.252),(-.317,0,0)):
        p=[(-.239,-.074),(-.217,.077),(-.164,.118),(.164,.118),(.217,.077),(.239,-.074),(.182,-.113),(-.182,-.113)]
        for name,mat,ratio,y,h in [
            ('Venturi binnacle','Carbon',1,-.018,.226),('Machined frame','Lacquer',.98,-.032,.043),
            ('Knife edge','Alloy',.952,-.037,.018),('Shadow','Seal',.938,-.045,.019)]:
            w.panel(name,mat,[(x*ratio,z*ratio) for x,z in p],y,h,.006)
        w.block('Screen surround','Graphite',(0,-.045,-.003),(.39,.017,.15),.005,.013)
        with w.local((0,-.054,-.003)):
            w.display(.363,.122)
        w.revs(.013,.019,-.046,.091,-.0024)
        for s in (-1,1):
            for h in (-.049,.031):
                w.screw(s*.203,-.046,h,.0055)
    with w.steering(pivot):
        w.block('Transverse pivot','Carbon',(0,.004,0),(.119,.074,.076),.014,.023)
        w.block('Medallion','Graphite',(0,-.035,0),(.106,.019,.057),.007,.018)
        w.badge(-.046,0)
        for s in (-1,1):
            def arm(points):
                return [(s*x,h) for x,h in points]
            w.panel('Scissor arm','Steel',arm([(.035,.013),(.152,.043),(.204,.142),(.237,.128),(.182,.005),(.053,-.016)]),-.022,.051,.006)
            w.panel('Relief','Carbon',arm([(.053,.01),(.166,.037),(.185,.078),(.183,.044),(.17,.017),(.054,-.003)]),-.024,.007,.002)
            w.tube('Brake spur','Alloy',[(s*x,y,z) for x,y,z in [(.044,.022,-.006),(.131,.006,-.043),(.214,.011,-.028),(.245,.021,.037)]],.018,4,12)
            grip=[(.214,.012,.133),(.23,.012,.109),(.241,.009,.065),(.237,.003,.015),(.217,.012,-.026)]
            w.tube('Grip','Rubber',[(s*x,d,z) for x,d,z in grip],[.022,.026,.023,.027,.018],4,16)
            w.tube('Rim','Lacquer',[(s*(x+.011),d-r,z) for (x,d,z),r in
                zip(grip,(.0178,.0233,.0202,.0246,.015))],.0024,5,10)
            with w.local((s*.188,-.008,.074),(0,s*.298,0)):
                w.block('Paddle spine','Steel',(0,0,0),(.062,.046,.158),.009,.023).modifiers[0].segments=5
                w.block('Paddle face','Carbon',(0,-.022,0),(.054,.015,.148),.006,.021).modifiers[0].segments=5
                w.key(0,-.029,.052,.012,'Lacquer')
                w.encoder(0,-.029,.008,.013)
                for h in [-.033,-.052]:
                    w.screw(0,-.03,h,.005)
                w.block('Paddle blade','Steel',(0,.072,-.014),(.045,.015,.159),.005,.013).modifiers[0].segments=5
                w.block('Hinge','Graphite',(0,.045,.042),(.028,.059,.028),.005)
