---
name: new-track
description: Design, build or revamp a built-in VERTICAL//NOVA racing circuit or sprint, from biome pitches and route previews through playable mechanics, rival tuning, scenery, sound, verification and art review. Use art-pass for a visual-only overhaul.
---

# New Vertical Nova track

Follow the [game rules](../../../AGENTS.md) and current brief. Start at the first unfinished step. A pitch, concept study or layout review can be the entire assignment. Honor review points, checkout boundaries, verification limits and commit timing. If asked to track a full build, cover one playable course through art, audio and verification.

**Scope checks to the change.** During iteration and on follow-ups, test the affected behavior and views. Reuse passing results while their inputs are unchanged. For a pickup move, start with the collection test and nearby views. Save the full AI benchmark for the final layout. Cosmetic edits can reuse it.

## Pitch the drive

Draw inspiration from [Glasswake Comet](../../../src/levels/glasswake/track/route.js) for the variety of its high-octane anti-gravity racing. Give the course its own way of moving through three dimensions. Describe a stretch between landmarks where the horizon shifts as you steer and the line you take sets up your next move. On a circuit, give the pilot a reason to look forward to lap two. On a downhill, vary the sensation of falling and the way the pilot carries speed through the descent.

- Check existing biomes and mechanics in the [art bible](../../../docs/ART_BIBLE.md) and nearby level modules. For open brainstorming, offer three distinct text pitches unless the user specifies a count. Give each a setting, road character, palette, signature mechanic, driver decision and one vivid racing moment. Explain how the driver anticipates, avoids or exploits the mechanic. A landmark can sell the scale while a different feature changes the racing line.
- Default to the original pitch format. Open each with a numbered heading (`01 — Track Name`) and an italic `Setting · Conditions · Course type` line. Describe the world and road from racing height. Follow with **Unique feature — Name** and short gameplay bullets, **The signature moment** as a second-person scene, then **Visual palette**. Close the set with **How they'd fit together**, a side-by-side table comparing core mechanic, driving skill, atmosphere, time of day, suggested length, difficulty and spectacle. Pick a personal favorite and explain why.
- Follow the user's visual direction and the character of the setting. If concept art is requested, generate an original chase-height study of the defining moment. Show the next turn or landing, a readable craft for scale and believable construction. Inspect existing studies before generating more. Follow the [concept archive](../../../assets/levels/environment-driving-concepts/2026-12-15/) for exact prompts, images, hashes and provenance. Keep studies outside runtime assets and respect any request to hold them outside Git.
- For layout review, lead with format, racing length, elevation range, difficulty, cruise and boost speeds, and lap or sprint time. Estimate the longest straight in seconds and any longer stretch the pilot can drive with one steering input. Trace the sectors in order with approximate stations, turns, grades, banks, jump gaps, drops, airtime, sightlines and recovery room. Show the return to the grid or report post-finish runout separately. A plan view with elevation and roll helps explain stacked roads. Label estimates. If approval was requested, stop here until it arrives. When the user delegates the full build, carry the agreed direction through to completion.

## Prove the route before dressing it

**Make the course recognizable as an untextured greybox.** Give it a distinct corner rhythm, elevation profile and driving character. For a revamp, build around the original signature mechanic and preserve how it affects the ship. Check which assets and geometry Workshop, specialist modes and other courses share before replacing them. For a new course, invent a mechanic that belongs in its world.

