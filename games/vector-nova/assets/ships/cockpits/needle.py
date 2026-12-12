"""10 • single spine, low bubble glass and two canted brake levers."""
import workshop as w
import enclosure as e

colors=('542288','321b4a','c4aaff')


def build():
    coat=w.paint['Lacquer'].node_tree.nodes.get('Principled BSDF').inputs
    coat['Coat Weight'].default_value=.54
    coat['Roughness'].default_value=.27
    hood=e.Hood('needle',(.866,.11),{
        'Spear porcelain cap':'Ceramic','Prow service panel':'Ceramic',
        'Cheek plate':'Ceramic','Forward shoulder':'Ceramic',
        'Prow wear cap':'Alloy','Axial nose stiffener':'Graphite',
        'Thermal nose joint':'Inlay','Windscreen bedding':'Seal',
        'Composite flight tub':'Carbon','Polished canopy channel':'Alloy'})
    hood.seal(skirt=.46)
    e.scuttle([(0,.642,-.158),(.163,.624,-.162),(.21,.589,-.17),
                (.289,.503,-.163),(.358,.414,-.149)])
    pivot=(0,.437,-.311)
    w.column(pivot)
    w.block('Avionics carrier','Carbon',(0,.771,-.303),(.759,.164,.201),.023,.047)
    for s in (-1,1):
        # The underside of the coaming locks into the side decks.
        with w.local((s*.258,.506,-.165),(-.062,0,-s*.655)):
            w.block('Bleed slot','Seal',(0,0,0),(.116,.042,.014),.003,.01)
            for i in range(-5,6):
                with w.local((i*.009,0,.007),(0,s*.29,0)):
                    w.block('Guide vane','Steel',(0,0,0),(.002,.033,.004),.00065)
        for name,mat,u,v in [('Shoulder stripe','Lacquer',.049,.315),
                             ('Coachline','Alloy',.357,.386)]:
            w.loft(name,mat,[[hood.relative(hood.tool['deck'](s,t,z,h))
                for t,h in [(u,.004),(v,.004),(v,-.003),(u,-.003)]]
                for z in w.np.linspace(.145,3.29,24)],reverse=s<0)
        rail=[(.34,-.252,-.094,.063,.062),(.395,.063,-.139,.067,.058),(.435,.316,-.23,.053,.061),(.404,.471,-.243,.042,.052),(.34,.625,-.208,.064,.049),(.239,.802,-.243,.102,.041)]
        w.shell('Longeron','Carbon',rail,[(-1,-1),(-1,.42),(-.58,.975),(.48,1),(1,.29),(1,-1)],s)
        w.shell('Plum line','Lacquer',rail,[(-1.04,.427),(-.594,1.004),(-.24,1.011),(-.862,.013)],s)
        path=[(.22,.64,-.229),(.262,.589,-.215),(.317,.532,-.197),(.343,.436,-.207)]
        w.tube('Return web','Carbon',[(s*x,y+.025,z-.015) for x,y,z in path],.037,4,12)
        w.tube('Retaining bead','Lacquer',[(s*x,y-.019,z+.014) for x,y,z in path],.004,3,10)
        w.tube('Bezel extension','Steel',[(s*x,y,z) for x,y,z in path],.018,3,12)
        with w.local((s*.304,.46,-.217),(-.36,0,-s*.565),scale=.776):
            def wing(points):
                return [(s*x,h) for x,h in points]
            profile=[(-.124,-.004),(-.092,.059),(.084,.084),(.126,.059),(.116,-.061),(.066,-.104),(-.084,-.114)]
            w.panel('Side pod','Carbon',wing(profile),-.041,.162,.012)
            w.panel('Body trim','Inlay',wing([(x*.987,h*.963) for x,h in profile]),-.046,.038,.007)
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
    with w.local((0,.649,-.276),(-.317,0,0)):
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
