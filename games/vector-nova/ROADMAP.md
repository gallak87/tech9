# VECTOR//NOVA roadmap

## Current baseline

- Four ships with live cockpits, 22 racing courses, [six regular championships plus Encore](docs/campaign.md#championships-and-rewards), nine specialist courses and ten-racer grids. Quick Race, Practice, Time Trial, personal ghosts, Freestyle, Eliminator and Interceptor share the [game runtime](ARCHITECTURE.md).
- [Three careers](docs/intro-and-profiles.md), 37 unlocks, the Garage and the Shatterline completion cinematic. [Track Workshop](docs/TRACK_EDITOR.md) supports 3D editing and custom races, practice and local trials. Eight [songs](docs/audio/README.md) ship with browser and [offline desktop builds](docs/steam/desktop.md).
- Completed art and critic campaigns stay closed.

## Now

Launch **single-player first**. Keep the current courses, Road to Apex, optional Specials and Easy–Hard opponents. Tune how racing feels before freezing competitive times. Live multiplayer is parked for launch.

### Driving feel and airbraking

- [ ] **Establish a baseline.** Drive a stock Kestrel on Nacre Tempest, Alpine Rush and Worldspire. Repeat in a race with Needle, Slipstream and Injector. Record speed, time from seeing a turn to steering, wall contacts and missed landings. Compare the same section in chase and cockpit with the speedometer hidden. Keep a change only if the extra speed is perceptible and the next braking point and landing stay readable.
- [ ] **Make high speeds feel distinct.** Playtest the [shared speed curve](src/presentation/speed.js) through cruise, boost and draft up to 1,300 km/h. Compare [chase](src/camera/index.js), [cockpit](src/camera/cockpit.js), [race feedback](src/effects/race-feedback.js), each ship’s [engine](src/audio/propulsion.js) and [air pressure](src/audio/flight.js). Try near-road markers and passing sounds separately. Preserve the view of the next corner, minimal blur and Reduced Motion.
- [x] **Measure steering and airbraking.** Compare steering alone, braking, tapping and holding airbrake across all four ships using the [handling probe](tools/handling-probe.mjs) and [regression checks](tools/magnetic-handling.test.mjs).
- [ ] **Playtest release timing.** Check short corrections and reversals in chase and cockpit. A tap should help place the ship, a hold should commit it to a bigger slide, and the wake and sound should make it easy to tell when grip returns. Compare timed release with holding through the bend.
- [ ] **Check shared controls.** Preserve 0.3 steering assistance and existing bindings. Test keyboard and controller, including boost while airbraking, Alpine wings, Momiji tethers, Neon Narrows deck changes and Freestyle. If a course still feels slow, try one small change to its [cruise or boost scale](src/physics/index.js) at a time. Recheck jumps, AI lines and braking distance before accepting it.
- [ ] **Reward recoveries.** Try a late [Jump Drive rescue](src/physics/flight.js) after a short takeoff on Shatterline. Compare the current four-second Stabilizer against a short sideways thrust that trades speed for a better landing. Test whether pilots choose Jump for height and the alternative for lateral misses when Slipstream and Injector compete for slots. Leave stock trials free of equipment.

### Time Trial revamp

Build on the [current records and ghosts](ARCHITECTURE.md#time-trials-and-player-records). Keep every local step playable offline. Follow the [Steam checklist](docs/steam/release.md#time-trial-leaderboards-and-ghosts) for steps 2–4.

1. **Personal bests and ghosts.** Show the target, ship, run type and ghost availability together at setup. Offer a ghost toggle. Show the last attempt against the best, distinguish individual sector gains from cumulative splits and explain invalid attempts. Keep circuits running through the line, separate standing and flying laps, and give sprints a one-action retry. Preserve the previous best through a bad lap or failed save.
2. **Global and Around Me.** Finish the existing ranking views. Show the gap to the next faster time and let the pilot start the matching trial directly. Keep the selected course, ship filter and start type when returning to the board.
3. **Friends.** Use the same boards and controls. Select a friend's time to chase, show the gap at the finish and keep personal records available when no friend has posted a time.
4. **Downloadable ghosts, after launch.** Offer a choice between a compatible leaderboard ghost and the pilot's own ghost. Label the target and keep its playback separate from the pilot's saves. A missing download must never delay a run.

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

Proceed with Phase 7's single-player services independently of Phase 6 capacity testing. Gate lobbies and invitations separately from Steam sign-in. Prioritize [Steam Workshop track sharing](docs/steam/release.md#steam-workshop) ahead of live racing after launch. When multiplayer resumes, run the [two-machine test](docs/steam/desktop.md#two-machine-steam-test) before committing to a public player count.

### Performance and devices

- [ ] Revisit FPS and first-use frame pacing in Worldspire, Nightweir and Umbra, including Umbra Low's shader/program-reflection stalls. Keep GPU/CPU profiling separate from unprofiled acceptance measurements.
- [ ] Reproduce the reported iPhone 13 graphics-context loss after the race countdown on the affected hardware and collect failure timing and graphics diagnostics. Browser emulation cannot establish whether this device-specific fault remains after the rendering-budget fixes.

## Next

### Tunes expansion

- [ ] Grow the [eight-song playlist](src/audio/tracks.js) toward **roughly 16** in small batches. Start with the two circuit briefs below. Listen through a full cup before choosing the next pair. Prioritize different rhythms, energy levels and recognizable openings over a quota or one song per circuit.
- [ ] Keep Blue Hour as the opener and retain manual selection, pause, shuffle and repeat across race restarts. Check each addition against engines, passing ships, airbrakes and landing cues in chase and cockpit. Review volume changes, transitions and loops by ear.
- [ ] For each approved song update the [catalog and source assets](assets/music/README.md), [manifest](docs/ASSET_MANIFEST.json) and offline exports. Verify navigation and playback in both desktop editions.

#### First pair of circuit songs

Audition 30-second sketches in [Tunes](docs/audio/README.md#in-game-audition). Get listening feedback before producing full tracks. Add approved songs to the shared playlist.

- [ ] **Pressure Drop** for Tornado Alley · 142 BPM, D minor. Dark progressive trance and driving breakbeats, with rolling bass and ominous synths that build as the storm approaches.
- [ ] **House Edge** for Jackpot Boulevard · 132 BPM, F♯ minor. French electro and progressive house, with syncopated bass, glossy analogue synths and restrained brass accents. Keep the casino jingles in the bumper effects.

### Course audio

- [ ] Revisit effects one course at a time as playtesting reveals issues. Use [Sounds](docs/audio/sounds.md#circuit-auditions) to isolate the cue and check how it reads at racing speed over propulsion and music. Follow the [sound design guide](docs/audio/sfx.md#sound-design) for coded effects and proposed model work.

### First race and demo proposals

- [ ] Watch first-time players try the [Asterion exhibition](docs/campaign.md#exhibition-cues) in both editions. Check whether demo players can find the cup and Quick Race without completing the exhibition.
- [ ] Watch new players try Jackpot Boulevard as their first Quick Race and Nacre Tempest as the Demo Cup opener. Check whether they can clear the rooftop jumps and use the bumpers before recording store footage. Track the [Windows release gates](docs/steam/release.md#release-gates) separately.
- [ ] Use the existing [trailer](marketing/rc7/README.md) post to invite optional demo feedback. Ask where players first needed to slow down and which section they wanted to retry.

### Controller ergonomics

- [ ] Playtest Race, Shoulders and Arcade on Xbox, PlayStation and Steam Deck. Check simultaneous steering, boost, airbrake, equipment and Freestyle spins. Verify physical button prompts when Steam Input remaps a controller using the [Steam Input handoff](ARCHITECTURE.md#menu-input-contract).

### Worlds, effects and presentation

- [x] **Garage.** [Factory 07](public/assets/ships/factory-07.webp) with a live ship and floor reflection, ten live performance meters, Equipment with binding and slot controls, [Tuning](src/frontend/garage-tuning.js), Appearance and Statistics. Each ship remembers its power, grip, boost, airbrake and flight settings alongside paint, three saved looks and driving history. Time Trials stay stock. The backdrop can be swapped independently of the preview.
- [ ] Playtest the cockpit changes across all four ships. Review boost kick, braking, cornering and crest motion for comfort at race speed. Check road visibility, gauge readability and glove clearance at full steering lock, then compare with Reduced Motion enabled.
- [ ] Refactor pickup placement on the remaining built-in courses, using Nacre Tempest as the reference. Pace combat around launch traffic, jumps and track landmarks. Pair offensive gates with readable Aegis routes where appropriate, preserve useful boost strips and mode-specific mechanics, and playtest each layout before committing it.
- [ ] Broaden static collision coverage where driving reveals missing scenery contacts outside current deck/jump corridors. Add sparks for actual contacts and consider bounded scrape marks; the shared physical racer-contact system already exists.
- [ ] **Worldkit weather/VFX unification:** consolidate the reusable parts of [Glasswake's local snow/gust layers](src/levels/glasswake/weather/index.js) and [Nomad's wheel-salt wakes](src/levels/nomad/dust.js) with the public [Worldkit weather package](../../worldkit/modules/weather/README.md). Share seeded GPU particles, wind/turbulence, fading/culling, quality budgets and resource ownership through public APIs; keep wheel-contact history, moving/stacked surfaces and racing exclusions level-owned. Match High/Low appearance, pause/seek behavior and frame cost before migrating either consumer; the current static precipitation/cover field is not a direct moving-wheel emitter.
- [ ] Fit Arc attachments, projectile origins and surrounding pickup effects to every fleet/rival hull. Review offsets, spread and scale in the desktop developer inspector and gameplay without changing shared timing or combat rules.
- [ ] Plan actual 3D hull enhancements and mounted equipment with user art direction. Start from the [attachment concepts](assets/rewards/icons-v2/), define per-hull hardpoints, scale and clearance, and preserve fleet silhouettes; current icons/notches/effects are prototypes for this model work.

### Asset storage and packaging

- [ ] **Clean up unused course assets.** Trace old sources and exports through races, specialist modes, previews, desktop builds and Workshop. Remove files with no remaining consumers or build dependencies and update the [asset manifest](docs/ASSET_MANIFEST.json). Handle assets still used only by Workshop during the [preset refresh](track-editor-roadmap.md#revamp-workshop-presets).
- [ ] **Reduce the asset footprint.** The 2026-12-01 audit measured 1.26 GiB of tracked game files.
  - Review archival storage for the [High Stakes review movie](marketing/rc7/README.md). Retain its edit plan and provenance.
  - Review archival storage for Blender projects (170.0 MiB), the shared asphalt source PNGs (48.4 MiB), and reward-icon originals (40.6 MiB). Keep required export inputs and provenance available. [Asset manifest](docs/ASSET_MANIFEST.json)
  - Profile remaining shipped assets, including Nightweir's textures. Compare package size, cold course load and collision when optimizing models or textures. [Desktop packaging policy](tools/desktop/policy.mjs)

## Later

See the track editor roadmap for the [Workshop preset revamp](track-editor-roadmap.md#revamp-workshop-presets), mixed biomes, cross-biome props/hazards, selectable skies and the deferred optional trick-scoring setting.

### Optional systems and content

See [Road to Apex](docs/campaign.md#remaining-work) for campaign plans. Open-world and manual-aiming ideas remain separate proposals.

- [ ] Consider briefings and a dedicated podium presentation.
- [ ] Let pilots choose earned [license badges](docs/campaign.md#world-champion) for their ship and jacket independently in the Garage. Default to the current license badge and keep cosmetic choices separate from career rank.
- [ ] Consider other cosmetics, titles, difficulty milestones and build/loadout codes. Further offensive devices, side attacks, destructive ship damage, procedural campaign tracks and a consumable economy each need separate scope.
- [ ] Keep mastery medals and Ultra difficulty parked. Before adding a fifth ship, compare the four hulls on technical corners, long straights and jump recoveries. Prototype a new driving style on an existing hull only if it creates a distinct line choice with a real drawback.

### Tornado Alley and Jackpot Boulevard ambience

- [ ] **Both circuits.** Build on the existing speed, flight and flyby cues. Use Web Audio for short reflections under bridges and inside galleries, fading back to open air on exit. In cockpit view, soften exterior sounds and add subtle chassis resonance. Check that gust warnings, bumper chimes and landing cues stay clear at race speed.
- [ ] **Tornado Alley.** Synthesize distant storm rumble, blade sweeps timed to turbine rotation and close wheat rustle. Let the rain build and fade with the squall. Give the Silo Spiral a metallic echo and the gantry, underpass and dry spillway distinct passing reflections. Reserve rushing water for a visible flow.
- [ ] **Jackpot Boulevard.** Try quiet casino activity and distant night traffic near the resorts. Keep speech indistinct and leave music to Tunes. Synthesize reflections in the marquee galleries, metallic passes timed to each Royal Flush ring and deeper mechanical sweeps along the Vault wall ride.
- [ ] Follow the [sound design guide](docs/audio/sfx.md#sound-design) for coded effects and any proposed model work. Make every new effect audible in races and in [Sounds](docs/audio/sounds.md#circuit-auditions). Offer isolated layers and complete passes. Ship one version per layer with no runtime substitute.

### Audio, authoring and tools

- [ ] Optionally package the existing prompt → sequential render → Tunes audition → human-feedback process as an audio-generation Skill. Reuse its guide, provenance and one-current-take rules.
