---
name: art-pass
description: Run a hands-on VERTICAL//NOVA circuit art overhaul or another pass on an approved map. Use production racing views, independent AAA criticism, and measured High and Low performance. An audit or a single visual bug fix can stay focused on the requested diagnosis.
---

# Circuit art pass

Use the [game rules](../../../AGENTS.md), [art bible](../../../docs/ART_BIBLE.md) and current user brief. Work autonomously on the assigned circuit. Finish one map before starting another. A new request for another pass opens a fresh review of the current build. Keep any earlier round counts in [completed assignments](../../../docs/levels/art-passes.md) local to those assignments.

## Start from the racing line

1. State what the driver should see and what must survive the change. Preserve approved landmarks, route, handling, hazard boundaries, encounter timing and jump cues unless the brief asks to change them. Check the branch, existing edits, asset ownership and affected consumers. Keep a recoverable best version without shipping alternate assets or compatibility switches.
2. Inspect the actual source studies and prompts relevant to the weak areas. Later user approvals take precedence. When a new direction needs a visual target, make one original study, keep its exact prompt and provenance, and translate the idea into buildable shapes, light and materials. Reuse a strong study on follow-ups.
3. Survey the whole lap on desktop. Include the grid, ordinary stretches, the worst transitions, both sides of jumps or hazards, and a sequence before, during and after each signature event. Inspect chase and cockpit at racing scale. Use wide or close free-camera views to diagnose roots, overlaps, scale, seams and contact.
4. Establish warm High and Low measurements alongside the baseline. Keep the same stations, camera rig, banking, event phase, viewport and quality for comparisons. Save temporary captures under the app's ignored `.experiments/` folder.

Use the [capture tools](../../../tools/README.md#art-route-and-jump-experiments) for surveys and copied poses. For exact race stations, use [race-views.mjs](scripts/race-views.mjs) from the app directory with Node 22 and `VN_URL` set to the coordinated dev server. For example, the following samples the breach, a cockpit crossing, a bank and a landing on Nacre.

```sh
node .agents/skills/art-pass/scripts/race-views.mjs nacre high review/base 748 2130c 2750 3450 --frames=42
```

Use `low` for the other preset. Omit the timing flag for quick iterations. The helper holds the production rig at zero speed in an isolated Playwright page. It reconstructs Nacre’s two creature triggers at reference speed. Other timed events may need authored scenarios such as Saffron’s `burrower-breach`. Verify motion, speed-dependent effects and contacts with short live approaches.

## Direct the work from visible evidence

Use a separate, read-only AAA art critic. Give it the brief, references and matched gameplay frames. Ask it to identify what holds up, the one or two largest weaknesses, where they are visible and how they affect racing. Keep the critic independent of the implementation and let the artist choose the solution.

- At baseline and closeout, judge the full course. Weight racing composition and readability **40%**, physical forms and scale **30%**, and materials, light and contact **30%**. Judge against the approved direction and an ambitious production target. A 5 is coherent with major gaps, a 7 is strong but plainly uneven, and a 9 holds up across ordinary sections as well as hero shots. Score only what is visible. State what still breaks the illusion. Report High and Low separately when they differ.
- Run **up to eight improvement and review rounds** by default. Baseline and final verification sit outside the count. Honor user overrides. Each round needs a visible candidate, its affected views and an independent **keep, revise or reject** decision. Group changes that the driver experiences together. A rejected candidate counts. Keep the strongest result in each area. End early when the brief is met or the remaining work needs a different approach. Explain that tradeoff.
- Begin with the most consequential weakness. Give independent areas to parallel artists when useful, define file boundaries and integrate their work before judging the combined scene. Keep a single owner for the final composition. Give artists the critic's specific observations and representative frames.
- **Default to bespoke Three.js in the level for new or replacement art.** Keep what works in the matched driving views. For a weak silhouette or repeated façade, change the massing, recesses, joints and bases. Use editable Blender models where they improve the form. Use custom materials and GLSL for wetness, depth, reflected light, wear and movement. Let ordinary sections share the visual language of landmarks while keeping some stretches quiet.
- Use [Worldkit](../../../../../worldkit/README.md) through public entries where an existing asset or system fits the art direction and measured budget. If a shared asset only looks wrong on this course, fix the local placement, treatment or geometry. Change the shared source for a shared problem and verify affected consumers. Extract new work only when another consumer has a concrete need. Keep composition, event timing and clearance in the level.
- Inspect the road at 100% zoom from a low angle on a banked turn. If reflections look blocky or seams break into dots, check reflection distortion and seam filtering before increasing texture resolution.
- Pan slowly at 100% zoom on High and Low. If foliage sparkles, check that alpha-to-coverage is enabled only on multisampled render targets. If distant roofs or paths flicker, check surface separation and depth precision at that distance.
- Prototype at the worst station. Check the neighboring views and an ordinary connector before spreading it. If two iterations merely shift the problem, isolate the cause with a temporary material substitution, visibility change or lighting comparison. Revisit the approach. Remove diagnostics. Spend the next round on the biggest remaining gain.
- Broaden review after major changes. Recheck the other preset for differences in depth, transparency, fog, output colour, readability and geometry. Fix regressions and verify them in the affected views even after the last art round.

## Finish the circuit

During a [new-track build](../new-track/SKILL.md#integrate-review-and-deliver), share one final verification with the build. Keep each pass's whole-course review, but defer preview refresh, build and smoke testing until the last pass.

Where jumps expose scenery, [test deliberate misses](../../../tools/level-checks/launch-gauntlet.md) on both sides and beyond the landing at boost speed. Reuse prior checks if the approach, flight, visible geometry and collision are unchanged. Ground and structures should stop or deflect the hull without granting road grip. Check a clean landing and normal race recovery.

Check actual transformed geometry, attachments, jump and vehicle clearance, moving encounters, hazard feedback where affected, reduced motion, quality switching and disposal. Run focused tests within the viewport scope of the [game rules](../../../AGENTS.md) and assigned brief. Check the map’s provenance for derived collision, metadata or other assets that need rebuilding. Compare matched warm frame and GPU times, calls, triangles and estimated memory on both presets. Identify hardware and viewport. Distinguish headless samples from a foreground playtest. Spend the existing render budget before proposing another graphics tier.

Refresh the [saved preview](../../../ARCHITECTURE.md#circuit-preview-refresh) and affected editor or borrowed-asset previews. Prefer a readable landmark pose. Inspect the saved images, run a production build and [smoke-test the built preview](../../../tools/level-checks/README.md#hidden-runtime-smoke-check) on its own port. Preserve editable sources, reproducible exports, licences and [asset provenance](../../../docs/ASSET_MANIFEST.json). Record enduring decisions in the relevant docs. Replace the [current score](../../../docs/ART_SCORES.json) with the latest whole-course High score. Keep detailed criticism in chat.

Clean up owned test processes and temporary files. Share the in-game result, meaningful limitations, verification and commit status. Supply comparisons only when requested. Follow the user's commit instructions and leave the next map alone.
