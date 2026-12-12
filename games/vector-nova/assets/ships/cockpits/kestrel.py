"""07 • twin runners and paddle wheel in a continuous rolled red coaming."""
import workshop as w

colors=('b50c12','782027','ff5c29')


def build():
    arch=[(0,.258,.164),(.157,.269,.153),(.296,.317,.129),(.381,.359,.089),(.427,.408,.031),(.448,.451,-.039),(.447,.473,-.151)]
    w.canopy(arch,radius=.023)
    pivot=(0,.409,-.275)
    w.column(pivot)
    w.block('Cowl carrier','Carbon',(0,.744,-.289),(.796,.173,.226),.036,.051)
    for s in (-1,1):
        # The tips are almost two metres beyond the instrument hood.
        deck=[(.389,.61,-.241,.162,.086),(.444,.892,-.26,.194,.077),(.496,1.391,-.317,.193,.084),(.526,1.952,-.393,.151,.092),(.555,2.423,-.473,.091,.062),(.547,2.752,-.536,.021,.021)]
        w.shell('Runner top skin','Lacquer',deck,[(-1,-1),(-.94,.019),(-.71,.612),(-.429,.98),(-.21,1),(.571,.44),(.884,.21),(1,-.22),(.924,-1.05)],s)
        w.shell('Ceramic blade stripe','Ceramic',deck,[(.18,.597),(.181,.745),(.368,.611),(.367,.472)],s)
        rim=[(.397,-.253,-.11,.049,.066),(.433,-.037,-.166,.061,.069),(.445,.292,-.185,.060,.070),(.452,.488,-.175,.053,.059),(.393,.631,-.175,.084,.050),(.292,.777,-.213,.122,.054),(.121,.894,-.257,.126,.086)]
        w.shell('Red wing return','Lacquer',rim,[(-1,-.41),(-.963,.211),(-.745,.782),(-.451,.971),(.43,.995),(.841,.809),(1,.38),(.982,-1),(-.91,-1)],s)
        w.tube('Seal at shoulder','Seal',[(s*(x-.758*a),d,z+.76*b) for x,d,z,a,b in rim],.006)
        w.tube('Topline','Alloy',[(s*(x-.805*a),d,z+.71*b) for x,d,z,a,b in rim],.0022,3,8)
        for x,d,z in arch[2:]:
            w.screw(s*x,d-.022,z,.006)
        with w.local((s*.433,.448,-.124),(.1,0,-s*.571)):
            w.block('Arch shoe','Graphite',(0,0,0),(.044,.039,.079),.011,.015)
            w.cap("Lock ring","Steel",0,-.018,.018,.014,.005,24)
            w.screw(0,-.024,.018,.008)
            for h in [-.019]:
                w.screw(0,-.019,h,.006)
        with w.local((s*.335,.549,-.247),(-.491,0,-s*.46)):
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
    with w.local((0,.64,-.233),(-.335,0,0)):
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
