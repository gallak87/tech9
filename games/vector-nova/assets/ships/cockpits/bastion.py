"""Bastion 09. Suspended driver pod between two independent radiators."""
import workshop as w
from enclosure import Hood
import optics

colors=('cb5715','633619','ffad47')
EYE=(.766,.049)
PIVOT=(0,.393,-.248)
PARTS={
    'Prow diffuser','Ceramic cockpit brow','Recessed center prow','Prow cheek',
    'Sill joint','Glazing saddle','Pearl gunwale','Bonded frame return',
    'Windscreen corner shoe','Low belt catch','Suspended racing bucket',
    'Head restraint','Orange harness webbing',
    'Long narrow sponson skeleton','Chisel nose bezel','Sealed lamp cassette',
    'Chisel leading shroud','Bow service shroud','Front locked collar','Rear collar land',
    'Split exchanger surround','Inner wall of exchanger','Sponson inlet bell',
    'Swept exchanger lamina','Collector end plate','Exchanger outlet shroud',
    'Continuous number panel','Outer exchanger cradle','Gallery sill',
    'Folded intake jamb','Heat exchanger core rail','Canted side cooling foil',
    'Spar socket','Ceramic captive latch','Open channel cross bridge','Open channel diagonal',
    'Bridge bearing flange','Wing box inner shoulder','Bridge socket','Socket shoulder',
    'Bearing sleeve','Trunnion seat','Spar ferrule'
}


def build():
    hood=Hood('bastion',EYE)
    hood.install('bastion',PARTS)
    hood.lining('Bronze')
    w.footwell(.632,.90,.223)
    w.column(PIVOT)
    w.shell('Chassis liner','Carbon',[(0,y,z,width,.145) for y,z,width in
            [(-.48,-.267,.278),(.07,-.382,.303),(.49,-.395,.292),(.86,-.397,.244)]],
            [(-1,1),(-.91,1),(-.86,-.8),(.86,-.8),(.91,1),(1,1),(.896,-1),(-.896,-1)])
    panel()
    for s in (-1,1):
        console(s)
        # Bond each pod to the side wall with a deep folded saddle.
        stations=[(.254,.091,-.354,.035,.044),(.255,.227,-.324,.034,.05),
                  (.247,.311,-.29,.034,.049),(.235,.387,-.278,.035,.054),
                  (.228,.45,-.241,.038,.072),(.215,.536,-.239,.052,.059),
                  (.195,.666,-.247,.054,.048)]
        w.shell('Saddle','Carbon',stations,
            [(-1,-.61),(-1,.62),(-.84,.89),(.59,1),(.949,.64),(1,-.8),(.74,-1)],s)
        w.shell('Pressed return','Bronze',stations,
            [(-.93,.801),(-.814,.949),(-.56,.965),(-.623,.805)],s)
        w.shell('Outboard safety flange','Graphite',
            [(.254,.011,-.364,.066,.079),(.243,.26,-.355,.049,.086),
             (.227,.433,-.282,.041,.071),(.185,.561,-.261,.035,.067)],
            [(-1,-.55),(-.98,.625),(-.622,.931),(.802,1),(1,-.778),(-.65,-1)],s)
    with w.steering(PIVOT), w.local((0,0,0),scale=.827):
        yoke()
    optics.bake(hood,tuple(w.paint['Lacquer'].diffuse_color[:3]))


def panel():
    w.shell('Pressure shroud','Carbon',[(0,y,z,b,h) for y,z,b,h in
            [(.547,-.21,.173,.082),(.684,-.233,.184,.077),
             (.816,-.274,.186,.07),(.974,-.316,.169,.047)]],
            [(-1,-1),(-1,.41),(-.716,.884),(-.62,1),(.62,1),(.716,.884),(1,.41),(1,-1)])
    with w.local((0,.515,-.162),(-.343,0,0),.875):
        for mat,y,width,h,thick,r in [
              ('Graphite',.029,.357,.165,.115,.011),('Bronze',-.019,.361,.166,.022,.004),
              ('Steel',-.029,.35,.156,.017,.004),('Seal',-.035,.314,.113,.006,.002)]:
            w.block('Flight recorder',mat,(0,y,0),(width,thick,h),r,.022 if mat!='Seal' else .009)
        with w.local((0,-.039,0)):
            w.display(.297,.101)
        w.block('Shift light trough','Seal',(0,-.037,.065),(.271,.014,.019),.002,.004)
        w.revs(.008,.016,-.045,.065)
        for s in (-1,1):
            for z in (-.04,.04):
                w.screw(s*.165,-.038,z,.0059)
            for i in range(6):
                w.block('Cooling slot','Seal',(s*(.07+i*.012),-.038,-.065),(.006,.004,.012),.001)
        w.plate('BASTION 09',(0,-.04,-.065),(0,0,0),.78)


