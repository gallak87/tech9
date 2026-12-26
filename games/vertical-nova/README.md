# VERTICAL//NOVA

An anti-gravity racer built with Three.js and Vite, playable in the browser or as an offline Electron demo/full game.

## Current game

Choose one of three career slots to open Campaign. Each full-game slot shows your chapter, pilot badge and campaign progress. New pilots borrow a Kestrel for the Asterion Orbital exhibition. Finishing in any position earns a Shrike and opens **Quick Race**, **Cups** and **Editor**.

In [Road to Apex](docs/campaign.md), finish the seven **Pilot Trials** to earn Bastion at Cindercoil and open **World Tour**. Complete any two [invitations](docs/campaign.md#world-tour) to reveal the Needle and Kestrel contracts. Each requires a top-five finish. All four ships are campaign rewards.

Sign both contracts and win Apex Cup in either order to become [World Champion](docs/campaign.md#world-champion). Enter Apex directly from Cups or from the [Apex Cup chapter](docs/campaign.md#apex-cup) after signing both contracts. Both routes share five races, saved standings and one trophy. View your license beside your name in Campaign or replay the ceremony in the Trophy room.

- 22 racing courses, including 19 available when Quick Race opens and three collection rewards. Freestyle, Eliminator and Interceptor each add three specialist courses. Choose from four ships as you earn them and race against nine AI rivals.
- Quick Race includes Time Trial and Practice. The **Cups** tab offers six regular [championships](docs/campaign.md#championships-and-rewards) and the unlockable Encore Cup. Time Trials use stock ships, manual boost and local standing/flying records with personal ghosts.
- **Campaign → Collection & saves** tracks 28 rewards and nine specialist course clears. Select a missing reward to open setup for the next requirement. Full-game careers support export, import and a local backup of the previous save.
- [Track Workshop](docs/TRACK_EDITOR.md): click and drag roads in 3D, generate Circuit or Downhill courses through 20 km with starter jumps, choose seeded Nightweir world presets, add connected rotation/straight sections, fill pickups and test drive. Track files save separately from careers. Planned biome/prop/hazard expansion is in the [editor roadmap](track-editor-roadmap.md).

Browsing courses and ships does not load a world. Escape pauses a race. Returning to setup retains it until you resume or start another run. Road devices add automatic boost, shields and combat during races and practice.

Blue Hour is the startup track. Pausing music on the startup screens is remembered; starting a race respects that choice. Master, gameplay effects and Tunes have separate synchronized volume controls.

All nine Freestyle, Eliminator and Interceptor courses are available in Quick Race after the exhibition. Finish Apex and sign both contracts to open [Specials](docs/campaign.md#specials). Each discipline has three sequential challenges and a pilot license badge. Earn all three badges for the optional Triple Crown helmet.

**Collection Complete** is a separate milestone. At 37/37 you unlock Oriel, Ravel and Nomad Procession, their Encore Cup and a cinematic starring the ship that earned the last unlock. If you also earn the world title, the championship ceremony plays first. Encore has its own trophy.

The bonus set includes the playable [Ravel solar-sail circuit](docs/levels/ravel.md): a 13.5 km closed circuit with moving sail waves, three interwoven routes and a giant transfer. Development previews support direct section practice, free-camera inspection and art review.

Oriel adds a 9.34 km medium circuit inside an inhabited cylindrical world, with planted promenade/orchard chicanes, a spatial garden corkscrew, a complete wall climb and ceiling inversion, two composed waterfront quarters, connected civic promenades, Worldkit gardens and two physical transfers with guided launch approaches. Its local centrifugal flight field points outward from the habitat axis.

## Run and check

Use Node 22.13+ and npm from this directory. WebGL2 is required; gameplay uses local assets and needs no account or backend. Keep npm optional dependencies enabled for Vite's native package.

```sh
npm ci
npm run dev       # http://127.0.0.1:5179
npm run build
npm run preview   # http://127.0.0.1:5180
npm test
```

For [browser playtests](docs/campaign.md#browser-playtests), use `?campaign=1` through `?campaign=11` without changing a saved career. Stage 7 starts with a tie before the Apex finale at Glasswake Comet. Stage 8 opens the ceremony and stage 9 starts after it. Stages 10 and 11 let you try Specials before and after earning all three badges.

`VN_URL=<server-url> npm run verify` runs the maintained hidden-browser player-flow check. Use `-- --desktop` during iteration and `-- --responsive` for the final production UI pass. Browser selection, scoped career checks and level-specific coverage are documented in [tools/README.md](tools/README.md). Follow the task-specific viewport restrictions in [AGENTS.md](AGENTS.md).

The pre-commit hook runs ESLint/Prettier through lint-staged. Whole-project lint/format commands are available for explicit checks; routine edits use the hook.

## Controls

Ordinary racing controls:

| Input                                  | Action                                            |
| -------------------------------------- | ------------------------------------------------- |
| WASD / arrow keys                      | Accelerate, brake and steer                       |
| Shift / Space                          | Manual boost / airbrake                           |
| Q / E / 1 / 4 or J / K / L / `;`       | Equipped slots 1–4. Slots 3–4 require Quad Core   |
| C                                      | Cycle Chase → Cockpit → Vista                     |
| R                                      | Recover at a checkpoint. The clock keeps running. |
| Escape                                 | Pause/back; resume through the pause menu         |
| Tab / Shift-Tab, arrows, Enter / Space | Menu navigation and activation                    |
| M, comma / period, slash               | Music play/pause, previous/next, expand/collapse  |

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

`npm run package:demo` and `npm run package:full` create separate offline applications. Pick a helmet in the [demo campaign](docs/campaign.md#demo-campaign), try the optional Asterion exhibition or take your sponsored Kestrel straight into the Demo Cup. Quick Race opens on Jackpot Boulevard. Demo careers are local and separate from full-game saves. Release builds exclude developer tools. See [desktop build commands](docs/steam/desktop.md) and the [Steam release plan](docs/steam/release.md) for platform scope, packaging and launch decisions.

- [Roadmap](ROADMAP.md): open work, integration and deferred ideas.
- [Course design](.agents/skills/new-track/SKILL.md) covers route planning, rival tuning, art, sound and verification.
- [Startup and careers](docs/intro-and-profiles.md): UI, names, isolated saves and global settings.
- [Architecture](ARCHITECTURE.md) and [level API](docs/LEVEL_API.md): current runtime contracts and ownership.
- [Art direction](docs/ART_BIBLE.md), [latest art scores](docs/ART_SCORES.json) and [road finish workflow](docs/levels/road-materials.md): visual constraints, latest map scores and current material references.
- [Audio workflow](docs/audio/README.md): local generation, audition and provenance.
- [Verification tools](tools/README.md): supported checks and their limits.
- [Asset manifest](docs/ASSET_MANIFEST.json), [licences](docs/licenses/) and [ship source workflow](assets/ships/README.md): retained sources, rights and export instructions.

Physical-device/controller acceptance and representative performance measurements remain open release work. Historical implementation proposals and completed handoffs are available in Git.
