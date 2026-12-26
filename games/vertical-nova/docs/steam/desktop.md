# Desktop builds and Steam testing

Run from `games/vertical-nova` with Node 22.13+ and `npm ci`. Build outputs live in ignored `.desktop/` and `release/` directories. See [release gates](release.md#release-gates) for production work.

| Edition | Windows executable     | Save folder          | Content                                                                      |
| ------- | ---------------------- | -------------------- | ---------------------------------------------------------------------------- |
| Demo    | `VerticalNovaDemo.exe` | `vertical-nova-demo` | Kestrel, Asterion exhibition, Nacre Tempest, Jackpot Boulevard, Demo Cup     |
| Full    | `VerticalNova.exe`     | `vertical-nova-full` | Four ships, 22 racing courses, nine mode courses, seven cups, Track Workshop |

The [demo campaign](../campaign.md#demo-campaign) starts at helmet selection and offers a replayable exhibition and the Nacre → Jackpot cup. The [demo policy](../../tools/desktop/policy.mjs) includes all eight songs, unlimited Quick Race, Practice and Time Trial with ghosts. Each edition has [three independent local careers](../intro-and-profiles.md#storage-contract). Only full builds support career import, native save and backup export, and [Workshop files](../TRACK_EDITOR.md).

## Build and test

```sh
npm run test:desktop
npm run build:demo
npm run verify:desktop -- demo
npm run build:full
npm run verify:desktop -- full
npm run package:demo -- --platform win32 --arch x64
npm run package:full -- --platform win32 --arch x64
```

Packaging rebuilds and [audits](../../tools/desktop/audit.mjs) each offline app, producing a directory and ZIP under `release/<edition>/`. Ship the entire directory. For cached Electron archives append `--electron-zip-dir <directory>`. The muted verifier checks startup, careers, driving, saves and synthetic input. For a quick full-game check use `VN_PROBE_LEVELS=orbital,nacre`. Leave that variable unset for the demo. Its Quick Race tracks are Jackpot Boulevard and Nacre Tempest, with Asterion Orbital reserved for the exhibition. Use `VN_PROBE_WINDOW_ONLY=1` for window checks.

For the Steam-enabled full game, [packaging](../../tools/desktop/package.mjs) accepts `--steam` only on the target OS and architecture. On Windows x64 with the SDK and build tools installed, use `npm run package:full -- --platform win32 --arch x64 --steam`. Before shipping, complete the [single-player release checks](release.md#phase-7--production-steam-integration). Local Track Workshop files already work offline. [Steam Workshop subscriptions](release.md#steam-workshop) are planned separately.

For local Mac testing use `--platform darwin --arch arm64`. To verify a packaged archive run

```sh
npm run verify:desktop -- full --archive "release/full/Vertical Nova-darwin-arm64/Vertical Nova.app/Contents/Resources/app.asar"
```

## Online racing

Development only. Live racing and the two-machine test below are [parked for launch](release.md#multiplayer-validation).

**Race → Online** appears in the connected full game. Choose Combat or Pure Racing, a stock ship and a built-in course. Combat enables pickups and contact. Circuits run two laps, sprints one descent.

- **Find race** shows the feed for 15 seconds. At zero, join the fullest open public room matching mode and map. Random map accepts any compatible course. If no match is available, host the previewed course. A row joins immediately. **Create now** hosts immediately. **Stop** keeps the feed open. **Maps** cancels search.
- **Two to ten pilots** can start. Public rooms count down ten seconds once everyone is ready. Hosts can start early. Private rooms wait for the host. AI fills empty seats at launch by default. Turn it off for a smaller field.
- The host locks the grid, simulates each ship and decides combat and results. A guest leaving or timing out hands that ship to AI, even with initial fill off. Results identify takeovers. Host loss ends the race. Choose **Return to lobby** for a rematch.
- Steam discovery lists joinable rooms. The feed can also refresh up to twelve recently seen rooms to show running races. **Friends** uses Steam friend lobby data. Race results stay separate from Time Trial rankings.

## Two-machine Steam test

Use the same commit, two Steam accounts and two machines. Start Steam and VN on both before inviting. Use different networks for the internet test.

1. Install Python and C++ build tools on Windows x64 or Xcode command line tools on macOS. Keep the Steamworks SDK beside the repository at `../steam/sdk` or set `STEAMWORKS_SDK` to the folder containing `public/steam` and `redistributable_bin`.
2. Run `npm run steam:build` to compile and load the native module, or `npm run steam:dev` to build and launch. The launcher uses Spacewar 480 in `.desktop/steam/steam_appid.txt`, filters lobbies by `vertical-nova/3` and disables Steam boards and achievement writes.
3. Check both Steam names. If Online is missing, check the terminal for an initialization error. Try **Private → Create lobby → Invite friends**, then public discovery and a timed match.
4. Check countdown, steering, hits, classification and rematch. Try Pure Racing with fill off. Leave as guest and verify AI control. Leave as host and verify the remaining players return to the menu. Swap hosts.

## Local checks

Run `node --test src/online/boards.test.js` for local ranking checks. In Vite development, `?online=1` selects the [sample provider](../../src/online/local.js) with pilot name `1`. Its in-memory scores never reach Steam. Packaged builds ignore the query flag.

For multiplayer development, `node --test src/online/*.test.js` covers the broader suite. Local rooms use `?online=Host&intro=0` and `?online=Guest&intro=0` on one Vite origin in one browser profile. This development provider uses BroadcastChannel.

With `VN_URL` set to the Vite origin, run `node tools/online-verify.mjs --headed` for the muted side-by-side menu check. Add `--race --combat` to drive under simulated delay, jitter and loss, `--four` for four clients, `--auto` to wait for launch or `--duel --sprint` for a smaller sprint without fill. These checks bypass Steam.

## SteamPipe

Use the actual app and depot IDs for each [linked edition](https://partner.steamgames.com/doc/store/application/demos) and its complete audited Windows directory. The [generator](../../tools/desktop/steam.mjs) writes VDF files under `release/steam/<edition>/`.

```sh
npm run steam:prepare -- demo --app-id DEMO_APP_ID --depot-id DEMO_WINDOWS_DEPOT_ID --content "release/demo/Vertical Nova Demo-win32-x64"
npm run steam:prepare -- full --app-id FULL_APP_ID --depot-id FULL_WINDOWS_DEPOT_ID --content "release/full/Vertical Nova-win32-x64"
steamcmd +login YOUR_STEAM_BUILD_ACCOUNT +run_app_build ABSOLUTE_PATH_TO_APP_VDF +quit
```

Keep credentials out of Git. Generated `Preview "1"` validates without uploading. Use `0` only for an intentional [upload](https://partner.steamgames.com/doc/sdk/uploading), then select a private branch. No `SetLive` is generated.