Use the [level API](../../../docs/LEVEL_API.md) and [route conventions](../../../ARCHITECTURE.md#route-coordinates-and-handling). Choose a comparable course for its contracts.

1. Build the whole playable greybox under `src/levels/<slug>/`. Keep `metadata.js` asset-free and `index.js` lazy. The [menu catalog](../../../tools/menu-catalog.mjs) also calls a synchronous, renderer-free named `create…Track()` export from `track/model.js`. Share physical metre stations, road frames, edges, supported ranges, checkpoints, finish and jump gaps across rendering, collision, shape review, rivals and recovery. Check both shoulders, crossings, roll transitions and the lap seam.
2. Judge rhythm at cruise and boost throughout the greybox. Follow how height, direction and orientation change together while the pilot steers. A busy slalom can still feel flat. Try the least varied stretch in short chase and cockpit runs. If the driving feels repetitive, reshape it and recheck before dressing the course. On Easy courses, show exits early and leave room to settle between moves.
3. Tune `track.pace` locally and pass it through the runtime's `groundOptions`. Check measured speeds, sector times, steering effort and sightlines. Keep global handling, 0.3 steering assistance and absolute-speed effects intact. Measure airtime with the native solver at unboosted course cruise, from loss of support to first landing contact. After pace changes, recheck cruise, boost and slow or offset approaches. Show the landing early in both cameras and leave room to steer after touchdown.
4. Give the signature feature one authoritative definition. Drive placement, warning, physical response, VFX and sound from the same stations, poses or accepted events. Tornado uses signed wind forces and visible windsocks. Jackpot uses swept bumper contact, cooldown and reserve payout. Include geometry, pace, jumps and mechanic rules in replay identity. Preserve mechanic state across snapshots, retry and recovery. Provide short scenarios around key events and transfers.
5. **Pair road pickups.** Put one Aegis before each Arc, Repulsor or Ion on the same branch, usually in the opposite lane. Leave the centre clear, preserve Vector launch help and respect [jump and Ion spacing](../../../tools/pickup-layouts.test.mjs). Tune the gap to speed and curvature. Check both cameras for gates hidden by crests or rolls, then [verify a stock ship can collect both](../../../tools/vesper-forest-magnetic.test.mjs) at cruise and boost.
6. Wire shared racing, devices, player and rival motion, real collision and practice tools. Check deliberate interactions and misses against visible scenery. Only the right road surface grants magnetic grip. Use bounded CPU simulation to check the full field, checkpoint order, valid finishes, transfer outcomes, unintended recoveries and replay. Compare with [Jackpot's runtime tests](../../../src/levels/jackpot/runtime.test.js). Keep browser driving to short live approaches unless requested.

### Calibrate rivals

Start with [Asterion’s pace scaling and corner loads](../../../docs/LEVEL_API.md#rival-pace-and-cornering). Tune the course’s pace locally and adjust corner loads for Easy and Medium as needed. Keep shared driver profiles intact. Set each mandatory jump’s target speed and launch alignment for its own landing.

Use `npm run benchmark:ai -- <slug> --mode calibration` for pace tuning. Cover [both modes](../../../tools/README.md#ai-race-benchmark) on the final layout with `npm run benchmark:ai -- <slug>`. If calibration already passed on that layout, run only `--mode validation`. Compare Rook’s gap to the [calibration targets](../../../tools/ai-benchmark.mjs) on each difficulty. Report the clean Kestrel time, Rook’s time and gap, the fastest rival and any validation failures. Check affected campaign lessons separately.

## Build the world from the racing line

**Check [Worldkit](../../../../../worldkit/README.md) before authoring assets.** Look for terrain, vegetation, rock, water and other systems the setting needs. Reuse public modules that hold up at racing scale within the render budget. The level owns placement, lighting, timing, clearance and collision.

Build distinctive silhouettes, materials and motion in the level with Three.js and custom GLSL, as in [Jackpot’s wheel](../../../src/levels/jackpot/environment/games/wheel.js). Use editable Blender models for sculpted forms or mechanical detail.

Follow the [environment workflow](../../../docs/LEVEL_API.md#environment-assembly-workflow). Choose a representative ordinary stretch and the signature approach. Prove the road, shoulders, supports, terrain contact, sky, lighting, reflections, material scale and near/far silhouettes in both before extending the design around the lap. Inspect chase and cockpit at speed. Place the spectacle where the road actually points. Tornado's funnel became readable at the open second jump. Jackpot's ball meets the driver beside the bumper bank.

- Keep new work local until another course or the editor has a concrete use for the same piece. Repetition within one track is a good reason for a local helper or instancing. When sharing pays off, extract only the proven part, follow [Worldkit’s rules](../../../../../worldkit/AGENTS.md), retain one canonical source and test the package and affected consumers.
- Use the [ambient clock](../../../src/presentation/ambient-clock.js) for scenery that should move from load through countdown and green. Keep gameplay consequences deterministic. During flight, road distance can stay at the lip. Follow the actual ship pose for reveals and spatial sound. Check pause, reset, Reduced Motion, quality switching and disposal.

## Include sound in the first playable course

Plan cues with the mechanic. Prioritize warnings, contacts, rewards and landmark passes. Check the existing [circuit mixer](../../../src/audio/circuit.js) before adding speed, flight or landing layers. Follow the [sound design guide](../../../docs/audio/sfx.md#sound-design). Build coded effects independently for later spot checks. Ask before using a sound model and share the take for listening approval before integration. Keep one authored source per layer. Skip a missing recording without substituting another sound or replaying it late.

Use the live owners in the [Sounds catalog](../../../src/audio/circuit-sounds.js) for isolated layers and complete sequences. Check gameplay, picker playback, pause, mute and retry. Distinguish muted signal checks from listening approval. Leave optional ambience and [music](../../../docs/audio/README.md) to the agreed scope.

## Integrate, review and deliver

Use this checklist for a full build. On follow-ups, run only the steps affected by the change.

- Check menu order, `src/frontend/track-challenge.js`, `tools/desktop/policy.mjs` and the affected catalog, edition and frontend tests. Preserve existing [cup](../../../src/race/cup.js), [campaign](../../../docs/campaign.md#current-build) and [demo](../../../src/progression/edition.js) assignments unless the brief changes them.
- From the game directory on Node 22, run `npm run check:level -- <slug>` and focused tests. Follow the [level checks](../../../tools/level-checks/README.md) and bounded [launch gauntlet](../../../tools/level-checks/launch-gauntlet.md). Use `?artPass=1&level=<slug>` for production inspection. For the desktop selector check, set `VN_URL` to the worktree dev server and use `VN_CHECK='^course previews and collection fit desktop' npm run verify -- --desktop`. The unfiltered desktop suite includes a portrait resize. Follow the [game rules](../../../AGENTS.md) and brief for final viewport coverage. Keep Electron packaging outside a normal course pass.
- For a full build, follow the [art-pass skill](../art-pass/SKILL.md) and the brief's pass count. If another pass follows immediately, reuse the previous pass's final High/Low views and timings as its baseline when the scene and settings match.
- Close out once after the last visual change. [Refresh previews](../../../ARCHITECTURE.md#circuit-preview-refresh) with `npm run previews -- <slug>` on the dev server. Inspect the WebP and manifest, run `node tools/assets-verify.mjs` and `npm run build`, then point `VN_URL` at the built preview on its own port and run `npm run verify:level -- <slug>`. Update architecture, art direction and [asset provenance](../../../docs/ASSET_MANIFEST.json) as applicable. Clean up owned processes and temporary evidence.
- Hand off the playable `?level=<slug>` link, measured length and pace, signature feature, verification, remaining issues and commit status. Report the requested goal against the result. Commit only when requested, honoring a single commit after art review or separate milestones. Human driving and listening approval belong to the user.
