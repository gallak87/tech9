"""08 • open crescent yoke, flying nacelles and a tall split canopy."""
import workshop as w

colors=('006b70','163a44','4ff9dc')


def build():
    arch=[(0,.179,.281),(.161,.24,.246),(.284,.314,.162),(.356,.373,.085),(.401,.422,-.007),(.429,.464,-.138)]
    w.canopy(arch,'Ceramic',.0195)
    pivot=(0,.402,-.297)
    w.column(pivot)
    deck=[(0,.702,-.271,.366,.084),(0,.85,-.23,.30,.073),(0,1.109,-.286,.213,.057),(0,1.494,-.389,.121,.061),(0,1.78,-.489,.019,.023)]
    w.shell('Crescent prow','Lacquer',deck,[(-1,-1),(-1,.3),(-.76,.67),(-.43,.926),(0,1),(.43,.926),(.76,.67),(1,.3),(1,-1)])
    w.shell('Prow spine','Ceramic',deck,[(-.14,.915),(-.126,1.035),(.126,1.035),(.14,.915)])
    w.block('Plenum','Carbon',(0,.736,-.305),(.722,.235,.187),.043,.055)
    for s in [-1,1]:
        w.tube('Canopy spline','Lacquer',[(s*x,d-.017,z) for x,d,z in arch],.0075,4,10,.74)
        w.tube('Quarter light frame','Carbon',[(s*.38,.404,.05),(s*.407,.332,.113),(s*.391,.183,.166),(s*.295,-.095,.189),(s*.144,-.275,.197)],.013,5,12)
        w.tube('Gusset','Inlay',[(s*.384,.402,.041),(s*.396,.374,.073),(s*.402,.352,.096)],[.019,.018,.013],3,10)
        with w.local((s*.385,.379,.04),(-.31,s*-.36,-s*.54)):
            w.block('Scarf joint','Steel',(0,0,0),(.041,.054,.093),.007,.012)
            for z in (-.026,.026):
                w.screw(0,-.028,z)
            w.block("Joint insert","Inlay",(0,-.027,0),(.016,.003,.027),.0015)
        shell=[(.363,-.207,-.104,.063,.063),(.42,.058,-.143,.068,.07),(.439,.327,-.156,.064,.057),(.428,.484,-.157,.067,.057),(.37,.647,-.185,.083,.052),(.231,.855,-.245,.119,.072)]
        profile=[(-.991,-.72),(-1,.14),(-.87,.51),(-.62,.828),(-.31,.965),(.08,1),(.44,.927),(.787,.665),(.966,.289),(1,-.014),(.89,-1)]
        w.shell('Ceramic nacelle','Ceramic',shell,profile,s)
        w.shell('Teal rib','Lacquer',shell,[(-.78,.655),(-.7,.798),(-.48,.925),(-.48,.792)],s)
        w.shell('Cove seal','Inlay',shell,[(-1.019,.063),(-1.01,.175),(-.96,.202),(-.96,.063)],s)
        # A continuous, hollow wing through the fascia rises to the coaming.
        path=[(.227,.668,-.242),(.256,.608,-.209),(.288,.547,-.181),(.331,.511,-.143),(.378,.509,-.133),(.418,.537,-.149)]
        w.tube('Rising console','Carbon',[(s*x,d,z-.038) for x,d,z in path],[.057,.058,.053,.046,.041,.045],5,14)
        # Form the blade around a hollow section. Work along the sweep
        # rather than revolving the profile around a steering grip.
        def blade(name,mat,profile):
            rings=[]
            for i,(x,y,z) in enumerate(path):
                h=[.012,.014,.017,.018,.018,.009][i]
                rings.append([(s*x,y+d,z+h*u) for d,u in profile])
            w.loft(name,mat,rings,bevel=.0025,reverse=s>0)
        blade('Feather socket','Inlay',[(-.097,-1.14),(-.094,1.12),(-.035,1.24),(-.031,-1.31)])
        blade('Leading edge','Ceramic',[(-.101,-.61),(-.104,.23),(-.102,.73),(-.092,1.11),(-.038,1.06),(-.035,-.95)])
        blade('Underlip','Lacquer',[(-.103,-1.11),(-.102,-.58),(-.093,-.56),(-.093,-1.16)])
        with w.local((s*.365,.426,-.137),(0,s*-.18,s*.07)):
            w.block('Aft collar','Steel',(0,0,0),(.038,.093,.058),.008,.008)
            w.block('Pad','Inlay',(0,-.047,0),(.027,.008,.044),.004,.006)
            w.screw(0,-.052,0,.006)
        with w.local((s*.345,.463,-.243),(-.45,0,-s*.564)):
            def curve(points):
                return [(s*x,h) for x,h in points]
            prof=[(-.112,-.056),(-.07,.028),(.019,.069),(.096,.039),(.083,-.066),(.021,-.107),(-.08,-.113)]
            w.panel('Duct fairing','Carbon',curve(prof),-.045,.209,.013)
            vent=[(-.081,.001),(-.042,.029),(.025,.044),(.072,.028),(.056,-.013),(-.016,-.03),(-.069,-.028)]
            w.panel('Duct surround','Alloy',curve(vent),-.059,.021,.004)
            w.panel('Intake','Seal',curve([(x*.932,h*.79+.002) for x,h in vent]),-.061,.013,.002)
            for j in range(7):
                x=-.06+j*.018
                with w.local((s*x,-.062,x*.231+.007),(0,s*.407,0)):
                    w.block('Airfoil','Steel',(0,0,0),(.004,.01,.031),.0015)
                    w.block("Vane shadow","Seal",(0,0,0),(.012,.003,.033),.0008)
            for x,z in [(-.058,-.068),(.025,-.053)]:
                w.encoder(s*x,-.045,z,.016)
                w.scale_ticks(s*x,-.046,z,.024,9)
            w.key(-s*.015,-.045,-.067,.009,'Lacquer')
            w.screw(s*.065,-.046,-.043)
            w.screw(-s*.088,-.046,-.047)
    with w.local((0,.655,-.25),(-.362,0,0)):
        for name,mat,y,a,b,t,c in [
            ('Binocular hood','Carbon',.046,.489,.228,.204,.062),
            ('Anodised edge','Lacquer',-.05,.472,.21,.039,.053),
            ('Recess','Graphite',-.061,.459,.197,.033,.05),
            ('Screen gasket','Seal',-.071,.391,.14,.021,.014)]:
            w.block(name,mat,(0,y,0),(a,t,b),.009,c)
        with w.local((0,-.083,0)):
            w.display(.361,.121)
        w.block('Light well','Seal',(0,-.078,.081),(.295,.009,.02),.003,.008)
        w.revs(.011,.018,-.082,.081)
        for s in [-1,1]:
            for h in [-.034,.034]:
                w.screw(s*.21,-.078,h)
    with w.steering(pivot):
        w.lathe('Drive hub','Steel',(0,0,0),[(-.023,.042),(-.018,.047),(.026,.05)],32)
        w.cap('Centre button','Inlay',0,-.023,0,.038,.006,32)
        w.badge(-.03,0,'Ceramic')
        for s in [-1,1]:
            stick=[(.007,0,0),(.081,.002,.009),(.139,.006,.038),(.177,.009,.081),(.203,.023,.116)]
            w.tube('Swept horn','Lacquer',[(s*x,y,z) for x,y,z in stick],[.024,.025,.023,.025,.022],5,12)
            w.tube('Boss ferrule','Alloy',[(s*.045,0,.003),(s*.048,0,.004),(s*.057,.001,.005),(s*.061,.001,.006)],[.025,.028,.028,.024],2,18)
            w.tube('Tip ferrule','Steel',[(s*.19,.015,.1),(s*.2,.02,.11),(s*.209,.023,.106)],[.021,.025,.022],3,16)
            w.tube('Palm grip','Rubber',[(s*x,y,z) for x,y,z in [(.206,.026,.113),(.218,.008,.077),(.224,0,.019),(.218,.018,-.052),(.19,.046,-.08)]],[.022,.028,.025,.024,.019],4,16)
            w.tube('Lower horn','Carbon',[(s*.014,.016,-.003),(s*.094,.031,-.061),(s*.156,.033,-.081),(s*.192,.042,-.076)],.018,4,10)
            with w.local((s*.165,-.011,.064),(0,s*.694,0)):
                w.block('Button wand','Graphite',(0,0,0),(.048,.042,.143),.013,.02)
                w.key(0,-.021,.045,.012,'Lacquer')
                w.encoder(0,-.021,.004,.013)
                w.key(0,-.021,-.033,.009,'Steel')
