"""07 • twin runners and paddle wheel in a continuous rolled red coaming."""
import workshop as w
import enclosure as e


colors=('b50c12','782027','ff5c29')


def build():
    hood=e.Hood('kestrel',(.816,.205))
    hood.seal()
    e.scuttle([(0,.663,-.136),(.146,.651,-.137),(.208,.612,-.142),
                (.282,.521,-.146),(.341,.451,-.135),(.417,.362,-.12)])
    pivot=(0,.405,-.283)
    w.column(pivot)
    w.block('Brow vents','Seal',(0,.684,-.151),(.237,.045,.014),.006,.006)
    for i in range(-8,9):
        w.block('Demister vane','Steel',(i*.013,.685,-.144),(.003,.038,.005),.001)
    w.block('Cowl carrier','Carbon',(0,.744,-.289),(.796,.173,.226),.036,.051)
    for s in (-1,1):
        foreplane(hood,s)
        # The undertray spans the inboard edges of both wing roots.
        w.shell('Wing root web','Graphite',[(.351,.444,-.304,.107,.063),
                (.522,.746,-.278,.244,.061),(.492,.865,-.284,.241,.032)],
                [(-1,-1),(-.84,.86),(.6,1),(1,.38),(.92,-1)],s)
        rim=[(.397,-.253,-.11,.049,.066),(.433,-.037,-.166,.061,.069),(.445,.292,-.185,.060,.070),(.451,.488,-.217,.053,.047),(.387,.631,-.259,.072,.043),(.292,.777,-.286,.122,.054),(.121,.894,-.331,.126,.086)]
        w.shell('Red wing return','Lacquer',rim,[(-1,-.41),(-.963,.211),(-.745,.782),(-.451,.971),(.43,.995),(.841,.809),(1,.38),(.982,-1),(-.91,-1)],s)
        w.tube('Seal at shoulder','Seal',[(s*(x-.758*a),d,z+.76*b) for x,d,z,a,b in rim],.006)
        w.tube('Topline','Alloy',[(s*(x-.805*a),d,z+.71*b) for x,d,z,a,b in rim],.0022,3,8)
        with w.local((s*.323,.551,-.253),(-.491,0,-s*.46)):
            w.block('Side drum','Carbon',(0,.042,-.064),(.211,.173,.248),.028,.028)
            w.block('Side console rim','Steel',(0,-.051,.009),(.197,.034,.111),.009,.022)
            w.block('Selector well','Graphite',(0,-.068,.009),(.184,.011,.099),.004,.019)
            for x in [-.073,.073]:
                for z in [-.022,.042]:
                    w.screw(x,-.074,z,.004)
            for u in [.019,.056]:
                w.guard(s*u,-.074,.01,'Amber' if s==1 or u>.02 else 'Lacquer')
            w.scale_ticks(-s*.033,-.074,.016,.027)
            w.encoder(-s*.033,-.074,.016,.018)
            w.encoder(-s*.066,-.074,.012,.0093)
            for i in range(4):
                w.cap('Drive status','Cold' if i==1 else 'Steel',-s*(.016+.012*i),-.074,-.021,.0034,.003)
        w.block('Conduit clasp','Graphite',(s*.32,.211,-.456),(.079,.116,.096),.013,.016)
        w.block('Underdash grille','Seal',(s*.3,.442,-.329),(.118,.034,.065),.007,.012)
        for i in range(4):
            w.block('Louvers','Graphite',(s*.3,.425,-.35+.013*i),(.105,.013,.006),.002)
        w.tube('Console support','Steel',[(s*.22,.691,-.312),(s*.285,.503,-.351),(s*.32,.221,-.458)],.021)
    with w.local((0,.633,-.246),(-.335,0,0)):
        w.block('Instrument hood','Carbon',(0,.104,-.009),(.494,.233,.247),.021,.047)
        w.block('Billet fascia','Steel',(0,-.018,0),(.467,.031,.218),.008,.039)
        w.block('Cluster carrier','Graphite',(0,-.034,0),(.457,.018,.208),.007,.036)
        w.block('IP gasket','Seal',(0,-.046,0),(.379,.016,.139),.006,.012)
        with w.local((0,-.055,0)):
            w.display(.35,.116)
        for s in [-1,1]:
            for z in [-.055,.055]:
                w.screw(s*.205,-.044,z,.0065)
        w.block('Annunciator trench','Seal',(0,-.043,.085),(.306,.015,.025),.004,.008)
        w.revs(.011,.018,-.05,.085,round_lamp=True)
    with w.steering(pivot):
        w.block('Steering boss','Graphite',(0,.005,0),(.118,.059,.073),.015,.024)
        w.block('Faceplate','Steel',(0,-.03,0),(.104,.014,.063),.005,.017)
        w.badge(-.038,0)
        for s in [-1,1]:
            def spoke(points):
                return [(x*s,z) for x,z in points]
            w.panel('Cast upper spoke','Alloy',spoke([(.024,.026),(.135,.078),(.18,.053),(.197,.026),(.142,.03),(.054,-.016)]),-.022,.05,.006)
            w.panel('Lower spar','Steel',spoke([(.022,-.018),(.162,-.062),(.198,-.044),(.204,-.087),(.162,-.106),(.027,-.049)]),-.018,.044,.006)
            w.panel('Box section relief','Graphite',spoke([(.035,.024),(.107,.059),(.107,.05),(.042,.017)]),-.0228,.002,.0007)
            w.panel('Button pod','Carbon',spoke([(.083,.027),(.135,.077),(.175,.063),(.174,.013),(.108,-.009)]),-.037,.038,.006)
            w.tube('Contoured suede grip','Rubber',[(s*x,y,z) for x,y,z in [(.157,.032,.099),(.185,.016,.089),(.211,.004,.036),(.215,0,-.017),(.198,.013,-.065),(.154,.038,-.084)]],[.019,.027,.024,.028,.026,.018],4,16)
            w.tube('Suede welt','Inlay',[(s*x,y,z) for x,y,z in [(.162,.011,.106),(.187,-.009,.089),(.21,-.019,.036),(.215,-.027,-.017),(.197,-.012,-.065)]],.0021,4,8)
            w.key(s*.15,-.036,.042,.012,'Lacquer' if s>0 else 'Steel')
            w.encoder(s*.119,-.036,.022,.011)
            for z in [-.014,.014]:
                w.screw(s*.03,-.038,z,.0045)


