# December 19 · Rebuilding the original Vector Nova tracks

Tornado Alley was the turning point. The player's top six were Tornado Alley, Jackpot Boulevard, Alpine Rush, Momiji Pass, Costa Aurea and the rebuilt Glasswake Comet. At racing height you can see something extraordinary happening, understand where you're going and make a move that belongs in that world.

Rebuild these 15 courses in sequence, **one course per chat**. The order below is a suggestion. Glasswake is already rebuilt. Leave the newer maps, including Neon Narrows, out of this queue.

## Start a fresh chat

Copy this prompt and change the number. Run it from the Vector Nova worktree you want the agent to use.

> Take course 09 from `docs/dec19-old-track-revamp.md`. Read the shared brief, including completed revamps, and the selected course. Use the local `new-track` skill. Draw inspiration from Glasswake Comet for the variety of the racing. Give me your strongest text proposal and a compact route breakdown. Stop before implementation.

For a build, replace the last two sentences with **“Build the selected course around the direction below. Run a second art pass only if the first pass ends with a whole-course High score below 8/10. Verify the course and leave it ready for me to drive.”** Paste the decisions from the pitch beneath it. A full build can stay in one chat. If you split it, carry forward the slug, agreed changes, last completed step, relevant files or commit, open issue and next check. Keep that handoff short. Progress logs and screenshots stay out of this document.

From the game directory, this prints the shared brief and the selected course. Change `pick=09` for a different course.

```sh
awk -v pick=09 '/^## (Shared brief|After all 15 revamps)$/ {show=1} /^## [0-9][0-9] / {show=($2==pick)} show' docs/dec19-old-track-revamp.md
```

