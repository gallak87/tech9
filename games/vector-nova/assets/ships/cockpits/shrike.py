"""Shrike 08. Fit the crescent control bridge between the actual wing roots."""
import workshop as w
from enclosure import Hood
import optics

colors=('007e82','143338','69f5db')
EYE=(.743,.079)
PIVOT=(0,.399,-.287)
PARTS={
    'Compact graphite monocoque','Ceramic prow','Prow centre channel','Prow ferrule',
    'Navigation bezel','Side navigation lens','Reflector bezel','Nose slit',
    'Captive rim','Titanium lock','Windscreen nose seal','Windscreen landing',
    'Bonded canopy surround','Perimeter seal','Seal retainer','Wing root flange','Sill inlay',
    'Composite bucket','Head rest','Harness','Instrument hood',
    'Crescent leading lip','Scalloped shoulder','Swept main skin','Race plate',
    'Outboard blade','Outboard crown','Teal swept band','Crescent trailing edge',
    'Crescent ceramic wing skin1','Crescent ceramic wing skin-1','Leading composite return',
    'Blade edge shoe','Crescent root shoe','Wingtip return','Titanium tip guard',
    'Rolled bleed intake','Inlet shadow line','Wing bleed vanes',
    'Ram inlet stator','Lower lip of ram inlet'
}


def build():
    hood=Hood('shrike',EYE)
    hood.install('shrike',PARTS)
    hood.lining('Lacquer')
    w.footwell(.62,.952,.246)
    w.column(PIVOT)
    # A recessed demister tray running flush with the crown of the hood.
    with w.local((0,.814,-.162),(-.048,0,0)):
        w.block('Outer lip','Graphite',(0,0,0),(.238,.132,.014),.006)
        w.block('Duct throat','Seal',(0,0,.006),(.217,.11,.005),.002)
        for i in range(5):
            w.block('Deflector','Carbon',(0,(i-2)*.019,.008),(.212,.01,.004),.0015)
    cluster()
    for s in (-1,1):
        console(s)
    with w.steering(PIVOT):
        yoke()
    optics.bake(hood,tuple(w.paint['Lacquer'].diffuse_color[:3]))


def cluster():
    # A curved brow like the wing's leading edge, rolling over the two gauges.
    with w.local((0,.521,-.206),(-.354,0,0),.936):
        outline=[(-.181,-.038),(-.173,.034),(-.152,.065),(-.119,.08),
                 (-.075,.079),(-.052,.086),(.052,.086),(.075,.079),
                 (.119,.08),(.152,.065),(.173,.034),(.181,-.038),
                 (.149,-.079),(-.149,-.079)]
        for name,mat,k,y,d,r in [
            ('Instrument pod','Carbon',1.08,-.003,.132,.011),
            ('Die cast surround','Steel',1.022,-.013,.035,.006),
            ('Anodised bezel','Lacquer',.987,-.018,.011,.003),
            ('Gasket','Seal',.956,-.023,.013,.003)]:
            w.panel(name,mat,[(x*k,h*k) for x,h in outline],y,d,r)
        with w.local((0,-.024,0)):
            w.display(.295,.101)
        w.block('Lamp recess','Graphite',(0,-.024,.064),(.233,.007,.019),.003,.006)
        w.revs(.007,.014,-.027,.064)
        for s in [-1,1]:
            w.screw(.16*s,-.024,0,.0047)
            w.screw(.126*s,-.024,-.061,.004)
    w.plate('SHRIKE 08',(0,.477,-.255),(-.354,0,0),.788)


