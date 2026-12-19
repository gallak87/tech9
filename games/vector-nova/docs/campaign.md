# Campaign · The Tenth Seat

You borrow a factory ship for one exhibition, earn the last open seat and build a fleet capable of winning the Tour. Your number, equipment, grid position and trophies tell the story. No recurring cast or rival scorecards are required.

## Handoff · Careers and pilots

- **Career** is a [save slot](intro-and-profiles.md). Keep the three renameable slots and one-click create or continue. **Campaign** is the guided sequence inside that save. **Quick Race** stays one tab away with its existing setup.
- The eight stops through Cindercoil are playable. Glasswake earns the Independent license and number 10. There is no pilot picker or portrait reveal. Next, playtest Founders with only guaranteed upgrades and resolve the shared cup question below before extending the Tour.
- **Pilot identity is undecided.** An optional Garage preference shared across saves is one possibility. Keep character creation out of the launch flow. The cockpit still uses ship colors.
- [createPilotBust({ model })](../tools/pilot-bust/model.js) returns a Three.js group and a dispose function. `aero` has a diagonal zip and red shoulder trim. `rally` has quilting, a straight zip and no straps. Both are jacket studies only. The helmet was discarded.
- The study reuses [cockpit sleeves](../src/ships/cockpit/driver.js) and [fabric](../src/ships/cockpit/fabric.js). It is still a static bust. If pilots return, use one model and rig across views. Avoid maintaining a separate menu torso.

## Playable opening

Campaign opens after career selection in the full game. Quick Race keeps the existing setup and Garage one tab away. Select a future event to preview it or a finished event to improve a medal. The [event list](../src/progression/saga.js) owns the sequence. A championship reads its tracks from the [cup schedule](../src/race/cup.js).

| Stop              | Challenge                                  | First clear                 |
| ----------------- | ------------------------------------------ | --------------------------- |
| Asterion Orbital  | Bring a loaned Kestrel home from P10       | Reserve entry in a Shrike   |
| Costa Aurea       | Finish from P6 with boost and shield gates | Top speed I                 |
| Vesper Forest     | Finish from P8                             | Reserve Injector            |
| Jackpot Boulevard | P10 to top seven                           | Slipstream Drive            |
| Nacre             | Finish a combat heat                       | Deflector                   |
| Glasswake         | Finish in the top five                     | Entry 10 and Acceleration I |
| Founders Cup      | Score in every round                       | Tour entry and Handling I   |
| Cindercoil        | Top five in a reinforced loaner            | Bastion                     |

Asterion starts in P10 with Jump Drive and Slipstream fitted. The same indicators used in Alpine Rush and Neon Narrows guide the pilot through the shield gate, a jump over a rival’s charging Repulsor, a Slipstream pass and a boost roughly 400 metres later. Each cue allows up to 3.8 seconds of slow motion and ends on success. The jump needs a nearby threat. Slipstream needs a valid target after landing. If no draft opens, the boost lesson can still run from 700 metres. Prompts follow the current bindings and never block a finish.

Heats fill spare slots for that run. **Fit gear & start cup** saves the displayed additions in empty slots. Factory loans leave the Garage unchanged. The first podium per event adds two progress points, except in the exhibition. Replays can improve medals and earn normal race progress. First-clear prizes never repeat. An owned prize becomes an unclaimed fleet upgrade while one remains.

## Proposed continuation

1. **World Tour** — Offer three invitations at once. Let the pilot pick two to qualify. Keep the third available for medals. Use tracks with distinct skills, such as an Alpine Rush glide and a Neon Narrows transfer.
2. **Factory contracts** — Give each chassis a specialist event. Lend a tuned ship before asking the pilot to earn it. Let pilots keep a successful build as a Garage preset.
3. **Apex** — Qualify through results across disciplines. Put the title on the line in one final series. Winning replaces entry 10 with 01.
4. **Homecoming** — Return to Asterion in the player's own ship against their exhibition ghost. Record a compatible opening run first. Offer a target time for older saves. Keep the existing 37-unlock collection finale and Encore separate from winning the title.

## Open decision · Championships

**Keep shared cups** is the leading option for playtesting. Founders already shares its run and wins with Quick Race. A valid finish in each round after qualification advances the story from either menu. A win earns the trophy. A previous win keeps its trophy. The pilot still races the story event.

Before expanding, decide whether a past finish should count retroactively. Store best finish and completion separately from wins, show both in Quick Race → Championships, and allow repeat entries without duplicate prizes. Keep the lineup editable until the track selection settles.

**Retire cups** if the second schedule adds little. Move each ship, mode and equipment unlock to an equivalent campaign event and preserve existing wins, claims and saves. Playtest the first championship with only guaranteed upgrades before deciding.
