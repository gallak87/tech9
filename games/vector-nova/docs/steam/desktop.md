# Desktop builds and Steam handoff

Run from `games/vector-nova` with Node 22.13+ and npm. Browser/Vite commands are unchanged; ignored `.desktop/` and `release/` outputs are separate from Pages hosting.

## Editions

|             | Demo                                                         | Full game                                                                           |
| ----------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| Content     | Kestrel, Jackpot Boulevard and Nacre Tempest, unlimited play | Four ships, 20 racing courses + 9 mode courses                                      |
| Modes       | Quick Race, Practice, Time Trial/ghosts, two-race Demo Cup   | Core modes; Freestyle, Eliminator, Interceptor; five initial + Encore championships |
| Racing      | Nine AI rivals; solo Practice/Time Trial                     | Same                                                                                |
| Save folder | `vector-nova-demo`                                           | `vector-nova-full`                                                                  |

The full career collection has 37 unlocks: 28 reward items and nine mode-course unlocks. Founders, Frontier and Horizon open Freestyle, Eliminator and Interceptor respectively; completing or winning each starter opens its successor. High Stakes Cup runs Costa Aurea, Jackpot Boulevard and Tornado Alley. It awards a trophy and is available from the start. Quad Core still requires Founders, Frontier, Horizon and Apex. Completing the collection opens the original Ravel, Nomad and Oriel racing courses and their Encore Cup. Locked mode courses remain selectable as previews. All full-game courses ship in the full package; development query parameters do not bypass desktop launch gates.

New demo careers start with **Jackpot Boulevard** selected. The Demo Cup opens on **Nacre Tempest** and finishes at **Jackpot Boulevard**. Players who saved Nacre keep that selection. A retired Halcyon selection opens on Jackpot. The [edition policy](../../tools/desktop/policy.mjs) includes all eight songs and excludes other playable ships and worlds at build time.

## Build and test

```sh
npm ci
npm run test:desktop
npm run build:demo
npm run verify:desktop -- demo
npm run build:full
npm run verify:desktop -- full
npm run package:demo -- --platform darwin --arch arm64
npm run package:full -- --platform darwin --arch arm64
npm run package:demo -- --platform win32 --arch x64
npm run package:full -- --platform win32 --arch x64
npm run verify:desktop -- full --archive "release/full/Vector Nova-darwin-arm64/Vector Nova.app/Contents/Resources/app.asar"
```

Packaging rebuilds/audits and writes a complete directory plus ZIP under `release/<edition>/`. Extract before launch. Windows launch executables are `VectorNovaDemo.exe` / `VectorNova.exe`; upload the whole corresponding directory, including runtime and `resources/app.asar`. Playing needs no Node, server, account or Internet connection.

For an offline packaging run, append `--electron-zip-dir <directory>` with the cached official `electron-v<version>-<platform>-<arch>.zip` files. Packaging still runs the normal content, archive and fuse audits.

The unshipped native verifier loads staged code or `--archive` without enabling release DevTools/APIs, mutes host audio and checks real startup, careers, driving, saves and synthetic input. `VN_PROBE_LEVELS=halcyon,nacre` narrows iteration; `VN_PROBE_WINDOW_ONLY=1` isolates native window checks. Use the [browser checks](../../tools/README.md) for deeper accelerated race/replay coverage. CI remains paused in `.github/workflows/vector-nova-desktop.yml.disabled` until the private-repository move.

## Player controls and saves

Track Workshop is a full-edition feature. Custom tracks save as versioned JSON in the edition’s `userData/tracks` directory, independently of career selection. Save/Load and native Import/Export work offline; custom circuits currently run as practice and do not award career progress. See [Track Workshop](../TRACK_EDITOR.md).

Each edition has three isolated careers; progress, cups, ghosts and backups belong to the selected career, while Settings/music are shared within that edition. Manual career export/import supports demo-to-full transfer; automatic migration and Steam Cloud are absent. See [career ownership and startup](../intro-and-profiles.md).

Use [player controls](../../README.md#controls) and Settings for bindings/presets. F11 or Alt/Option+Enter toggles native fullscreen; menu/window controls and persisted window state are also supported. Physical hardware, Steam Input and OS window behavior require the release-gate playtest.

## Release boundary

Release builds omit developer launch routes, fly/review tools and `window.__VN*` APIs. The renderer uses sandbox/context isolation and a local-only protocol; navigation/downloads are denied. Fuses/archive integrity and build/package audits enforce the shipped-content boundary and generate notices plus a SHA-256 inventory. Canonical details: [architecture](../../ARCHITECTURE.md#desktop-release-editions), [native security](../../desktop/security.cjs) and [audits](../../tools/desktop/audit.mjs).

## SteamPipe

Replace placeholders with real associated full/demo App IDs and separate Windows depot IDs. The generator requires audited Windows content directories and writes `release/steam/<edition>/app_<id>.vdf`, depot configuration and launch instructions. See [Valve's demo](https://partner.steamgames.com/doc/store/application/demos) and [upload](https://partner.steamgames.com/doc/sdk/uploading) documentation for publisher steps.

```sh
npm run steam:prepare -- demo --app-id DEMO_APP_ID --depot-id DEMO_WINDOWS_DEPOT_ID --content "release/demo/Vector Nova Demo-win32-x64"
npm run steam:prepare -- full --app-id FULL_APP_ID --depot-id FULL_WINDOWS_DEPOT_ID --content "release/full/Vector Nova-win32-x64"
steamcmd +login YOUR_STEAM_BUILD_ACCOUNT +run_app_build ABSOLUTE_PATH_TO_APP_VDF +quit
```

Generated `Preview "1"` validates without uploading. Change it to `0` only for a deliberate upload, then select/test a private branch; no `SetLive` is generated. Authenticate interactively and keep credentials out of Git. No Steamworks runtime integration or `steam_appid.txt` is shipped.

## Public release

Mac packages are local ad-hoc-signed test builds, not Developer ID-signed/notarized; Windows packages are unsigned. Direct-download signing/distribution and advertised-platform validation remain publisher work. Linux and Steam Deck support are unclaimed. Follow the remaining [release gates](release.md#release-gates) before publishing.
