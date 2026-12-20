# Nightweir — Blackstart

A single [Apex sprint](../../src/levels/nightweir/) descends 4,850 m from the reservoir to the working harbor. The race is 21.50 km. Another 650 m of supported road ends at a freight apron. The Needle contract starts eighth with Slipstream and Reserve Injector and requires fifth or better.

## Driving the descent

A 50 m deck and 1.90× cruise and boost give the stock Needle 239.4 and 328.7 m/s on open road. The route keeps shared steering, assistance, gravity and energy rules. Each crossing has its own straight approach, Vector strip and downhill receiving shelf. Amber marks the launch edge. Ivory survey towers frame the catch.

|  Takeoff | Transfer       | Horizontal gap | Needle flight |
| -------: | -------------- | -------------: | ------------: |
|  1,070 m | Upper Lock     |          185 m |        1.77 s |
|  2,800 m | Great Spillway |          730 m |        5.19 s |
| 10,300 m | Turbine Leap   |          540 m |        3.98 s |
| 14,100 m | Canal Shear    |          240 m |        2.17 s |
| 16,800 m | Harbor Leap    |          800 m |        5.58 s |

Flight times run from loss of support at unboosted cruise to first landing contact at 120 Hz. The opening turbine starts the neighborhood lighting sequence. The train pulls away as the ship reaches Great Spillway. Use the station arch at 5,250 m to judge the entry into a tightening right turn or set up a pass on Exchange Boulevard. Roll around the pressure mains from 8,310 to 9,470 m. The Waterstairs lead into a 105° bank on the lower weirs. The last flight clears the cargo cranes. Brake alongside the ferry before the long left back toward the restored dam.

## World and ownership

The [stormwater city study](../../assets/levels/nightweir/reference/nightweir-v1.png) guides the palette. The [route](../../src/levels/nightweir/track/model.js) supplies metre stations, supported ranges and banked frames. [Districts](../../src/levels/nightweir/environment/city-blocks.js) sit on level streets cut into a continuous ravine. The [hydraulic layout](../../src/levels/nightweir/environment/hydraulics.js) places the impoundments, outfalls and generating bays. Water falls outside the racing line and has no grip effect. The road, nearby rock, occupied street foundations and structural meshes feed native collision. Distant façades, spray, spinning vanes and the moving train and ferry stay outside the driving envelope.

[Blackstart](../../src/levels/nightweir/environment/blackstart.js) advances a monotone power front through the valley. During a jump the live hull position advances scenery and spatial sound while race distance stays at the lip. A fixed pool of lights and shader-driven windows keep the light count stable. Ambient water uses the presentation clock. Reduced Motion holds decorative motion while the navigational lighting and gates still respond. Local procedural sounds cover breakers, turbines, discharge, rail wheels and the ferry.

Wet asphalt retains the 2.05 m scan repeat. Fired clay, zinc, damp scree and fractured mineral strata use the [registered sources](../../assets/levels/nightweir/provenance.json). The sprint builds its scenery in Three.js. Workshop retains its separately exported civic kit. Lockdown keeps its own road, skyline settings and district plan. Zephyr shares the falling water and turbine materials.

Use the [level checks](../../tools/level-checks/README.md), the Nightweir sprint, camera and road smoothness tests and the [bounded launch checks](../../tools/level-checks/launch-gauntlet.md). The jump tool offers a run-up and launch for each gap plus the quay approach.
