"""08 • open crescent yoke, flying nacelles and a tall bubble canopy."""
import workshop as w
import enclosure as e

colors=('006b70','163a44','4ff9dc')


def build():
    hood=e.Hood('shrike',(.743,.079),{
        'Ceramic prow':'Ceramic','Prow centre channel':'Graphite','Prow ferrule':'Alloy',
        'Crescent leading lip':'Ceramic','Scalloped shoulder':'Lacquer',
        'Leading composite return':'Graphite','Swept main skin':'Ceramic',
        'Race plate':'Ceramic','Crescent ceramic wing skin1':'Graphite',
        'Crescent ceramic wing skin-1':'Graphite','Crescent trailing edge':'Graphite',
        'Outboard blade':'Ceramic','Teal swept band':'Lacquer','Outboard crown':'Ceramic',
        'Nose slit':'PilotLight','Reflector bezel':'Steel'})
    hood.seal()
    e.scuttle([(0,.664,-.17),(.141,.627,-.166),(.213,.584,-.16),
                (.29,.507,-.167),(.344,.445,-.147)])
    pivot=(0,.402,-.305)
    w.column(pivot)
    for s in (-1,1):
        crest=[hood.point(s*.997,z) for z in [.79,.915,1.08,1.21,1.36,1.46,1.56]]
        w.loft('Painted forward shoulder','Lacquer',[
            [(p.x+s*dx,p.y,p.z+h) for dx,h in [(.008,-.002),(.013,.004),(.061,.002),(.084,-.022),(.012,-.025)]]
            for p in crest],reverse=s<0)
        w.tube('Seam line','Alloy',[p+w.V((s*.058,0,.002)) for p in crest],.003,2,8)
        w.shell('Wing land','Graphite',[(.382,.43,-.256,.07,.091),(.433,.848,-.269,.113,.072),(.346,1.61,-.249,.068,.045)],
                 [(-1,-1),(-1,.32),(-.62,.779),(.56,.814),(1,.38),(1,-.71)],s)
        w.loft('Spear inlay','Lacquer',[[hood.relative(hood.tool['nose'](s*t,z,h))
            for t,h in [(.326,.003),(.683,.003),(.683,-.002),(.326,-.002)]]
            for z in w.np.linspace(1.821,3.096,13)],reverse=s<0)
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
    with w.local((0,.655,-.264),(-.362,0,0)):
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
