# VECTOR//NOVA roadmap

## Current baseline

- Four ships with live cockpits, 20 racing courses, six championships, nine mode courses and ten-racer grids. Quick Race, Practice, Time Trial, personal ghosts, Freestyle, Eliminator and Interceptor share the [game runtime](ARCHITECTURE.md).
- [Three careers](docs/intro-and-profiles.md), 37 unlocks, the Garage and the Shatterline completion cinematic. [Track Workshop](docs/TRACK_EDITOR.md) supports 3D editing and custom races, practice and local trials. Eight [songs](docs/audio/README.md) ship with browser and [offline desktop builds](docs/steam/desktop.md).
- Completed art and critic campaigns stay closed.

## Now

### Steam and multiplayer

| Phase | Scope                                                             | Status                                                                               |
| ----- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 1     | Native Steamworks bridge, identity, overlay and offline fallback  | Module builds locally                                                                |
| 2     | Time Trial rankings, achievements and presence                    | UI and integration code ready for service testing                                    |
| 3     | Race menu, invites, search and local lobbies                      | Local discovery and joining tested                                                   |
| 4     | Synchronized starts, prediction and host results                  | Tested locally                                                                       |
| 5     | Host-controlled contacts, pickups and weapons                     | Tested locally                                                                       |
| 6     | Ten seats, public matching, AI fill, guest takeover and rematches | [Steam 480 and capacity tests pending](docs/steam/release.md#multiplayer-validation) |
| 7     | Production rankings, achievements, Cloud and SteamPipe            | [Needs VN App IDs](docs/steam/release.md#phase-7--production-steam-integration)      |

Next, run the [two-machine test](docs/steam/desktop.md#two-machine-steam-test) and validate larger groups before committing to a public player count. Keep casual races player-hosted. Consider downloadable ghosts, Workshop sharing or dedicated ranked servers separately after launch.

### Track Workshop

- [ ] [Migrate Glasswake to the comet biome](track-editor-roadmap.md#next-up). Preserve existing custom tracks and retire the remaining glacier assets once the editor, build tools and desktop packages no longer use them.

### Performance and devices

- [ ] Revisit FPS and first-use frame pacing in Worldspire, Nightweir and Umbra, including Umbra Low's shader/program-reflection stalls. Keep GPU/CPU profiling separate from unprofiled acceptance measurements.
- [ ] Reproduce the reported iPhone 13 graphics-context loss after the race countdown on the affected hardware and collect failure timing and graphics diagnostics. Browser emulation cannot establish whether this device-specific fault remains after the rendering-budget fixes.

## Next

### First race and demo proposals

- [ ] Watch first-time players try the [Asterion exhibition](docs/campaign.md#exhibition-cues) in both editions. Check whether demo players can find the cup and Quick Race without completing the exhibition.
- [ ] Watch new players try Jackpot Boulevard as their first Quick Race and Nacre Tempest as the Demo Cup opener. Check whether they can clear the rooftop jumps and use the bumpers before recording store footage. Track the [Windows release gates](docs/steam/release.md#release-gates) separately.

### Controller ergonomics

- [ ] Playtest Race, Shoulders and Arcade on Xbox, PlayStation and Steam Deck. Check simultaneous steering, boost, airbrake, equipment and Freestyle spins. Verify physical button prompts when Steam Input remaps a controller using the [Steam Input handoff](ARCHITECTURE.md#menu-input-contract).

### Worlds, effects and presentation

- [ ] Playtest the cockpit changes across all four ships. Review boost kick, braking, cornering and crest motion for comfort at race speed. Check road visibility, gauge readability and glove clearance at full steering lock, then compare with Reduced Motion enabled.
- [ ] Refactor pickup placement on the remaining built-in courses, using Nacre Tempest as the reference. Pace combat around launch traffic, jumps and track landmarks. Pair offensive gates with readable Aegis routes where appropriate, preserve useful boost strips and mode-specific mechanics, and playtest each layout before committing it.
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
  - Review archival storage for the [High Stakes review movie](marketing/rc7/README.md). Retain its edit plan and provenance.
  - Review archival storage for Blender projects (170.0 MiB), the shared asphalt source PNGs (48.4 MiB), and reward-icon originals (40.6 MiB). Keep required export inputs and provenance available. [Asset manifest](docs/ASSET_MANIFEST.json)
  - Profile remaining shipped assets, including Nightweir's textures. Compare package size, cold course load and collision when optimizing models or textures. [Desktop packaging policy](tools/desktop/policy.mjs)

## Later

See the [track editor roadmap](track-editor-roadmap.md) for mixed biomes, cross-biome props/hazards, selectable skies and the deferred optional trick-scoring setting.

### Optional systems and content

Story, open-world and manual-aiming directions remain separate proposals.

- [ ] Consider briefings and a dedicated podium presentation.
- [ ] Consider badges, cosmetics, titles, difficulty milestones and build/loadout codes. Further offensive devices, side attacks, destructive ship damage, procedural campaign tracks and a consumable economy each need separate scope.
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

- [ ] Expand beyond the eight-song pool only if useful; the earlier target was roughly sixteen. Finalize circuit assignments, race mix and audible loop transitions with the user. Blue Hour opens the shared playlist.
- [ ] Optionally package the existing prompt → sequential render → Tunes audition → human-feedback process as an audio-generation Skill. Reuse its guide, provenance and one-current-take rules.