def console(s):
    # Twin box spars carry the light wells and the slotted selector box.
    w.shell('Console spar','Graphite',[(.259,y,h,b,.042) for y,h,b in
         [(-.13,-.312,.024),(.186,-.336,.031),(.479,-.298,.042),(.633,-.277,.028)]],
         [(-1,-1),(-1,.65),(-.59,1),(.71,1),(1,.68),(1,-1)],s)
    with w.local((s*.219,.387,-.171),(-.447,0,-s*.685),.816):
        corners=[(-.07,-.067),(-.07,.048),(-.051,.071),(.053,.071),(.073,.052),
                 (.073,-.065),(.056,-.087),(-.042,-.087)]
        for mat,y,k,d in [('Carbon',-.008,1.062,.062),('Bronze',-.02,1,.027),
                          ('Graphite',-.026,.919,.014)]:
            w.panel('Switch carrier',mat,[(x*k*s,h*k) for x,h in corners],y,d,.005)
        for x in [-.045,.045]:
            w.screw(s*x,-.027,-.062,.005)
            w.screw(s*x,-.027,.048,.0048)
        w.block('Caution lamps','Seal',(0,-.029,.042),(.073,.01,.022),.003,.006)
        for i in range(4):
            w.block('Status','PilotLight' if i==0 else 'Steel',
                    (s*(i* .016-.024),-.035,.042),(.01,.004,.009),.001)
        w.encoder(-s*.028,-.027,.002,.016)
        for i in range(13):
            with w.local((-s*.028,-.027,.002),(0,s*(i/12-.5)*4.35,0)):
                w.block('Scale','Alloy' if i<11 else 'Lacquer',(0,0,.026),
                        (.0019,.0009,.006 if i%3==0 else .003),0)
        w.guard(s*.024,-.028,-.001,'Lacquer')
        w.block('Panel recess','Seal',(0,-.027,-.051),(.085,.003,.031),.001,.006)
        for j in range(6):
            w.block('Heat vent','Steel',(s*(-.031+j*.012),-.03,-.05),(.004,.007,.024),.001)
    with w.local((s*.211,.54,-.224),(-.131,0,s*.25)):
        w.block('Outer clamp','Bronze',(0,0,0),(.052,.149,.063),.008,.011)
        w.block('Beam inlay','Lacquer',(0,-.015,.031),(.031,.022,.004),.001)
        w.block('Forward clamp','Graphite',(0,.043,.027),(.056,.036,.029),.004)


def yoke():
    w.block('Torque housing','Graphite',(0,.007,0),(.13,.069,.081),.009,.02)
    w.block('Bridge boss','Steel',(0,-.029,0),(.119,.012,.065),.004,.014)
    w.block('Badge seat','Carbon',(0,-.037,0),(.075,.009,.046),.003,.009)
    w.badge(-.043,0)
    for s in (-1,1):
        w.screw(s*.049,-.036,0,.005)
        w.panel('Cross bar','Steel',[(s*x,z) for x,z in
                [(.038,-.022),(.058,.024),(.126,.048),(.141,-.028),(.094,-.035)]],-.012,.044,.005)
        w.panel('Dished web','Carbon',[(s*x,z) for x,z in
                [(.056,-.008),(.064,.016),(.117,.033),(.109,-.014),(.086,-.02)]],-.014,.007,.002)
        with w.local((s*.137,-.007,.003),(0,s*.154,-s*.07)):
            w.block('Grip','Rubber',(s*.019,.022,-.018),(.053,.057,.175),.014,.023)
            w.block('Paddle','Alloy',(s*.006,.058,.019),(.06,.012,.116),.004,.012)
            w.block('Switch grip','Graphite',(-s*.008,-.009,.008),(.067,.053,.121),.009,.016)
            w.block('Cast cap','Steel',(-s*.008,-.009,.065),(.069,.053,.024),.005,.006)
            w.block('Cap insert','Lacquer',(-s*.008,-.011,.065),(.046,.055,.018),.004,.005)
            w.block('Index','Graphite',(-s*.008,-.039,.065),(.024,.002,.004),.001)
            w.key(-s*.01,-.036,.028,.012,'Steel')
            w.cap('Button face','Lacquer',-s*.01,-.05,.028,.009,.002,24)
            w.encoder(-s*.01,-.036,-.012,.014)
