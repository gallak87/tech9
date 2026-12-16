# VECTOR//NOVA roadmap

Current direction updated on **2026-12-16**. Remaining work covers the first race, release integration, specific device faults, code maintenance and presentation. Completed art and critic campaigns remain closed.

## Current baseline

- Track Workshop supports direct 3D editing, seeded circuits and downhill courses up to 20 km, jumps, scenery presets, pickups and test drives. Saved tracks are playable in Quick Race, Practice and Time Trial. Time Trial keeps course-specific personal records.

- All four player ships have 3D cockpits with live telemetry. C or a right-stick click cycles the driving cameras.
- The full game has twenty racing courses, five championships available from the start plus the unlockable Encore Cup, four playable ships and a ten-racer field. Quick Race, Practice, continuous circuit Time Trials, sprint trials, saved bests and personal ghosts are implemented. Course details and shared rules live in [architecture](ARCHITECTURE.md) and the [level API](docs/LEVEL_API.md).
- The career collection has **37 unlocks: 28 rewards plus nine mode-course unlocks**. Six enhancement tracks, six equipped abilities, Quad Core, the live Garage, physical combat/contact and demo-to-full save transfer are implemented. Completing the collection opens the original Oriel, Ravel and Nomad Procession courses, Encore Cup and the Shatterline completion cinematic. Browser developer modes require `showcase=1` to preview that cinematic. The manual title screen, three named career slots, top-level navigation and shared audio controls are described in [entry and careers](docs/intro-and-profiles.md).
- Eight songs, local music/SFX generation, browser publishing and offline Electron demo/full packages exist. Startup selects Blue Hour and honors the saved startup-pause preference. See [audio](docs/audio/README.md), [desktop builds](docs/steam/desktop.md) and the [release checklist](docs/steam/release.md).
- Freestyle, Eliminator and Interceptor each have three standalone courses integrated into main and complete the planned mode additions. Their course chains and progression are in [architecture](ARCHITECTURE.md#session-devices-and-replay).

## Now

### Deferred FPS, devices and release readiness

- [ ] Revisit FPS and first-use frame pacing in Worldspire, Nightweir and Umbra, including Umbra Low's shader/program-reflection stalls. Keep GPU/CPU profiling separate from unprofiled acceptance measurements.
- [ ] Reproduce the reported iPhone 13 graphics-context loss after Halcyon's countdown on the affected hardware and collect failure timing and graphics diagnostics. Browser emulation cannot establish whether this device-specific fault remains after the rendering-budget fixes.
- [ ] Move the game and desktop CI into a private repository when ready; decide what remains publicly playable. Complete the remaining hardware, distribution and store gates in the [release checklist](docs/steam/release.md).

## Next

### First race and demo proposals

- [ ] Test a skippable **Learn to Fly** introduction in both editions. Let players go straight to racing and replay the lesson later.
- [ ] Watch new players try Jackpot Boulevard as their first Quick Race and Nacre Tempest as the Demo Cup opener. Check whether they can clear the rooftop jumps and use the bumpers before recording store footage.
- [ ] Follow the [Steam release plan](docs/steam/release.md) for the Windows demo and full game. Prepare the Steamworks SDK outside the repository, verify both builds through SteamPipe and keep offline play working.

### Controller ergonomics

- [ ] Rework the racing controller button layout across presets. Keep steering, boost, airbrakes, equipment and camera switching reachable during cornering. Test simultaneous inputs on a physical controller and update the in-game prompts and control guide to match.
- [ ] Compare D-pad left/right with the bumpers for equipment slots 3–4. Reaching for the D-pad can take the left thumb off the steering stick mid-corner. The Standard Gamepad layout includes both bumpers, and the Shoulders preset already uses them for airbrake and boost. Test both layouts through Steam Input on representative controllers and check whether bumper use conflicts with braking or boosting before choosing a layout. [Standard Gamepad mapping](https://www.w3.org/TR/gamepad/#remapping)

### Worlds, effects and presentation

- [ ] Playtest the cockpit changes across all four ships. Review boost kick, braking, cornering and crest motion for comfort at race speed. Check road visibility, gauge readability and glove clearance at full steering lock, then compare with Reduced Motion enabled.
- [ ] Refactor pickup placement on the remaining built-in courses, using Halcyon Speedway and Nacre Tempest as the completed references. Pace combat around launch traffic, jumps and track landmarks. Pair offensive gates with readable Aegis routes where appropriate, preserve useful boost strips and mode-specific mechanics, and playtest each layout before committing it.
- [ ] Broaden static collision coverage where driving reveals missing scenery contacts outside current deck/jump corridors. Add sparks for actual contacts and consider bounded scrape marks; the shared physical racer-contact system already exists.
- [ ] **Worldkit weather/VFX unification:** consolidate the reusable parts of [Glasswake's local snow/gust layers](src/levels/glasswake/weather/index.js) and [Nomad's wheel-salt wakes](src/levels/nomad/dust.js) with the public [Worldkit weather package](../../worldkit/modules/weather/README.md). Share seeded GPU particles, wind/turbulence, fading/culling, quality budgets and resource ownership through public APIs; keep wheel-contact history, moving/stacked surfaces and racing exclusions level-owned. Match High/Low appearance, pause/seek behavior and frame cost before migrating either consumer; the current static precipitation/cover field is not a direct moving-wheel emitter.
- [ ] Review Saffron surroundings/clearance against its canonical 40 m roadway. Scope Umbra's adjacent scenery, supports and observatory against its canonical 35 m roadway.
- [ ] **Colossus:** after human review, subordinate the gantry's tall support forest, strengthen the return district's dominant machinery and develop enamel/foundation form shading. The completed broad pass did not earn AAA approval; small machinery detail remains later work.
- [ ] Fit Arc attachments, projectile origins and surrounding pickup effects to every fleet/rival hull. Review offsets, spread and scale in the desktop developer inspector and gameplay without changing shared timing or combat rules.
- [ ] Reassess Umbra's road-finish direction and older graphite/metal, masonry, recessed-lighting and arrival-framing requests against current visuals before assigning another pass.
- [ ] Reassess optional Zephyr waterfall/island/masonry polish and Saffron bone erosion, creature armor, sandfall and ordinary scenery. These are retained directions, not permission to resume completed critic loops.
- [ ] Capture a landmark-focused menu still for Cindercoil’s lava, following the Nacre breach capture. Save poses and event timing using the existing [preview workflow](ARCHITECTURE.md#circuit-preview-refresh); ordinary ship-free previews exist.
- [ ] Plan actual 3D hull enhancements and mounted equipment with user art direction. Start from the [attachment concepts](assets/rewards/icons-v2/), define per-hull hardpoints, scale and clearance, and preserve fleet silhouettes; current icons/notches/effects are prototypes for this model work.

### Asset storage and packaging

- [ ] **Reduce the asset footprint.** The 2026-12-01 audit measured 1.26 GiB of tracked game files.
  - Review archival storage for the finished RC6 trailer (42.4 MiB). Retain its edit plan and provenance. [RC6 trailer](marketing/rc6/README.md)
  - Review archival storage for Blender projects (170.0 MiB), Halcyon's asphalt source PNGs (48.4 MiB), and reward-icon originals (40.6 MiB). Keep required export inputs and provenance available. [Asset manifest](docs/ASSET_MANIFEST.json)
  - Profile remaining shipped assets, including Nightweir's textures. Compare package size, cold course load and collision when optimizing models or textures. [Desktop packaging policy](tools/desktop/policy.mjs)

## Later

See the [track editor roadmap](track-editor-roadmap.md) for mixed biomes, cross-biome props/hazards, selectable skies and the deferred optional trick-scoring setting.

### Optional systems and content

Story, open-world and manual-aiming directions remain separate proposals.

- [ ] Consider briefings and a dedicated podium presentation, or a field larger than ten racers after measuring performance and independent finishes.
- [ ] Consider badges, cosmetics, titles, difficulty milestones and build/loadout codes. Further offensive devices, side attacks, destructive ship damage, online systems, procedural campaign tracks and a consumable economy each need separate scope.
- [ ] Consider bronze/silver/gold mastery targets and clearer sector improvement. Prototype perceived speed through camera/FOV, nearby geometry, audio and frame pacing before propulsion changes; preserve approved handling and 0.3 assistance outside an assigned experiment.
- [ ] Revisit the Umbra gravity-lens arrow that can imply steering toward the pull when the player must counter-steer.

### Tornado Alley and Jackpot Boulevard audio

#### Phase 5 — Environmental acoustics and secondary ambience

- [ ] **Both circuits.** Build on the existing speed, flight and flyby cues. Use Web Audio for short reflections under bridges and inside galleries, fading back to open air on exit. In cockpit view, soften exterior sounds and add subtle chassis resonance. Check that gust warnings, bumper chimes and landing cues stay clear at race speed.
- [ ] **Tornado Alley.** Synthesize distant storm rumble, blade sweeps timed to turbine rotation and close wheat rustle. Shape a [Small-SFX](docs/audio/sfx.md) rain recording to follow the squall. Give the Silo Spiral a metallic echo and the gantry, underpass and dry spillway distinct passing reflections. Reserve rushing water for a visible flow.
- [ ] **Jackpot Boulevard.** Try quiet Small-SFX recordings of casino activity and distant night traffic near the resorts. Keep speech indistinct and leave music to Tunes. Synthesize reflections in the marquee galleries, metallic passes timed to each Royal Flush ring and deeper mechanical sweeps along the Vault wall ride.
- [ ] Make every new effect audible in races and in [Sounds](docs/audio/sounds.md#circuit-auditions). Offer isolated layers and complete passes. If a model take falls short, replace it during authoring and ship one version per layer with no runtime substitute.

#### Phase 6 — Circuit music

Use the [local ACE-Step 1.5 workflow](docs/audio/README.md) to audition 30-second sketches in Tunes. Get listening feedback before producing full tracks. Check the race mix and loop transitions, then add approved songs to the shared player-controlled pool.

- [ ] **Pressure Drop** for Tornado Alley · 142 BPM, D minor. Dark progressive trance and driving breakbeats, with rolling bass and ominous synths that build as the storm approaches.
- [ ] **House Edge** for Jackpot Boulevard · 132 BPM, F♯ minor. French electro and progressive house, with syncopated bass, glossy analogue synths and restrained brass accents. Keep the casino jingles in the bumper effects.

### Audio, authoring and tools

- [ ] Expand beyond the eight-song pool only if useful; the earlier target was roughly sixteen. Finalize circuit assignments, race mix and audible loop transitions with the user. Blue Hour is tagged for Halcyon; seven tracks remain general mix auditions.
- [ ] Optionally package the existing prompt → sequential render → Tunes audition → human-feedback process as an audio-generation Skill. Reuse its guide, provenance and one-current-take rules.
