# Title and career slots

Normal startup shows the moving graphite/red backdrop, a fading, rotating Kestrel and a centered wordmark with a centered **Start** button. The title stays until Start is activated by click/tap, Enter/Space or controller A; it never advances automatically. On Start, the wordmark flies from the title into its header position during the existing 220ms career-page fade; navigation gains no extra wait. The five-second Kestrel reveal is visual timing, not a navigation timer. Reduced motion keeps the ship, background and wordmark still.

## Entry navigation

**Careers, Settings and Tunes** become available after Start, before choosing a career. No tabs are shown on the title itself. The three career buttons are compact vertical rows at every viewport size. Empty rows create a fresh career. Occupied rows show wins, cup progress, the saved cup round and a Continue action. Full-game rows also show the current chapter, pilot badge, class and [campaign progress](../src/frontend/entry-progress.js) across 18 required races. Only the two invitations with the most completed races count. After both contracts and an overall Apex win, the slot shows the champion badge, **World Champion** and **18/18**. The active career keeps a red left accent, with the same treatment on hover/focus. Page tabs retain their red bottom underline; Tunes expands the existing floating player over the current page, without changing the selected page. There is no Replay intro control.

Started careers have a pencil beside the name that opens a compact inline field with check/cancel buttons. Name inputs are 200px wide where space allows and shrink on narrow screens. Names use the existing registry rename API, normalize whitespace and accept 1–32 characters. Enter saves; Escape/controller B cancels and restores slot focus. Controller Y renames the focused started slot; pencils remain reachable with keyboard Tab while ordinary controller navigation skips them. Saved names appear in the picker and the selected Campaign page. The profile heading exposes the same inline rename control; saving updates the live page and registry together, and controller Y opens it there too.

The trash icon beside the pencil opens a confirmation with **Cancel** focused. Press Delete on a career or use D-pad Right, then A. Confirming removes that slot’s progress, selections, cup runs, backups, records and cached ghosts. The other slots and global settings stay intact.

The career picker starts loading the main menu after its first paint. If that import is still pending when the player chooses a career, a red indeterminate accent runs under the chosen button until the menu is ready. Campaign uses saved course images. The full list of route outlines loads in the background once Quick Race unlocks. Vite samples the routes in a worker on first request, while release builds include a precomputed catalog. Only owned ships warm up after the menu appears. The full game shows the collection bar only in **Campaign → Collection & saves**. It counts 28 rewards and nine specialist course clears. Reward rows are grouped into Fleet upgrades, Ships and Equipment, with the earning explanation under a native expandable control. Locked rewards show their requirements and progress. Select a locked reward to see the next playable step or a course to open its Quick Race setup. Return to Collection from setup to focus the same item. **Switch career** sits in the persistent top navigation after Tunes, with a return-arrow icon. **Collection & saves** also handles export, import and backup. Switching returns to the picker with current progress visible. Settings and soundtrack controls remain global.

The title and menu use the same backdrop canvas. One music player lives outside the replaceable page host and is visible from startup, so playback can be paused before Start and audio survives page and career changes. Tunes expands that player over the current screen; Escape/controller B collapses it and returns focus to its opener. Each application launch selects **Blue Hour**. The exact shared localStorage key `startUpMusicOn` defaults on; every explicit Pause/Play saves false/true, including during a race, and reload and race launch respect that choice. Automatic suspension and visibility pauses do not change the saved intent. If storage is unavailable, explicit playback choices still apply for the current session. Song choice is never persisted; any existing saved `song` property is removed. Master, Game effects and Tunes volumes remain shared; Settings and the player edit the same Tunes lane, and Master scales both lanes. Repeat, shuffle and collapsed preferences also remain shared. Browsers that block autoplay retry on the first interaction; explicit Pause is respected.

## Road to Apex

New careers in either edition first open the pilot picker. **Finish** commits the checked helmet and opens [Campaign](campaign.md) at the factory exhibition. Leaving before confirmation keeps the picker pending. In the full game, finishing in any position earns the Shrike, starts fleet warmup and opens Quick Race, Cups and Editor for this career.

