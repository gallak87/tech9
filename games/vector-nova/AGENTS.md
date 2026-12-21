# VECTOR//NOVA

Standalone Three.js/Vite game. Work inside this app; do not import repository frameworks or modify reference games.

## Read only what the task needs

Start with this file and the assigned task's brief.

- For an original built-in circuit or sprint, use the game-local [new-track skill](.agents/skills/new-track/SKILL.md).
- Runtime/geometry changes: relevant sections of [ARCHITECTURE.md](ARCHITECTURE.md) and the [level API](docs/LEVEL_API.md).
- Visual work: [art direction](docs/ART_BIBLE.md). For assigned level art passes, use the game-local [art-pass skill](.agents/skills/art-pass/SKILL.md).
- Ship model/material improvement: read the [ship visual improvement workflow](assets/ships/README.md#visual-improvement-workflow) before editing or starting a critique loop. Establish a visible improvement on one representative assembly before full baking or fleet rollout; reassess a plateau instead of repeating small tweaks.
- For career progression, invitations, ship rewards and championships, read [The Tenth Seat](docs/campaign.md). It separates the agreed campaign route from the [current build](docs/campaign.md#current-build). Keep story progress separate from the 37-unlock collection and Encore.
- For other planning work, see the [roadmap](ROADMAP.md).

## Working rules

- Preserve approved levels, shared controls and 0.3 steering assistance unless the user requests a change.
- Work in the assigned checkout and preserve unrelated edits and servers. Reuse existing helpers; keep world-specific art and tuning local. Verify affected behavior when changing shared code.
- Multiplayer is not live. Do not test it.
- Follow the user's scope and assigned brief; finished critic loops stay closed.
- Rendering target: **60 FPS (~16.7 ms per frame)**. Identify the tested hardware, viewport and graphics preset. Compare rendering changes in matched warm views using frame times, draw calls, triangles and estimated GPU memory; include GPU timings when available. Recheck costly lighting, shadow and transparency changes before rollout. Capped FPS and headless checks do not establish spare GPU headroom or foreground performance.
- For browser rendering hitches, reuse `tools/browser-render-probe.mjs` through its CLI or the Playwright probe helpers. See [tool usage](tools/README.md).
- After changing a circuit's route, scenery, lighting, staging camera or rendered assets, refresh its saved menu still using [the preview workflow](ARCHITECTURE.md#circuit-preview-refresh). Refresh consumers of borrowed assets too; shared presentation changes need an all-circuit refresh. Commit the current WebPs and their capture manifest with the change. Menu hover must never construct a level.
- For work beyond a simple bug fix, defer all mobile/portrait verification until implementation and desktop iteration are complete and the final code is ready. Do not run mobile/portrait checks between implementation or critic rounds. Run relevant mobile/portrait checks once at the end; repeat only if subsequent changes affect those cases. A simple mobile/portrait bug fix may use targeted checks during the fix.
- User-requested exception: the [track revamp campaign](docs/dec19-old-track-revamp.md) is desktop-only. Do not run mobile, portrait, touch-emulation, or mobile-landscape checks, including embedded CPU camera cases or a final per-level pass. The user will handle that verification separately after all levels; inspect/filter combined suites accordingly.
- User-requested exception: developer-only `dev=1`/`dev=2` tools, including inspector VFX/Sounds auditions, are desktop-only and do not ship to production. Skip mobile, portrait, touch and responsive checks for those tools; this does not exempt production-facing UI/gameplay.
- Every player-facing flow must work with keyboard and standard controller for Steam readiness, including garage, rewards, settings and save dialogs; no pointer-only actions. Use native focusable controls and the shared action/navigation path; verify new controls are reachable, activatable, and return focus correctly by both inputs. Follow the [menu input contract](ARCHITECTURE.md#menu-input-contract), including custom widgets and new overlay roots.
- Run targeted tests and a production build when appropriate; check documentation links. Let the pre-commit hook run ESLint/Prettier through lint-staged. Do not repeat manual lint/format passes for routine edits. Ensure generated Husky hooks exist in a new worktree via the existing package prepare script.
- Run `nvm use 22` once at the start of each shell session, then use its Node/npm without hard-coded runtime paths.
- Default to hidden/headless browsers for autonomous verification. When the user asks to watch a test, replay, or browser interaction, use headed mode without requesting confirmation again. Avoid normal-speed automated full laps unless requested by the user results.
- Keep checks silent at the host level: launch Chrome with `--mute-audio` and mute Electron `webContents` before loading the app. Playback controls can still be exercised; enable audible output only when the user explicitly asks to hear it.
- For visual inspection use `?artPass=1&level=<id>`: direct production level, no Tunes, free camera and Dev tools open. Copy view link or `__VN.getArtPassURL()` preserves a camera pose for the next pass; URL/API details and comparison limits are in [architecture](ARCHITECTURE.md#lifecycle-and-verification).
- Use a free port for your server, close owned verification processes afterward. Concurrent Vite servers in this checkout must use separate optimizer caches: set `VN_VITE_CACHE_DIR=node_modules/.vite-<port>` for a secondary server so it cannot invalidate the user-facing server’s dependencies.
- No unsolicited videos. The maintained `npm run verify` frontend check writes no artifacts; generic `verify:level` reports go to stdout unless `VN_EVIDENCE` is explicitly supplied. Use the maintained entry/frontend/runtime checks within their documented scopes; see tools/README.md.
- Commit and merge when requested. Human approval cannot be supplied by an agent.

## Keep documentation small

Keep progress and detailed review findings in the chat. After a completed level art critic pass, update [ART_SCORES.json](docs/ART_SCORES.json) as a plain mapping of level ID to its latest numeric score out of 10. Replace the previous value; store no history or metadata. Keep score references out of the art bible. Scores do not establish human acceptance or authorize another pass. Document enduring technical decisions and actual APIs in architecture/source/tool docs, visual direction in the art bible and future features in the roadmap. Keep asset provenance and licences registered in `docs/ASSET_MANIFEST.json`. Track current asset iterations and their required build inputs; remove superseded exports, unused sources and stale history links. Temporary captures, reports and one-off verification scripts belong in ignored `.experiments/`; remove your own when the pass is complete. Keep reusable build/asset tools and regression tests, not evidence bundles or duplicate implementation/performance/integration reports.
