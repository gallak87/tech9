# VECTOR//NOVA

An anti-gravity racer built with Three.js and Vite, playable in the browser or as an offline Electron demo/full game.

## Current game

This review branch includes:

- Twenty racing courses, with seventeen available initially and three unlocked through career completion. Freestyle, Eliminator and Interceptor each add three mode courses. Four player ships and nine physical AI rivals remain.
- Quick Race, five initial championships and the unlockable Encore Cup, Time Trial and Practice. Time Trials use stock ships, manual boost and local standing/flying records with personal ghosts.
- One 37-unlock career collection: 28 existing reward items—permanent enhancements, ship unlocks, six equipped abilities and Quad Core—plus nine derived course unlocks. Road devices add automatic boost, shields and combat during races and practice.
- A manual Start screen, three named career slots, dedicated Race/Garage pages, save export/import, shared Settings and a persistent Tunes player.
- [Track Workshop](docs/TRACK_EDITOR.md): click and drag roads in 3D, generate Circuit or Downhill courses through 20 km with starter jumps, choose seeded Nightweir world presets, add connected rotation/straight sections, fill pickups and test drive. Track files save separately from careers. Planned biome/prop/hazard expansion is in the [editor roadmap](track-editor-roadmap.md).

Start, choose or create a career, then configure a session. Browsing courses and ships does not load a world. Escape pauses a race; returning to setup retains it until you resume or start another run. The full game starts with Shrike; the demo starts with Kestrel. Demo progress can be transferred manually through career save export/import.

Blue Hour is the startup track. Pausing music on the startup screens is remembered; starting a race respects that choice. Master, gameplay effects and Tunes have separate synchronized volume controls.