| Pick | Race                                       | Cup             | Excitement | Sentiment |
| ---- | ------------------------------------------ | --------------- | ---------- | --------- |
| 01   | [Asterion Orbital](#01-asterion-orbital)   | Founders        | 20         | —         |
| 02   | [Vesper Forest](#02-vesper-forest)         | Frontier        | 19         | 2         |
| 03   | [Cindercoil](#03-cindercoil)               | Frontier        | 18         | —         |
| 04   | [Nacre Tempest](#04-nacre-tempest)         | Founders & Demo | 9          | 1         |
| 05   | [Nightweir](#05-nightweir)                 | Apex            | 17         | —         |
| 06   | [Worldspire](#06-worldspire)               | Apex            | 16         | —         |
| 07   | [Zephyr Basilica](#07-zephyr-basilica)     | Horizon         | 15         | 8         |
| 08   | [Saffron Leviathan](#08-saffron-leviathan) | Horizon         | 14         | 7         |
| 09   | [Helion Flare](#09-helion-flare)           | Apex            | 13         | 5         |
| 10   | [Ravel](#10-ravel)                         | Encore          | 12         | —         |
| 11   | [Nomad Procession](#11-nomad-procession)   | Encore          | 11         | —         |
| 12   | [Oriel](#12-oriel)                         | Encore          | —          | —         |
| 13   | [Shatterline](#13-shatterline)             | Horizon         | 10         | 3         |
| 14   | [Umbra Fold](#14-umbra-fold)               | Apex            | 8          | 4         |
| 15   | [Colossus Works](#15-colossus-works)       | Apex            | 7          | 6         |

Ranks are the player's December 19 impressions. A dash means no explicit rank. Sentiment is a clue to what made the world memorable. The player singled out Nacre's giant breach, Asterion's warping deck, Saffron's living worm, Umbra's lensing and Helion's road fires.

## Shared brief

Work on one course per chat. Each **Keep** line defines its identity. Carry the signature mechanic forward, including how it looks, sounds and affects the ship. The proposed scenes and driving choices are starting points. Replace them freely.

Read [game rules](../AGENTS.md), [new-track](../.agents/skills/new-track/SKILL.md), the relevant [art direction](ART_BIBLE.md) and the selected course's source. Use the live [campaign](campaign.md), [cups](../src/race/cup.js) and [edition rules](../src/progression/edition.js) for integration. Read other references when that phase needs them.

### How the racing should feel

**Draw inspiration from [Glasswake Comet](../src/levels/glasswake/track/route.js) for the sheer variety of the racing.** This is high-octane anti-gravity racing. Even with the scenery stripped away, the road should be a thrill to fly. Look at how Glasswake keeps changing your sense of height, speed and orientation, even on the way back to the grid.

Give the course its own way of moving through three dimensions. Explore how the road rises, falls and twists as you steer, how the horizon shifts and how the line you take now sets up the next move. Let open stretches build anticipation or give two ships room to fight for position. Glasswake sets the ambition. Choose the moves that belong in this world.

On a circuit, give the pilot a reason to look forward to racing those corners again on lap two. On a downhill, vary the sensation of falling and the way the pilot carries speed through the descent.

### Completed revamps

Before pitching, compare the driving rhythm, key decision, setting and reveal with the closest completed course. After each build, add or update one row with measured figures. Jump times are at unboosted cruise. A range shows how lift changes the flight.

| Course               | Length   | Width       | Max bank | Jumps                  | Driving character                                                                        | Signature mechanic                                                          | World and reveal                                                         |
| -------------------- | -------- | ----------- | -------- | ---------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 01 Asterion Orbital  | 8.88 km  | 52 m        | 98°      | 2 short                | Flowing turns, steep dive, broad catch. Time a pass before takeoff.                      | Warping magnetic deck                                                       | Orbital shipyard, departing hull reveals the ocean                       |
| 02 Vesper Forest     | 8.40 km  | 44 m        | 180°     | 1 · 1.97 s             | Inverted dip and return, crown leap, full corkscrew and 456 m dive.                      | Sticky sap splits the dry lines                                             | Forest inside an oak, crown lake spills beside the ship                  |
| 03 Cindercoil        | 8.50 km  | 46 m        | 180°     | 1 · 2.50–2.97 s        | Two-stage 270° dive, climbing roll, vent leap into a dipping S.                          | Timed surges and a lava spill                                               | Lava drains to reveal a basalt island and depth gauges                   |
| 04 Nacre Tempest     | 8.60 km  | 48 m        | 76°      | 2 · 1.80, 2.31 s       | Bank into the sea, link tight reef bends, climb into Caldera Flight.                     | Exposed Vector or sheltered Aegis                                           | A 280 m breach above Storm Leap and a return through the reef            |
| 05 Nightweir         | 21.5 km  | 50 m        | 180°     | 5 · 1.77–5.58 s        | Drop 4,850 m, pass under the train and roll around pressure mains.                       | Blackstart restores power ahead                                             | The gorge lights up, then the quay turns back to the dam                 |
| 06 Worldspire        | 25.6 km  | 54 m        | 180°     | 4 · 5.10–6.79 s        | Fall 11,200 m, steer down an 82° shaft and turn past vertical.                           | Boost changes the landing line                                              | Three cloud breaks reveal the feet of a hollow mountain                  |
| 07 Zephyr Basilica   | 10.8 km  | 52 m        | 180°     | 2 · 1.76, 2.93 s       | Climb the nave wall, bend upside down, dive 532 m and climb three Petals to the choir.   | Moving spillway or dry outer arch                                           | The lake spills over a cathedral roof. The belfry falls beside the rose. |
| 08 Saffron Leviathan | 11.6 km  | 52 m        | 180°     | 2 · 2.40, 1.53 s       | Dive 529 m along the jaw, link two flights, reverse the turn upside down on the climb.   | Wind refills cuts in 3 s. Deep sheltered cuts survive into lap two.         | Ivory mountains resolve into ribs. A grazer breaches beside the return.  |
| 09 Helion Flare      | 11.8 km  | 56 m        | 180°     | 2 · 1.58, 2.08 s       | Pitch over an 853 m rim, turn inverted, climb a 103° wall and pass over rolling crests.  | Follow the diagonal eclipse or overtake in permanent shade.                 | Race both faces of a petalled sunshield over a boiling amber star.       |
| 10 Ravel             | 14.4 km  | 100–1,300 m | 180°     | 3 · 2.03, 4.74, 2.05 s | Turn up a 66° sheet, dive inverted through a bearing and carve down the last roll.       | Surf diagonal swells, take the crest cut or cross three interwoven ribbons. | A rotating copper reel pays out foil across the Sundiver catch.          |
| 11 Nomad Procession  | 27.0 km  | 50–120 m    | 180°     | 10 · 1.21–6.67 s       | Descend 4,990 m through cargo holds, roll over a roof and dive back under the wheels.    | Lead the moving carrier across four long drops and six short gaps.          | An orange sheave marks the Passing Window above the broken salt rim.     |
| 12 Oriel             | 13.1 km  | 40 m        | 180°     | 2 · 2.14, 2.92 s       | Climb a canal, wind over the gardens, cross the ceiling and dive down the opposite wall. | Aim down the axis and let centrifugal gravity draw you back to the wall.    | Copper sun dials sweep shade across the circuit.                         |
| 13 Shatterline       | 34.3 km  | 50 m        | 180°     | 12 · 1.27–6.45 s       | Drop 10,740 m through two unequal rolls, opposing clear bores and a 417 m underpass.     | Close the pass before the fourth coil fires. Turn into the Crown Shot.      | The sled crosses the Severance. Clouds part over the receiving yard.     |
| 14 Umbra Fold        | 12.55 km | 48 m        | 180°     | 2 · 1.70, 2.79 s       | Steer through the reversal, dive 790 m through inversion and climb the 105° return wall. | Ride the pull or swap blue rails as the Bearing rolls through vertical.     | Three towers bend around the disk, then stand beside the far landing.    |
| 15 Colossus Works    | 9.90 km  | 72 m        | 110°     | 2 · 1.60, 2.68 s       | Reverse two augers, dive 60° between presses and climb beneath the bucket wheel.         | Time the falling rock and crossfeed or take the fixed apron on lap two.     | A crane delivers the gear that starts a 1.2 km excavator.                |

### Design for the selected course

**Make the course recognizable as an untextured greybox.** Give it a distinct corner rhythm, elevation profile and driving character. Keep other courses' signature mechanics local. Yellow Vector strips remain shared.

- **Rebuild the route and world from scratch.** Keep the public ID, name and role. Where biomes overlap, distinguish them at racing height through road construction, materials, light or density.
- **Vary the reveal.** Let the setting suggest how to show scale. Save views of an earlier stretch of road for courses where that connection matters.
- **Vary the rhythm.** Check what the pilot feels and does at cruise and boost. A spectacular roll can drive like a straight, and a busy sequence of turns can still feel flat. Give the stretches between landmarks as much thought as the big reveals.
- **Keep early races compact.** Aim for **up to 9 km** for the opening circuits through Cindercoil. Give later circuits and downhill sprints the length their driving rhythm earns. Report racing length and post-finish runout separately.
- **Raise both speeds locally.** Start with at least **1.4×** base cruise and boost in `track.pace` (`cruiseScale` and `boostScale`). Apply the scales to base speeds only once. Tune for the intended ship, corner spacing and visibility. Report measured speeds and explain any departure from these targets.
- **Fit jumps to the drive.** Choose the number and duration of flights for the course’s role. Asterion’s short jumps teach the controls. Cindercoil’s single vent jump gives the pilot time to fly through the eruption, line up the landing and prepare for the next bend. Measure airtime at unboosted course cruise from loss of support to first landing contact with the real flight solver. Show the landing early from chase and cockpit. Prove boost, slower entries and offsets.
- **Give the course a recognizable sound.** [Make the action clear at speed](audio/sfx.md#sound-design). Match what the pilot sees and feels, exaggerating motion or weight when needed. Keep warnings and rewards distinct. Use high-pitched cues and ringing accents sparingly.

### First deliverable

Lead with one **text proposal**. Name what survives from the original, where the player experiences it and what changes around it. Describe the setting, weather, palette, road, signature sound and a moment in the second person. Walk us through a stretch between landmarks at speed. What makes it a thrill to steer, and how does the changing shape of the road affect your line?

Give estimated length, elevation range, difficulty, speeds, lap or sprint time and longest uninterrupted straight in seconds. If a pilot can hold one steering input for longer through bends or a roll, estimate that time too and explain what keeps the pilot engaged. Trace the sectors in order with approximate stations, lefts and rights, grades, banks, twists, gap lengths, drops, airtimes and recovery room. If a visual is requested, use **one simple static 2D picture** with a plan view and aligned elevation and roll strips. Label launches, landings and travel direction. Skip interactive viewers and video unless requested.

### Asterion AI baseline

When building each revamp, use [Asterion's rival settings](../src/levels/orbital/track/model.js) on the selected course. Set `track.aiScaleWithPace = true` and `track.aiCornerLoad = { easy: 34, medium: 52 }`. Hard inherits 110. Leave the shared defaults and other courses alone.

| Rival setting                                          |               Easy |             Medium |               Hard |
| ------------------------------------------------------ | -----------------: | -----------------: | -----------------: |
| Base corner load                                       |                 34 |                 52 |                110 |
| Pace added to each pilot's base factor                 |              +0.12 |              +0.16 |              +0.21 |
| Inside line bias                                       |                0 m |              0.6 m |              1.2 m |
| Base bend preview before speed adjustment              |             0.65 s |             0.65 s |              1.2 s |
| Braking for bends                                      |              Early |              Early |     Distance-based |
| Boost curvature threshold                              |             0.0046 |              0.008 |              0.012 |
| Boost energy thresholds to start / continue            |          40% / 16% |           14% / 0% |           12% / 0% |
| Traffic preview / pass commitment / following time (s) | 0.55 / 0.65 / 0.74 | 0.90 / 0.85 / 0.71 | 1.25 / 1.05 / 0.68 |
| Predicted acceleration when passing                    |                  0 |                  0 |            12 m/s² |
| Deliberate Vector strip targeting                      |                Off |                Off |        1.1 s ahead |
| Extra warning time for supported hazards               |                0 s |                0 s |              0.9 s |
| Airborne boost on eligible flights                     |                Off |                Off |            Allowed |
| Share of earned upgrade bonuses                        |                50% |                75% |               100% |

- **Scale with the course.** Use the selected course's `track.pace` and omit the legacy `aiHardSpeedScale`. The [course preview](../src/race/ai-course.js) applies the resolved cruise multiplier once to corner speeds on all difficulties. Asterion uses 1.8× cruise and boost.
- **Keep speed-aware planning.** Above 112 m/s the shared driver extends bend preview with speed squared, scales pickup and jump detection from 150 m and 260 m respectively, and considers lateral acceleration before boosting. [Traffic planning](../src/race/racecraft.js) uses closing speed and time to predict passes. Hard uses the ship's braking ability to decide when to slow for a bend.
- **Inherit the shared rules.** Use the [driver profiles](../src/race/ai-driver.js), [roster](../src/race/roster.js), [equipment decisions](../src/race/rival-equipment.js) and [upgrade scaling](../src/race/rival-build.js) directly. Keep track-specific hazard avoidance, moving surfaces and launch guidance.
- **Tune each jump.** Set each mandatory jump's `targetSpeed` and `launchAlignment` for its own receiver. Asterion’s 202 m/s and 175 m apply to its two jumps only. Check approaches and landings with the full field at the final pace.

#### Relative difficulty benchmark

Run `npm run benchmark:ai -- <slug>` at final pace. The [CPU benchmark](../tools/README.md#ai-race-benchmark) runs both modes at 120 Hz with stock ships, the standard grid and no tutorial guide. It times two laps or one sprint to the finish line, excluding runout.

- **Calibration** (`--mode calibration`) compares Rook in a nine-rival field with a clean solo Kestrel using Hard controls and boost held. Normal energy and strip rules apply. **Gap (%) = 100 × (Rook time / clean Kestrel time − 1)**. A positive gap means Rook took longer. Apply the targets below to calibration only.
- **Validation** (`--mode validation`) adds an AI-driven Kestrel in the player slot and runs all ten ships with shared collisions, scenery and combat. Check all finishes, crashes, misses and recoveries at each difficulty.

| Difficulty | Target gap | Acceptable range |
| ---------- | ---------: | ---------------: |
| Easy       |       +16% |     +13% to +19% |
| Medium     |        +6% |       +4% to +8% |
| Hard       |      +1.5% |        0% to +3% |

Report the clean time, Rook's time and gap, the fastest rival at each difficulty and any validation failures. All nine rivals should improve from Easy to Medium to Hard in calibration. Use `--json` for individual laps and incidents. Check resets and any campaign lesson separately.

If a gap falls outside its range, inspect the racing line, hazards and transfers first. Adjust the affected course's Easy or Medium corner load if needed. Preserve Hard's shared profile. Rerun after changes to route, pace, devices, mechanics or tuning. Report any remaining exceptions and why.

### When assigned to build

1. **Map dependencies first.** Search for imports, asset URLs and borrowed geometry in Workshop, other races, specialist modes, menu previews and the desktop build. All 15 worlds still have Workshop consumers. Preserve saves, progression, rewards and edition access. Plan any necessary shared fixes with the selected course. Leave independent redesigns for their own assignments.
2. **Prove the drive.** Replace the course in place. Follow the [level API](LEVEL_API.md) and [review the racing](#how-the-racing-should-feel) across the full playable greybox. Follow how pitch, roll and direction change together on supported road at cruise and boost. Try the least varied stretch in short chase and cockpit runs. If it feels flat or repetitive, reshape it and recheck before adding scenery. Tune pace locally, apply the [Asterion AI baseline](#asterion-ai-baseline) and run the [relative difficulty benchmark](#relative-difficulty-benchmark). Keep global handling and 0.3 steering assistance, and version geometry and replay rules. Check the physical surface, both shoulders, crossings, landings at varied speeds and offsets, deliberate misses, recovery, rivals, race results and replay. Give the signature feature short repeatable practice starts.
3. **Build the world around the ship.** Prove an ordinary stretch and the signature approach in chase and cockpit. Give distant landmarks real scale through nearby objects, parallax and contact. Use bespoke level art and [Worldkit](../../../worldkit/README.md) public modules where they fit. Extract proven shared pieces once. Retire superseded sources and assets only after checking consumers. Keep provenance and the [material reference](levels/road-materials.md) current.
4. **Design sound with the action.** Time contacts, motion and warnings from the same events as gameplay. Check the [Sounds catalog](../src/audio/circuit-sounds.js), mute, retry and pause. Build coded effects independently for later spot checks. If a [sound model](audio/sfx.md#sound-design) would help, ask before generating the cue and let the user hear and approve the take before integration.
5. **Run one full [art pass](../.agents/skills/art-pass/SKILL.md).** Review the whole course with the independent critic and matched High/Low views, including landmark reveals, ordinary stretches and road detail at speed. If the critic’s final whole-course **High score is below 8/10**, run one more pass on the largest remaining weaknesses. At 8/10 or above, proceed directly to verification. Record the last pass’s whole-course High score.
6. **Finish only this course.** Use Node 22, [desktop-only level checks](../tools/level-checks/README.md) and the bounded [launch checks](../tools/level-checks/launch-gauntlet.md). Filter combined tests, including CPU camera cases. Keep checks muted and headless. Respect the player's driving sessions and servers. Refresh [menu previews](../ARCHITECTURE.md#circuit-preview-refresh) and affected consumers, verify assets, build and smoke-test the built level per the skill. Report the playable link, measured route and pace, where to drive the preserved moment, checks, outstanding concerns and commit status. Commit only on request.

## 01 Asterion Orbital

_[orbital](../src/levels/orbital/) · Exhibition circuit · First drive in the full game and optional in the demo_

**Keep the warping road.** Waves of [moving lattice openings](../src/levels/orbital/track/moving-lattice.js) race along the alloy deck, exposing the planet between the ribs while the magnets still hold you. Keep a steep Horizon dive into a broad catch. Make true jump gaps unmistakable.

**Launch day.** You're lining up inside a shipyard when the clamps release on a capital ship so large you mistook its hull for the station wall. Its departure uncovers a blue ocean. Sweep left around the vacated cradle, plunge towards the planet, then climb through the rings you saw edge-on from the grid. Cross beneath the departing keel on the return.

**The choice.** Take the inside line to pass on the climb or stay wide to straighten the approach to the jump. The deck opens beneath either line without changing thrust. Keep the yellow Vector strips easy to spot. Give the launch a deep mechanical release and a few seconds of quiet as the planet fills the view.

**Prove it.** Check the [Pike flight lesson](../src/core/flight-lesson.js), especially the spacing and IDs of `departure-vector`, `rise-aegis` and `rise-repulsor`. Leave room to learn one input at a time. Keep both introductory flights around 1.5–2 seconds at stock cruise with wide, clearly lit receivers. Check the Kestrel in both editions and the Workshop moving deck.

## 02 Vesper Forest

_[vesper-forest](../src/levels/vesper-forest/) · Early circuit · Reserve Injector reward_

**Keep the climb inside the tree.** Fly out over its crown and skim the river on the return. Polished amber resin carries speed. [Sticky sap](../src/levels/vesper-forest/surface.js) drags the ship when you stray off the clear line.

**A forest inside a tree.** You follow a river between buttress roots. A tight right puts you inside a hollow where a second forest grows on the inner walls. Climb past waterfalls pouring through cracks, burst through a sunlit fork, then bank over the crown. The river is a silver thread until you dive back down to skim it.

**The choice.** Sunlight picks out clear amber channels between sticky sap flows. Slip through a narrow opening on the bank or use the wider turn to pass a rival. Make the sap visible through the canopy before the turn. Let fluttering leaves give way to the hollow's deep timber resonance.

**Prove it.** This was second for sentiment and nineteenth for excitement. Make the climb, reveal and drop exhilarating while keeping the route forgiving in the Shrike. Check [Living Forest](../../../worldkit/modules/living-forest/) and Workshop's forest assets before removing old growth.

## 03 Cindercoil

_[cindercoil](../src/levels/cindercoil/) · Circuit · Bastion factory trial_

**Keep the lava crossing.** Molten rock surges across the road and drains speed and reserve on contact. Show the warning, the source of the diagonal spill and the outfall. Preserve the kick of a vent throwing you into flight.

**The caldera gives way.** On the rim, the road curves around a black island in a lake of lava. The island sinks. Follow the exposed throat down a corkscrewing service road, cut across the inside of the crater and climb past the broken rim as the eruption rises behind it. Frame the molten falls against slate ash and the ship against pale kiln tiles.

**The choice.** A row of vents exhales in order before the lava crosses the short line. Read the pressure wave early and slip ahead of it or hold a longer, sheltered bank. Keep the escape route readable through smoke. Give the vent a low intake followed by a heavy rolling crack.

**Prove it.** The top-five trial should reward confident lines in a loaned Bastion. Check a slow arrival and a pack arriving mid-surge. Tie obstruction and contact to the visible flow. Keep [Worldkit volcanic](../../../worldkit/modules/volcanic/) and Workshop consumers working. Capture a preview with the eruption visible.

## 04 Nacre Tempest

_[nacre](../src/levels/nacre/) · Ocean circuit · First campaign combat race and Demo Cup opener_

**Keep the giant worm jumping out of the ocean.** This is the player’s favorite memory here. Preserve the [original 280 m leviathan](../assets/levels/nacre/blender/leviathan/) and both encounters. The sea bulges, the head breaks through and the **whole animal arcs out of the ocean over the first jump**. You see the crown, fins and trailing body together against the storm before takeoff. Water drains in thin sheets. Later, deep in the trench, the same animal glides past the pressure windows from left to right. Give both moments room. The animal is a spectacle, never an obstacle or a quick-time event.

**The new drive.** Wind the pearl causeway through basalt sea stacks, turn into the breach and fly towards the tide observatory. Roll off its far wall into a luminous reef. Tight submerged turns open into a long view of the returning animal. Emerge through a breaking swell for a second great flight across the flooded caldera. A low underwater pulse becomes a wall of displaced water as you surface.

**The choice.** Read the upcoming crest through the rising spray on the piers. Take the exposed bank for a boost or collect a defensive pickup in the lee. Put that decision before the reveal so a first-time player can watch the animal and still see the landing.

**Prove it.** Start with the [breach timing and return path](../src/levels/nacre/environment/leviathan/path.js), [visibility tests](../tools/gate4-1-leviathan.test.mjs) and [trench study](../assets/levels/nacre/trench-study.png). Record the existing view about 300 m before takeoff. Re-anchor both encounters to the new geometry and speed. Check slow, cruise, boost and accelerating approaches in chase and cockpit, including an actual moving sequence. Verify the breach in the menu still, a clean first combat experience and the ocean dependencies in Workshop, Zephyr and Nightweir.

## 05 Nightweir

_[nightweir](../src/levels/nightweir/) · Downhill sprint · Needle contract_

**Keep the Blackstart sequence.** Turbines spin up and dark neighborhoods light up ahead of the player as the race descends from reservoir to working harbor. Give the wet streets and spillway flights a real city to connect.

**Race the return of power.** You crest a dam above an almost black city. Water hits the first turbine. A train pulls out across the gorge, and apartment windows light up in a wave that runs down the mountain ahead of you. Leap the spillway, cut through the station under that same train, then drop from the last lock towards a harbor now bright enough to reflect in the wet asphalt.

**The choice.** As the turbines start, the lights reveal the bend beyond the station. Brake before the underpass to set up the turn or carry speed into the boulevard for a pass. Keep permanent road guidance through every blackout. Let the view over the harbor show how much of the city you've brought back.

**Prove it.** Give the Needle time to brake into the harbor. Separate the illuminated racing surface from wet reflections. Check the [current Blackstart sequence](levels/nightweir.md), [Nightweir Lockdown](../src/levels/interceptor-nightweir/), water shared with Zephyr and the cost of switching on a district.

## 06 Worldspire

_[worldspire](../src/levels/worldspire/) · Downhill sprint · Apex Cup_

**Keep the crown-to-root plunge.** Wrap the descent around a single colossal dark spire. Break through distinct layers of cloud and thread the mineral heart before diving back outside. Let the player look up and recognize the road far above.

**Fall through a mountain.** At sunrise you can see the monolith's shadow cross three cloud decks. Launch from its crown, cut through a fracture and tip over into a nearly vertical descent down the hollow core. The ivory road rolls around you. You burst back into daylight underneath the bridge you jumped from. The last flight finally shows what the entire mountain is standing on.

**The choice.** Mineral dust spilling past the shaft entrance reveals the scale of the drop. Turn early to hug the inner wall or stay wide to see the exit sooner. Let the bass of air rushing through the stone fall away at the opening.

**Prove it.** Use the [old descent](levels/worldspire.md) to judge scale. Vary the spacing and attitude of the drops so each cloud layer feels different. Check the inverted sightline, portal clearance, a usable braking runout and performance where the entire spire is visible. Workshop borrows the landmark, mineral finish and sky.

## 07 Zephyr Basilica

_[zephyr](../src/levels/zephyr/) · Circuit · Precision invitation_

**Keep the waterfall flights.** Fly through curtains of water between suspended cathedrals. Preserve the broken rose window, the [falling belfry trailing water](../src/levels/zephyr/runtime.js) and the sensation of spray lingering after the crossing.

**A cathedral built to catch rain.** The first bank hides the ground until the graphite deck rolls out over empty sky. Water pours from one floating city into another. Cross the gulf through a broken rose window, dive behind the falls and ride up the outer wall of a reservoir. Your second leap cuts across the shafts of sunlight between the nave and its detached choir.

**The choice.** Rotating spill gates part the water in a traveling gap. Read the bronze vanes and aim through it for the fast line. A dry arch carries the pack around the outside. Let the water hit the cistern below with a deep rolling thunder. Keep the receiver visible through mist and backlight.

**Prove it.** Show where the water comes from and where it lands, even along quiet bridges. Check [Zephyr Skywell](../src/levels/zephyr-skywell/), the [Basilica kit](../../../worldkit/modules/basilica/) and materials shared with Nightweir and Worldspire. Make the dry line viable at ordinary cruise.

## 08 Saffron Leviathan

_[saffron](../src/levels/saffron/) · Desert circuit · Horizon Cup_

**Keep the living sandworm and the giant fossil you race through.** A traveling ridge disturbs the dunes, the armored [grazer](../src/levels/saffron/grazer.js) breaches low and drives forward, then its long body follows the head back under the sand. Preserve the contrast between slippery-looking gold glass and speed-sapping sand.

**Follow the skeleton beneath the dunes.** What looks like an ivory mountain range resolves into ribs when the wind strips sand from the crest. Dive through an eye socket into a vast buried skull, bank along the jaw and launch out into lavender daylight. A second ridge starts moving alongside you. The sandworm surfaces close enough to see sand spill from its armor.

**The choice.** Wind exposes bands of smoked gold glass. Read the plumes at the feet of the ribs and judge how far ahead to set up for the next clear band. Give the grains a low rushing scrape against the hull. The player should feel the contact exactly where the sand begins.

**Prove it.** Re-time the [worm’s path](../src/levels/saffron/environment/grazer-path.js) so the approach, breach and dive remain visible at race speed. Study the [fossil concept](../assets/levels/saffron/scene-reference.png) and the praised bone finish. Check rib openings, buried supports, baffles, sandfall contact and both edges of the landing. The old deck was 40 m wide. [Saffron Ossuary](../src/levels/eliminator-saffron/) still uses the fossil kit and scarp meshes. Filter the mixed camera tests for desktop.

## 09 Helion Flare

_[helion](../src/levels/helion/) · Circuit · Kestrel contract_

**Keep fire on the road.** Flares sweep across the deck and furnaces burn in your path. Actual [fire contact](../src/levels/helion/thermal.js) drags the ship, builds heat and cuts thrust. Leave visible flames and smoke on the hull. Shelter and cooling strips must give real relief.

**Outrun a solar eclipse.** You start on the cold side of an enormous shield. Its overlapping petals open one at a time, exposing an ocean of boiling plasma. Leap across the mouth of a radiator trench, skim its copper walls and roll beneath the shield just as a prominence curls over it. The climb back puts a second flight directly across the moving boundary of light and shadow.

**The choice.** A wall of flame sweeps across the white tiles ahead. Bank hard into the moving shadow to cool the ship, or slip behind the receding fire and take the shorter line through the furnaces. Keep a supported lane beside the optional vaults. Heavy shield shutters announce the change. Show heat and shelter clearly without making drivers stare into glare.

**Prove it.** Check the loaned Kestrel and the safe line when already hot. [Helion Breach](../src/levels/interceptor-helion/track/model.js) actually drives this route. Adapt Wraith's supported detours to every changed jump and divider. Check the thermal rules, target clearance and ceramics borrowed by Oriel, Nightweir and Worldspire.

## 10 Ravel

_[ravel](../src/levels/ravel/) · Circuit · Encore Cup_

**Keep the sail itself drivable.** Let the player climb the curled wall, ride a traveling swell that physically lifts the ship and pick a line through the broad braided sheets.

**Surf a sail as it unfurls.** The anchor fleet pays out a sheet of copper and ivory foil across the void. The deck rises under you, curls into a wall and throws the next ship into view over its lip. Cross between two ships, carve down the back of a moving fold and fly through the shadow of a giant reel into the final basin.

**The choice.** Watch a crease travel along the seams. Match its diagonal to carry speed high up the sail and reach the fast exit. Cut down into the trough for a shorter, calmer approach. Let the hull pick up the low strain of a cable drawing taut. Give the player the entire sheet to drive on.

**Prove it.** Compare [membrane motion and support](levels/ravel.md) at several swell phases. Keep normals, grip, launch support and rival routes aligned with the rendered surface. Check [Ravel Sailbreak](../src/levels/freestyle-ravel/) and Workshop before changing collector data, the anchor fleet or tension galleries.

## 11 Nomad Procession

_[nomad](../src/levels/nomad/) · Downhill sprint · Encore finale_

**Keep the moving carriers.** The race takes place on the decks of colossal wheeled vehicles. Launch from one hull and intercept a different moving deck. Preserve the contrast between dark cargo holds and the blinding open salt basin.

**Overtake a moving city.** You're running alongside a wheel taller than the buildings on its carrier. Bank up the loading ramp, race through a convoy market and launch out of the cargo doors as two carriers pass each other on different salt terraces. The next time you see that wheel it's rolling across a bridge above your head. End with a massive drop onto the lead ship as it turns into a white salt squall.

**The choice.** Track the moving stripes on the receiving deck. Judge how far to lead the carrier before committing to the jump. Let a slow wheel impact travel through the hull and shake loose a curtain of salt.

**Prove it.** Read the [motion model](levels/nomad.md). Verify relative velocity, real deck edges and recovery on moving ground. [Nomad Last Convoy](../src/levels/eliminator-nomad/track/model.js) uses the same road and motion. Check its first cut, later intervals and course-end result against the new duration. Keep the next landing visible through dust at every quality level.

## 12 Oriel

_[oriel](../src/levels/oriel/) · Circuit · Encore opener_

**Keep the world bending overhead.** Preserve the physical sun, the planted [garden chicanes](../src/levels/oriel/hazards.js), the climb onto the inhabited ceiling and the way flight pulls the ship back toward the cylinder wall.

**Race into your own sky.** A narrow canal curves up the wall of a rotating habitat. You cross it at street level, climb past terraced gardens and fly across the cylinder's end cap. A second city comes into focus overhead. As you settle onto its streets, the first canal hangs above your cockpit. On the flight home, aim for the same aqueduct you passed under at the start.

**The choice.** The moving shadow of a solar collector traces a bank across the wall. Ride high for a clear view through the chicane or thread the short route between the garden towers. A slow rush of air follows the passing collector. Ground every inversion with familiar houses, trees and water.

**Prove it.** Check orientation and recovery on both sides of the cylinder. Show continuous inhabited land through the transitions. [Oriel Sunvault](../src/levels/freestyle-oriel/environment.js) builds a scaled version of the shell and garden quarter. Check it alongside [Worldkit habitat](../../../worldkit/modules/habitat/) and Workshop.

## 13 Shatterline

_[shatterline](../src/levels/shatterline/) · Downhill sprint · Flight invitation and collection finale_

**Keep the broken downhill mass driver.** Preserve the mix of giant flights, rapid smaller gaps, transparent tubes, an exposed inversion and a dive underneath your earlier line.

**Launch alongside a mountain-sized accelerator.** A test sled ignites above the grid. You chase it down opposing switchbacks, cross its trail in midair and corkscrew into a transparent bore cut through the mountain. The sled vanishes into cloud. On the last jump the cloud opens below you and the whole launch array is falling away on either side.

**The choice.** Each bank of coils fires down the mountain with a heavy sequential thump. Use the rhythm to judge how long you have to finish a pass and line up for takeoff. Give the long flights different jobs. One reveals the route, another demands a deliberate change of heading before takeoff.

**Prove it.** Preserve the feeling of relentless descent and the clarity of the tube exits. Check the Freestyle tube consumers. The 37/37 cinematic uses a recorded finish. Update [completion configuration](../src/frontend/completion-config.js), regenerate all four hull captures with `npm run completion:capture` and watch the final jump through the credits.

## 14 Umbra Fold

_[umbra](../src/levels/umbra/) · Circuit · Apex Cup_

**Keep gravitational lensing at two scales.** The black hole bends the luminous disk around itself. The [ship lens](../src/levels/umbra/lensing.js) distorts the hull on the side being pulled. Keep the actual tidal steering force, curved flights and the directional HUD arc in sync.

**Lose the horizon.** Begin on a graphite service deck under cold observatory lamps. A familiar strip of road bends across the sky around a black hole. Launch through the broken telescope, roll halfway over and dive beneath the accretion disk. A warmer, impossibly close second view of the starting grid appears. You land beside it and realize you were looking at your own return all along.

**The choice.** Dust streams and a curved HUD cue show the direction of tidal pull. Enter wide and let gravity bend your line towards the aperture, or countersteer along the sheltered rail. Give the pull a low, uneven pressure sound. Keep the next receiver distinct from distorted scenery.

**Prove it.** Check offset entries and inverted steering. Match lens direction to the changing force as the ship leaves the deck, flies and lands. Inspect the pale receiver, recessed repair lights, graphite joints and observatory masonry from the ship. Check supports and near-road clearance. The previous 35 m deck shared [finish code](../src/levels/umbra/environment/materials.js) with the observatory. Check Workshop's sky and atlas and measure first-use stalls on Low.

## 15 Colossus Works

_[colossus](../src/levels/colossus/) · Circuit · Apex Cup finale_

**Keep the factory pushing the ship around.** Preserve the reversing auger rolls, presses and ejector rams that can strike you, and conveyor belts that sweep you sideways. The player can learn the machinery's rhythm.

**Follow one enormous machine through the factory.** Watch a glowing casting leave a furnace. Race it down a bank of rollers, sail over a stamping pit, then plunge beneath the press as it forms the piece. A crane swings the finished gear over your second flight. On the climb back to the grid it engages a wheel the size of the building you just drove through.

**The choice.** Watch the flywheel and read the painted teeth before the moving belt. Use the sideways shove to sling into the next bend between strokes, or hold the fixed apron and pass under the return arm. Give each machine a different low rhythm, with a perceptible intake before impact.

**Prove it.** Build on the [machinery reference](levels/colossus.md). Separate real strike zones from the background production cycle. Keep the belt direction, moving solids, recovery and [contact feedback](../src/effects/race-feedback.js) synchronized. Let the return machinery dominate its supports. Check [Crucible Dispatch](../src/levels/interceptor/) and Workshop before replacing the quarry, halls or sky.

## After all 15 revamps

Align all game documentation with the finished courses and remove stale instructions, outdated examples and broken links.

Fold reusable lessons into [new-track](../.agents/skills/new-track/SKILL.md) in general terms. Sweep for leftover assets. If only Workshop still uses a retired biome, remove it there with a [fallback for saves and drafts](TRACK_EDITOR.md#around-your-road). Leave [preset redesign](../track-editor-roadmap.md#revamp-workshop-presets) for later. Delete unused assets, update the [manifest](ASSET_MANIFEST.json), then remove this brief and all references to it.