def foreplane(hood,s):
    # Same control sections, centreline gap and 3.697 m nose datum as the hull.
    def point(u,z,h=0):
        x,y,d=hood.tool['wing'](u,z,h)
        return hood.relative((s*x,y,d))
    span=[0,.032,.108,.225,.37,.53,.68,.752,.868,1]
    stations=[.876,1.119,1.416,1.708,2.051,2.37,2.616,2.78,3.06,3.38,3.63,3.697]
    w.loft('Split prow carrier','Graphite',[
        [point(u,z,-.019) for u in span]+[point(u,z,-.104) for u in (1,.57,.02)] for z in stations], reverse=s<0)
    for i,(a,b) in enumerate(zip([.89,1.588,2.647,3.63],[1.58,2.639,3.624,3.697])):
        rings=[]
        for t in w.np.linspace(0,1,6):
            z=a+(b-a)*t
            rings.append([point(u,z) for u in span]+[point(u,z,-.031) for u in span[::-1]])
        w.loft('Split prow cover','Ceramic' if i<3 else 'Alloy',rings,reverse=s<0)
        if i<3:
            w.loft('Vermilion pinstripe','Lacquer',[
                [point(u,z,h) for u,h in [(.26,.004),(.295+.066*(3.63-z),.004),(.295+.066*(3.63-z),-.002),(.26,-.002)]]
                for z in w.np.linspace(a,b,6)], reverse=s<0)
