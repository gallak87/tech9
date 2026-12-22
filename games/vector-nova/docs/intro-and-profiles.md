# Title and career slots

Normal startup shows the moving graphite/red backdrop, a fading, rotating Kestrel and a centered wordmark with a centered **Start** button. The title stays until Start is activated by click/tap, Enter/Space or controller A; it never advances automatically. On Start, the wordmark flies from the title into its header position during the existing 220ms career-page fade; navigation gains no extra wait. The five-second Kestrel reveal is visual timing, not a navigation timer. Reduced motion keeps the ship, background and wordmark still.

## Entry navigation

**Careers, Settings and Tunes** become available after Start, before choosing a career. No tabs are shown on the title itself. The three career buttons are compact vertical rows at every viewport size. Empty rows create a fresh career. Occupied rows show wins, cup progress, the saved cup round and a Continue action. Full-game rows also show chapter, license and [campaign progress](../src/frontend/entry-progress.js) across 18 required races. Only the two invitations with the most completed races count. The last step requires both contracts and an overall Apex win. The active career keeps a red left accent, with the same treatment on hover/focus. Page tabs retain their red bottom underline; Tunes expands the existing floating player over the current page, without changing the selected page. There is no Replay intro control.

Started careers have a pencil beside the name that opens a compact inline field with check/cancel buttons. Name inputs are 200px wide where space allows and shrink on narrow screens. Names use the existing registry rename API, normalize whitespace and accept 1–32 characters. Enter saves; Escape/controller B cancels and restores slot focus. Controller Y renames the focused started slot; pencils remain reachable with keyboard Tab while ordinary controller navigation skips them. Saved names appear in the picker and the selected Campaign page. The profile heading exposes the same inline rename control; saving updates the live page and registry together, and controller Y opens it there too.

The trash icon beside the pencil opens a confirmation with **Cancel** focused. Press Delete on a career or use D-pad Right, then A. Confirming removes that slot’s progress, selections, cup runs, backups, records and cached ghosts. The other slots and global settings stay intact.

The career picker starts loading the main menu after its first paint. If that import is still pending when the player chooses a career, a red indeterminate accent runs under the chosen button until the menu is ready. Campaign uses saved course images. The full list of route outlines loads in the background once Quick Race unlocks. Vite samples the routes in a worker on first request, while release builds include a precomputed catalog. Only owned ships warm up after the menu appears. The full game shows the collection bar only in **Campaign → Collection & saves**. It counts 28 rewards and nine specialist course unlocks. Reward rows are grouped into Fleet upgrades, Ships and Equipment, with the earning explanation under a native expandable control. Course cards show their cup/predecessor requirement and locked, available or completed state. Earned rewards retain their full icon color and text; locked rewards use 50% grayscale icons and dimmed text, with requirements and progress shown below. **Switch career** sits in the persistent top navigation after Tunes, with a return-arrow icon. **Collection & saves** also handles export, import and backup. Switching returns to the picker with current progress visible. Settings and soundtrack controls remain global.

The title and menu use the same backdrop canvas. One music player lives outside the replaceable page host and is visible from startup, so playback can be paused before Start and audio survives page and career changes. Tunes expands that player over the current screen; Escape/controller B collapses it and returns focus to its opener. Each application launch selects **Blue Hour**. The exact shared localStorage key `startUpMusicOn` defaults on; every explicit Pause/Play saves false/true, including during a race, and reload and race launch respect that choice. Automatic suspension and visibility pauses do not change the saved intent. If storage is unavailable, explicit playback choices still apply for the current session. Song choice is never persisted; any existing saved `song` property is removed. Master, Game effects and Tunes volumes remain shared; Settings and the player edit the same Tunes lane, and Master scales both lanes. Repeat, shuffle and collapsed preferences also remain shared. Browsers that block autoplay retry on the first interaction; explicit Pause is respected.

## The Tenth Seat

New careers in either edition first open the pilot picker. **Finish** commits the checked helmet and opens [Campaign](campaign.md) at the factory exhibition. Leaving before confirmation keeps the picker pending. In the full game, finishing in any position earns the Shrike, starts fleet warmup and opens Quick Race, Editor and their direct links for this career. Both developer modes skip these requirements. The [demo campaign](campaign.md#demo-campaign) starts with Kestrel, Garage and Quick Race available. The exhibition is optional.

## Storage contract

[src/progression/careers.js](../src/progression/careers.js) uses independent three-slot registries for full (`vector-nova.careers.v1`) and demo (`vector-nova.demo.careers.v1`) with localStorage-compatible adapters. Each slot's data is prefixed under that registry's namespace; adapter `key()` and `length` expose only that slot's logical keys. Every adapter has `isolated: true` to keep Time Trial fallback memory separate.

Each career owns:

- Profile progress (including ordered `saga` event IDs, `eventBests` finishing positions and `heatPoints` for separating free-play milestones), reward claims, finished course IDs, ship enhancements and equipment/loadouts. Course availability is derived from cup wins and earlier finishes; no separate unlock flags are stored.
- Active cup and earned trophies.
- Time Trial records and ghosts.
- Save-import backup in the full game.
- Chosen ship and circuit.

Graphics, controller preferences and music preferences are shared. Creating a career writes its fresh profile and registry atomically; failed writes roll back without activating a partial career. Unreadable storage is reported as unavailable rather than shown as an empty career.

Profile validation requires the current career version (full v4, demo v1) and an explicit `pilotStyle`. It is `null` during initial setup and a [helmet ID](../src/ships/pilot-finishes.js) after confirmation. There is no migration from earlier profile versions or unscoped prototype saves. Only full-game careers support transfer. Imports require the complete current profile/cup/trophy/record payload, and cup saves require their actual run identity. Import/export affects only the selected career. Other slots keep their ghosts and backups.

## Ownership and switching

[entry.js](../src/frontend/entry.js) chooses the slot before creating the frontend. [createFrontend](../src/frontend/index.js) receives that exact storage adapter for all stores, record readers, runtime trial persistence and ship/circuit selection.

Switching awaits frontend disposal: pending loads and inspectors are aborted, generation tokens invalidate old callbacks, retained worlds stop, and instance/renderer cleanup completes before another frontend starts. Parsed fleet models, decoded textures and the decoder stay cached for the page session and release on page exit. Launch-specific URL parameters are cleared so the previous career's route or developer setup cannot override the next career. The shared music player and backdrop survive this handoff.

`?intro=0` explicitly opens the active career directly when one exists, or the picker otherwise. Ordinary level links still show the manual Start screen before career selection. `?intro=1` shows the title. Developer, inspection, art, test and capture entries stay immediate; without an active career they use isolated transient storage. `dev=1` copies its supplied career into memory, while `dev=2` remains synthetic. Full-game [browser playtests](campaign.md#browser-playtests) use isolated careers for `?campaign=1` through `?campaign=8`. Desktop editions use normal startup and ignore browser query overrides.

## Verification and trailer

Use the [entry verifier](../tools/entry-verify.mjs) for real creation/switching/import/reload, isolated progress/records/loadouts, global entry controls, controller safety and responsive touch layouts. [careers.test.js](../src/progression/careers.test.js) covers storage and ghost-cache isolation, filtered enumeration, atomic creation and failure handling. [music-startup-verify.mjs](../tools/music-startup-verify.mjs) covers Blue Hour startup, preference cleanup, actual playback and autoplay rejection/retry.

The [High Stakes trailer](../marketing/rc7/README.md) opens in the race. The closing wordmark uses title-screen typography. See the [working script](../marketing/script.md) for the cut and the [capture workflow](../tools/README.md#marketing-trailer) for isolated careers.