Winning Founders Cup, Frontier Cup or Horizon Cup adds Freestyle, Eliminator or Interceptor to the Race menu and opens its first course. A valid full Freestyle finish opens its next course; Eliminator and Interceptor require wins. Locked courses remain selectable previews with Start disabled. See [mode rules](ARCHITECTURE.md#session-devices-and-replay) and the [roadmap](ROADMAP.md) for remaining navigation, performance and release work.

Collecting all 37 unlocks opens the original Oriel, Ravel and Nomad Procession racing courses, their Encore Cup and a cinematic starring the last-used racer. Course unlocks are computed from cup wins and earlier course finishes; no extra equipment claims are stored. The mode variants have separate identities, so earning 37 does not require those bonus racing courses. Browser `?dev=1` or `?dev=2` also exposes them for development. Original 28-item requirements stay unchanged; Encore has its own trophy and is not required for completion.

The bonus set includes the playable [Ravel solar-sail circuit](docs/levels/ravel.md): a 13.5 km closed circuit with moving sail waves, three interwoven routes and a giant transfer. Development previews support direct section practice, free-camera inspection and art review.

Oriel adds a 9.34 km medium circuit inside an inhabited cylindrical world, with planted promenade/orchard chicanes, a spatial garden corkscrew, a complete wall climb and ceiling inversion, two composed waterfront quarters, connected civic promenades, Worldkit gardens and two physical transfers with guided launch approaches. Its local centrifugal flight field points outward from the habitat axis; it unlocks with Encore while the demo and original championship requirements retain their existing scope.

## Run and check

Use Node 22.13+ and npm from this directory. WebGL2 is required; gameplay uses local assets and needs no account or backend. Keep npm optional dependencies enabled for Vite's native package.

```sh
npm ci
npm run dev       # http://127.0.0.1:5179
npm run build
npm run preview   # http://127.0.0.1:5180
npm test
```

`VN_URL=<server-url> npm run verify` runs the maintained hidden-browser player-flow check. Use `-- --desktop` during iteration and `-- --responsive` for the final production UI pass. Browser selection, scoped career checks and level-specific coverage are documented in [tools/README.md](tools/README.md). Follow the task-specific viewport restrictions in [AGENTS.md](AGENTS.md).

The pre-commit hook runs ESLint/Prettier through lint-staged. Whole-project lint/format commands are available for explicit checks; routine edits use the hook.

## Controls

Ordinary racing controls:

| Input                                  | Action                                             |
| -------------------------------------- | -------------------------------------------------- |
| WASD / arrow keys                      | Accelerate, brake and steer                        |
| Shift / Space                          | Manual boost / airbrake                            |
| Q / E / 1 / 4 or J / K / L / `;`       | Equipped slots 1–4. Slots 3–4 require Quad Core    |
| C                                      | Cycle Chase → Cockpit → Vista                      |
| R                                      | Manual recovery; invalidates the current timed run |
| Escape                                 | Pause/back; resume through the pause menu          |
| Tab / Shift-Tab, arrows, Enter / Space | Menu navigation and activation                     |
| M, comma / period, slash               | Music play/pause, previous/next, expand/collapse   |

**Settings → Race Controls** edits both devices. Select a binding and press its replacement. If that input already has an action, choose Swap or Cancel. Garage assigns equipment to each ship’s slots. Select a slot, then an item to equip, swap or remove. Editing a slot’s shortcut changes it for every ship.

| Controller layout | Accelerate / brake | Boost | Airbrake / Special | Equipment 1–4 |
| ----------------- | ------------------ | ----- | ------------------ | ------------- |
| Race (default)    | RT / LT            | A     | LB                 | X, Y, B, RB   |
| Shoulders         | RT / LT            | RB    | LB                 | X, Y, B, A    |
| Arcade            | A / LT             | RT    | LB                 | X, Y, B, RB   |

By default, steer with the left stick, cycle cameras with D-pad up and hold D-pad down for 0.65 seconds to recover or retry. Menu pauses and View toggles music. In menus, navigate with the D-pad or left stick, confirm with A, return with B and rename a career with Y. Button icons follow the controller where detectable. Choose Xbox, PlayStation or Generic to override detection.

**Freestyle** has separate bindings. WASD drives, arrows pitch and roll, Q/E spin, Space damps rotation and Shift boosts. The right stick pitches and rolls, LB/RB spin and B damps rotation. Race and Shoulders use A for boost in Freestyle. Arcade uses RT. Equipment is disabled.

On touch screens, the left pad steers and pulling down airbrakes; the right control selects boost/throttle/neutral/brake. Equipment uses its HUD buttons. Release, pause and focus changes clear held input.

## Desktop builds and documentation

For [online development](docs/steam/desktop.md#online-racing), use `?online=Host&intro=0` and `?online=Guest&intro=0` in two tabs on the same Vite origin, or follow the [Steam 480 setup](docs/steam/desktop.md#two-machine-steam-test) on two PCs. Standard offline packages omit the native Steam module.

`npm run package:demo` and `npm run package:full` create separate offline applications. The demo opens on Jackpot Boulevard with Kestrel. The two-race Demo Cup starts at Nacre Tempest and finishes at Jackpot Boulevard. Release builds exclude developer tools. See [desktop build commands](docs/steam/desktop.md) and the [Steam release plan](docs/steam/release.md) for platform scope, packaging and launch decisions.

- [Roadmap](ROADMAP.md): open work, integration and deferred ideas.
- [Startup and careers](docs/intro-and-profiles.md): UI, names, isolated saves and global settings.
- [Architecture](ARCHITECTURE.md) and [level API](docs/LEVEL_API.md): current runtime contracts and ownership.
- [Art direction](docs/ART_BIBLE.md), [latest art scores](docs/ART_SCORES.json) and [road finish workflow](docs/expansion/roads/README.md): visual constraints, latest map scores and current material references.
- [Audio workflow](docs/audio/README.md): local generation, audition and provenance.
- [Verification tools](tools/README.md): supported checks and their limits.
- [Asset manifest](docs/ASSET_MANIFEST.json), [licences](docs/licenses/) and [ship source workflow](assets/ships/README.md): retained sources, rights and export instructions.

Physical-device/controller acceptance and representative performance measurements remain open release work. Historical implementation proposals and completed handoffs are available in Git.
