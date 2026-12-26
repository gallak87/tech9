# Worldspire — The Hollow Mountain

Worldspire is an Apex Cup downhill sprint. It starts 11,320 m above the salt flat, races 25.60 km to the timing beam at 120 m and has another 900 m of level road for braking. The ivory deck is 54 m wide. The [route](../../src/levels/worldspire/track/model.js) applies 2× cruise and boost locally. A stock Kestrel runs at 224 and 314 m/s, a Needle at 252 and 346 m/s. Keep the fleet handling model and 0.3 steering assistance.

## Flight and line choice

These are 120 Hz Kestrel measurements from loss of support to first landing contact at unboosted cruise. The horizontal span and drop run to the near edge of the shelf. Carrying boost moves the actual contact farther along it.

| Flight       | Lip (m) | Span / drop (m) | Air (s) | Contact (m) | End of shelf (m) |
| ------------ | ------: | --------------: | ------: | ----------: | ---------------: |
| Crown Flight |   1,550 |       760 / 533 |    5.38 |       2,927 |            4,200 |
| Heart Chasm  |   7,200 |       860 / 993 |    6.29 |       8,992 |           10,130 |
| Echo         |  15,350 |       660 / 836 |    5.10 |      16,780 |           17,630 |
| Root Gate    |  20,400 |   1,000 / 1,017 |    6.79 |      22,307 |           23,650 |

The opening pair of turns sets up a shallow flight past the crown. Link the outside banks through the Hanging Ribs to the Great Fracture. The Heart shelf sweeps across the flight axis, putting cruise and boost on opposite sides of centre. Root Gate mirrors it. Each receiving road stays clear of weapons until the fastest upgraded arrival has settled.

At 10.13 km the gallery bends into the shaft. At a 16 m offset the inside path saves about 11 m through the roll. From the outside at 11.75 km, the end of the steepest grade is already visible 550 m ahead. The 82° grade holds from 11.9 to 12.3 km while the road rotates through inversion. Keep steering through the amber seams. At 13.9 km look up through the opening toward the Heart launch bridge. Dive through the blue Echo cut and ride the outside wall past vertical before the final cloud break exposes the feet. The last three bends lead through the roots into the timing gate.

## World and source ownership

The [original study](../../assets/levels/worldspire/reference/worldspire-v1.png) sets the palette. A signed rock field joins the summit, two cut passages and three unequal roots. The same surface seats the bronze arms and the Awakening valves. [Collision](../../src/levels/worldspire/collision.js) uses the full road, arm and seat proxies, beacons, chamber walls, faults and mineral terraces. The distant salt and sky are scenery. Keep the distant road simplification out of physics.

The road uses Helion's CC0 Concrete034 substrate with staggered ivory plate joints, recessed mineral channels and jade inclusions. Amber markers rise toward each takeoff. Turquoise pairs frame the receiving lanes. Three depth-tested cloud banks keep the ballistic corridors open. High and Low share the volumes and use different sampling budgets. Follow the actual hull in flight for valve openings, the stone split and the delayed pressure sound. The shaft wind releases at daylight.

[Workshop](../../src/editor/kits/worldspire-assets.json) retains the original Blender landmark, material and sky. Keep its pinned route-source.json, editable model and build script together. The race takes the valve mesh from resonance-kit.json and places it on the current surface. See [provenance](../../assets/levels/worldspire/provenance.json).

## Checks

Use `npm run check:level -- worldspire --step 1.1` to cover 26,500 m within the validator's 25,000-interval limit. Run `node --test --test-concurrency=1 tools/worldspire-*.test.mjs`, the [launch gauntlet](../../tools/level-checks/launch-gauntlet.md) and the [runtime smoke check](../../tools/level-checks/README.md). Practice has separate approaches for the four launches, the shaft, inversion, exterior wall and finish.