[Road to Apex](campaign.md) starts with **Pilot Trials**. Finishing Cindercoil reveals **World Tour**, and signing both factory contracts reveals **Apex Cup**. Finish Apex and sign both contracts to reveal [Specials](campaign.md#specials). Select your badge in Campaign to see the full license and its letter grade. After promotion, **Trophy room → Replay ceremony** shows the [World Champion presentation](campaign.md#world-champion) with the original Apex winning ship.

Both developer modes skip first-time setup. The [demo campaign](campaign.md#demo-campaign) starts with Kestrel, Garage, Quick Race and Cups available. The exhibition is optional.

## Storage contract

[src/progression/careers.js](../src/progression/careers.js) uses independent three-slot registries for full (`vertical-nova.careers.v5`) and demo (`vertical-nova.demo.careers.v1`) with localStorage-compatible adapters. The full registry follows the profile version so incompatible careers, trophies and cup runs stay together in their original storage. Each slot has its own prefix. Adapter `key()` and `length` expose only that slot's logical keys. Every adapter has `isolated: true` to keep Time Trial fallback memory separate.

Each career owns:

- Profile progress (including ordered `saga` event IDs, `eventBests` finishing positions and `heatPoints` for separating free-play milestones), reward claims, finished course IDs, ship enhancements and equipment/loadouts. Full careers also store `apexFinished`, campaign clears in `specials` and per-course records in `specialBests`. Older v5 saves retain previously earned access as `legacyCourseCredits` until each credited course is cleared. These credits preserve Encore eligibility. Badges and the Triple Crown helmet depend only on campaign clears.
- Each hull’s active paint, three optional appearance snapshots and driving history live in `appearances`, `savedLooks` and `shipStats`. Reset defaults restores factory paint, wake and pilot trim for the selected hull. It preserves snapshots, equipment and helmet choice. Existing saves start with factory paint and blank histories. Earlier wins and times remain in their original records. Earned liveries reflect the career’s existing milestones immediately.
- Active cup and earned trophies.
- Time Trial records and ghosts.
- Save-import backup in the full game.
- Chosen ship and circuit.

Graphics, controller preferences and music preferences are shared. Creating a career writes its fresh profile and registry atomically; failed writes roll back without activating a partial career. Unreadable storage is reported as unavailable rather than shown as an empty career.

Profile validation requires the current career version (full v5, demo v1) and an explicit `pilotStyle`. It is `null` during initial setup and a [helmet ID](../src/ships/pilot-finishes.js) after confirmation. There is no migration from earlier profile versions or unscoped prototype saves. Ship claims must match completed campaign events.

Full profiles store the first Apex winning ship in `championship` and the ship that completed the collection in `completion`. Each record starts as `null` and has its own `acknowledged` flag once earned. The title requires both contracts even if you won Apex earlier. If both scenes are pending, the championship plays first.

Only full-game careers support transfer. Imports require a complete profile, active cup or `null`, trophy collection and Time Trial records. Cup wins must match the trophy IDs. An active cup must have a valid run ID and an owned ship. Other slots keep their ghosts and backups.

## Ownership and switching

[entry.js](../src/frontend/entry.js) chooses the slot before creating the frontend. [createFrontend](../src/frontend/index.js) receives that exact storage adapter for all stores, record readers, runtime trial persistence and ship/circuit selection.

Switching awaits frontend disposal: pending loads and inspectors are aborted, generation tokens invalidate old callbacks, retained worlds stop, and instance/renderer cleanup completes before another frontend starts. Parsed fleet models, decoded textures and the decoder stay cached for the page session and release on page exit. Launch-specific URL parameters are cleared so the previous career's route or developer setup cannot override the next career. The shared music player and backdrop survive this handoff.

`?intro=0` explicitly opens the active career directly when one exists, or the picker otherwise. Ordinary level links still show the manual Start screen before career selection. `?intro=1` shows the title. Developer, inspection, art, test and capture entries stay immediate; without an active career they use isolated transient storage. `dev=1` copies its supplied career into memory, while `dev=2` remains synthetic. Full-game [browser playtests](campaign.md#browser-playtests) use isolated careers for `?campaign=1` through `?campaign=11`. Desktop editions use normal startup and ignore browser query overrides.

## Verification and trailer

Use the [entry verifier](../tools/entry-verify.mjs) for real creation/switching/import/reload, isolated progress/records/loadouts, global entry controls, controller safety and responsive touch layouts. [careers.test.js](../src/progression/careers.test.js) covers storage and ghost-cache isolation, filtered enumeration, atomic creation and failure handling. [music-startup-verify.mjs](../tools/music-startup-verify.mjs) covers Blue Hour startup, preference cleanup, actual playback and autoplay rejection/retry.

The [High Stakes trailer](../marketing/rc7/README.md) opens in the race. The closing wordmark uses title-screen typography. See the [working script](../marketing/script.md) for the cut and the [capture workflow](../tools/README.md#marketing-trailer) for isolated careers.