def console(s):
    # Swept control wings turn away from the instrument binnacle into the sills.
    rings=[(.213,.644,-.195,.062,.075),(.267,.574,-.18,.038,.059),
           (.303,.439,-.156,.022,.039),(.302,.311,-.165,.023,.043),
           (.274,.121,-.183,.04,.043),(.251,-.093,-.221,.034,.039)]
    prof=[(-.97,-.65),(-1,.27),(-.9,.62),(-.57,.872),(.22,1),(.72,.94),(.955,.61),(1,-.24),(.79,-1)]
    w.shell('Crescent fairing','Carbon',rings[::-1],prof,s)
    w.shell('Ceramic shoulder','Ceramic',rings[::-1],[(-.87,.67),(-.51,.948),(.27,1.054),(.72,1),(.83,.824),(-.55,.721)],s)
    w.shell('Swept stripe','Lacquer',rings[::-1],[(-.86,.69),(-.61,.91),(-.38,.982),(-.35,.847)],s)
    with w.local((s*.255,.531,-.209),(-.497,0,-s*.741)):
        rim=[(-.069,.028),(-.045,.064),(.034,.074),(.064,.051),(.076,-.082),
             (.061,-.102),(-.042,-.088),(-.064,-.055)]
        for mat,y,k,depth in [('Carbon',-.018,1.082,.145),('Steel',-.027,1,.032),
                               ('Seal',-.029,.95,.006),('Graphite',-.031,.912,.007)]:
            w.panel('Switch pod',mat,[(x*s*k,z*k) for x,z in rim],y,depth,.004)
        w.encoder(-s*.021,-.033,.02,.016)
        w.scale_ticks(-s*.021,-.033,.02,.026)
        w.guard(.018*s,-.033,.016,'Lacquer')
        for x,h in [(-.035,.05),(.044,.042),(.049,-.078)]:
            w.screw(s*x,-.032,h,.0042)
        w.block('Switch legend','PilotLight',(s*.018,-.033,.051),(.016,.001,.0017),0)
        w.guard(s*.022,-.033,-.047,'Steel')
        w.cap('Reset bezel','Alloy',-.018*s,-.033,-.048,.014,.005,24)
        w.cap('Safety ring','Seal',-.018*s,-.038,-.048,.011,.004,24)
        w.cap('Reset','Steel',-.018*s,-.042,-.048,.008,.004,20)
        w.block('Witness','PilotLight',(-.018*s,-.046,-.048),(.008,.001,.002),0)
        for j in range(3):
            w.block('Tell-tale','PilotLight' if j==0 else 'Steel',(s*(-.033+.014*j),-.034,-.021),(.01,.004,.003),.0005)


def yoke():
    w.lathe('Quick release','Graphite',(0,0,0),[(-.026,.041),(-.022,.046),(.026,.051)],32)
    w.lathe('Boss','Steel',(0,-.024,0),[(-.005,.034),(-.007,.038),(-.006,.04),(.005,.04),(.005,.034)],40,loop=True)
    w.cap('Centre','Carbon',0,-.024,0,.035,.005,32)
    w.badge(-.03,0,'Lacquer')
    for s in (-1,1):
        # Forged web, with an exposed brushed bevel above the composite grip.
        wing=[(.012,.02),(.051,.022),(.105,.051),(.128,.065),
              (.157,.076),(.171,.038),(.138,.009),(.068,-.014),(.017,-.019)]
        w.panel('Web','Steel',[(s*x,z) for x,z in wing],-.016,.039,.006)
        w.panel('Machined lip','Alloy',[(s*x,z) for x,z in [
            (.031,.017),(.052,.017),(.121,.054),(.128,.048),(.054,.009),(.031,.009)]],-.017,.004,.001)
        w.panel('Wing insert','Carbon',[(s*x,z) for x,z in [
            (.041,.006),(.055,.006),(.118,.042),(.121,.019),(.062,-.007),(.041,-.009)]],-.019,.006,.002)
        w.screw(s*.059,-.019,-.0005,.0043)
        w.tube('Grip','Rubber',[(s*x,y,z) for x,y,z in
              [(.155,.012,.076),(.177,.007,.06),(.183,.005,.015),
               (.172,.02,-.042),(.134,.038,-.063)]],[.021,.024,.021,.02,.017],5,18)
        w.tube('Heel','Carbon',[(s*.014,.01,-.003),(s*.076,.02,-.046),
               (s*.113,.035,-.062),(s*.138,.04,-.061)],.017,4,12)
        with w.local((s*.136,-.017,.046),(0,s*.51,0)):
            w.block('Thumb pad','Graphite',(0,0,0),(.049,.038,.108),.011,.016)
            w.key(0,-.02,.03,.011,'Lacquer')
            w.tube('Paddle','Alloy',[(s*.009,.025,-.01),(s*.015,.045,.038),(s*.008,.047,.072)],.011,3,12,.36)
            w.encoder(0,-.02,-.009,.012)
