"""09 • twin sponsons, segmented cage and an overhead torque annunciator."""
import workshop as w

colors=('bf651d','633619','ffaf49')


def build():
    # Use an oxidised satin finish over the machined hardware.
    metal=w.paint['Bronze'].node_tree.nodes.get('Principled BSDF').inputs
    metal['Base Color'].default_value=(.271,.143,.052,1)
    metal['Roughness'].default_value=.415
    metal['Coat Weight'].default_value=.094
    roof=[(0,.308,.196),(.18,.311,.193),(.291,.33,.188),(.329,.352,.169),(.35,.384,.125),(.38,.425,.013),(.414,.474,-.152)]
    w.canopy(roof,'Bronze',.025)
    pivot=(0,.416,-.293)
    w.column(pivot)
    w.block('Cage beam','Carbon',(0,.324,.201),(.655,.068,.052),.011,.022)
    with w.local((0,.299,.169),(.477,0,0)):
        w.block('Pressure light housing','Steel',(0,0,0),(.229,.056,.058),.009,.019)
        w.block('Bronze inset','Bronze',(0,-.026,0),(.215,.014,.046),.004,.013)
        w.block('Glare recess','Seal',(0,-.032,0),(.207,.013,.038),.003,.011)
        w.revs(.006,.011,-.039,-.006)
        for s in [-1,1]:
            w.screw(s*.094,-.039,0,.004)
    w.block('Control shelf','Carbon',(0,.769,-.304),(.778,.155,.215),.018,.052)
    for s in [-1,1]:
        deck=[(.489,.609,-.269,.148,.084),(.552,.857,-.237,.18,.096),(.675,1.268,-.295,.198,.087),(.735,1.79,-.34,.189,.08),(.774,2.25,-.378,.14,.078),(.774,2.486,-.429,.112,.052)]
        w.shell('Float','Graphite',deck,[(-1,-.99),(-1,.48),(-.86,.876),(.838,.876),(1,.29),(1,-1)],s)
        w.shell('Ceramic float cover','Ceramic',deck,[(-.948,.61),(-.807,1.025),(.732,1.025),(.938,.614)],s)
        w.shell('Copper cheat line','Lacquer',deck,[(-.712,1.002),(-.709,1.047),(-.417,1.047),(-.419,1.003)],s)
        for i in range(5):
            with w.local((s*(.557+.012*i),.91+.055*i,-.147-.009*i),(-.17,0,-s*.262)):
                w.block('Cowl slot','Seal',(0,0,0),(.159,.024,.014),.003)
        side=[(.367,-.264,-.083,.064,.069),(.402,-.033,-.143,.072,.065),(.427,.289,-.176,.068,.068),(.433,.512,-.18,.054,.059),(.388,.702,-.219,.086,.065),(.259,.832,-.262,.165,.087)]
        w.shell('Armoured return','Graphite',side,[(-1,-1),(-1,.645),(-.684,1),(.66,1),(1,.37),(1,-1)],s)
        w.shell('Traverse band','Bronze',side[:3]+[(.436,.363,-.183,.061,.059)],[(-1.02,.65),(-.695,1.034),(-.515,1.034),(-.967,.429)],s)
        w.tube('A post collar','Bronze',[(s*x,d-.024,z) for x,d,z in roof[2:]],.007,4,8)
        with w.local((s*.394,.44,-.058),(.281,-s*.199,-s*.37)):
            w.block('Post cover','Inlay',(0,0,.004),(.052,.055,.134),.006,.01)
            w.block('Shoulder','Steel',(0,-.024,0),(.045,.013,.124),.004,.006)
            for z in (-.046,.046):
                w.screw(0,-.032,z,.006)
            for h in (-.018,-.006,.006):
                w.block('Safety witness','Bronze',(0,-.032,h),(.037,.002,.006),.0006)
        with w.local((s*.412,.454,-.133)):
            w.block('Recessed shoe','Carbon',(0,.004,-.005),(.104,.176,.086),.009,.016)
            w.block('Clamp','Graphite',(0,0,.029),(.08,.087,.045),.009,.009)
            w.block('Gusset flange','Steel',(0,-.084,0),(.092,.012,.055),.003,.009)
            w.block('Rail receiver','Graphite',(-s*.022,-.09,-.001),(.061,.039,.049),.004,.008)
            w.block('Rubber boot','Seal',(-s*.025,-.106,0),(.054,.019,.045),.003,.006)
            w.screw(s*.027,-.091,0,.007)
        with w.local((s*.317,.318,.165),(.12,s*.345,-s*.47)):
            w.block('Header gusset','Steel',(0,0,0),(.074,.058,.102),.008,.018)
            w.block('Insulator','Graphite',(0,-.027,0),(.061,.017,.088),.004,.013)
            for h in [-.026,.026]:
                w.screw(0,-.036,h,.0065)
        with w.local((s*.326,.54,-.245),(-.386,0,-s*.516)):
            def outline(points):
                return [(s*x,h) for x,h in points]
            base=[(-.134,.031),(-.071,.079),(.079,.092),(.129,.046),(.13,-.078),(.088,-.132),(-.109,-.122)]
            w.panel('Load centre','Graphite',outline(base),-.039,.207,.013)
            w.panel('Copper lip','Bronze',outline([(x*.96,h*.945) for x,h in base]),-.044,.021,.007)
            w.panel('Instrument pod','Carbon',outline([(x*.91,h*.891) for x,h in base]),-.053,.016,.006)
            w.block('Flow register','Seal',(0,-.053,.035),(.181,.019,.058),.004,.012)
            for j in range(9):
                with w.local((s*(j-4)*.018,-.064,.035),(0,s*.27,0)):
                    w.block('Cooling slot','Steel',(0,0,0),(.01,.011,.036),.002)
                    w.block('Guide','PilotLight' if j==1 else 'Inlay',(0,-.006,0),(.006,.003,.023),.001)
            for i in range(3):
                w.guard(s*(.072-.038*i),-.056,-.043,'Lacquer' if i<2 else 'Steel')
            w.encoder(-s*.057,-.055,-.043,.023)
            w.scale_ticks(-s*.057,-.056,-.043,.033)
            for x,z in [( .095,.047),(.092,-.083),(-.08,-.087),(-.093,.014)]:
                w.screw(s*x,-.054,z,.005)
    with w.local((0,.661,-.243),(-.291,0,0)):
        for name,mat,depth,width,height,thick in [
            ('Load plate','Carbon',.079,.512,.254,.198),('Backplate','Bronze',-.022,.476,.224,.043),
            ('Angle cover','Graphite',-.043,.463,.21,.027),('Display land','Steel',-.057,.391,.157,.019),
            ('Screen gasket','Seal',-.064,.383,.149,.014)]:
            w.block(name,mat,(0,depth,0),(width,thick,height),.006,.034 if width>.4 else .013)
        with w.local((0,-.072,0)):
            w.display(.362,.121)
        for s in [-1,1]:
            for z in [-.053,.053]:
                w.screw(s*.21,-.057,z,.006)
    with w.steering(pivot):
        w.block('Yoke boss','Steel',(0,0,0),(.134,.068,.076),.011,.017)
        w.block('Inset','Carbon',(0,-.033,0),(.118,.016,.064),.004,.012)
        w.badge(-.042,0,'Bronze')
        for s in [-1,1]:
            def spoke(points):
                return [(s*x,h) for x,h in points]
            w.panel('Hammer upper','Alloy',spoke([(.029,.011),(.116,.056),(.199,.072),(.198,.022),(.136,.022),(.041,-.026)]),-.021,.05,.006)
            w.panel('Hammer lower','Graphite',spoke([(.04,-.031),(.182,-.06),(.221,-.016),(.218,-.073),(.169,-.105),(.034,-.058)]),-.016,.046,.007)
            with w.local((s*.231,.008,.013),(0,-s*.194,0)):
                w.block('Square grip','Rubber',(0,0,0),(.055,.056,.206),.019,.022)
                for h in [-.071,.071]:
                    w.block('Band','Steel',(0,0,h),(.057,.061,.018),.005,.006)
                for j in range(6):
                    w.block('Tread','Rubber',(0,-.027,j*.013-.032),(.034,.005,.006),.002)
            with w.local((s*.184,-.012,.046),(0,-s*.28,0)):
                w.block('Thumb panel','Inlay',(0,0,0),(.082,.059,.127),.009,.023)
                w.block('Inner rail','Steel',(0,-.031,0),(.067,.014,.111),.005,.018)
                w.encoder(0,-.038,.029,.017)
                w.key(0,-.038,-.013,.013,'Lacquer')
                w.screw(0,-.039,-.041)
            for h in [-.016,.016]:
                w.screw(s*.043,-.042,h,.005)
