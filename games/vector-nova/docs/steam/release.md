# VECTOR//NOVA Steam release

Target **Windows x64** first. Planned US price **$7.99**. Regional pricing, discount, dates and other platforms remain open. Standard [desktop packages](desktop.md#build-and-test) run offline. Online is in development for the full game.

## Multiplayer validation

Phases 1–5 have local coverage for the native bridge, sample rankings, lobby, synchronized driving and host-controlled combat. Phase 6 now allows ten seats. Earlier browser races covered up to four local clients. Ten-human performance and live Steam connectivity remain unverified.

- [ ] Run the [two-machine 480 test](desktop.md#two-machine-steam-test) with the Windows client. Verify invitations, relay connectivity, public search, host exit, guest takeover and rematches.
- [ ] Increase human counts toward ten on separate machines. Check host frame time and upload, steering corrections, collisions, weapons and matching results under delay and loss. Confirm the supported cap before advertising it.

## Phase 7 — Production Steam integration

- [ ] Finish [onboarding](https://partner.steamgames.com/doc/gettingstarted/onboarding), banking, tax and Steam Direct. Create linked full/demo App IDs, Windows depots, package assignments and launch entries.
- [ ] Package and audit `vn_steam.node` and `steam_api64.dll` for the full build. Verify the expected App ID, overlay, Rich Presence, invitations from a closed game and offline fallback. Exclude the SDK and test ID file from both editions.
- [ ] Configure [leaderboards](https://partner.steamgames.com/doc/features/leaderboards) using [boardName](../../src/online/boards.js). Use ascending milliseconds and keep the fastest time per course, start type and ship or all ships. Verify global, friends and nearby scores on two accounts. Only new valid official Time Trials qualify. Check version changes, offline play, imports and personal ghosts.
- [ ] Provision [achievements](https://partner.steamgames.com/doc/features/achievements) for valid race finish (`VN_FINISH`), clean trial (`VN_CLEAN`) and cup win (`VN_CUP`). Verify persistence and repeat unlocks. Keep demo writes off.
- [ ] Fix desktop career and backup export. The [career menu](../../src/progression/menu.js) requests a download that [Electron blocks](../../desktop/main.cjs). Use a native save dialog and verify [demo import](../intro-and-profiles.md#storage-contract) without losing full careers. Add per-account [Steam Cloud](https://partner.steamgames.com/doc/features/cloud) storage, conflict recovery and two-machine offline tests.
- [ ] [Prepare SteamPipe](desktop.md#steampipe), inspect both preview manifests and test intentional uploads on private branches. Verify install, update, offline launch and save retention on clean Windows hardware.

## Release gates

- [ ] Playtest the [first ten minutes](../../ROADMAP.md#first-race-and-demo-proposals) without coaching. Verify both demo courses, four rewards, separate cup credit and a post-cup link to the full game with overlay fallback.
- [ ] Test all courses, modes, cups, records, backups and repeated races. Verify keyboard, [controller presets](../../README.md#controls), [Steam Input](https://partner.steamgames.com/doc/features/steam_controller), reconnects, focus loss, fullscreen, resizing and audio. Measure startup, frame pacing and memory before publishing requirements.
- [ ] Set public-site scope, move VN and Worldkit to a private repository and restore desktop CI. Windows builds are unsigned. Mac test builds use ad hoc signing. Linux and Steam Deck remain unverified.
- [ ] Check [asset rights](../ASSET_MANIFEST.json), music, notices and the [Content Survey](https://partner.steamgames.com/doc/gettingstarted/contentsurvey). Prepare capsules, screenshots, descriptions, languages, pricing and support. Review the [trailer](../../marketing/rc7/README.md) and confirm wishlists before sharing.
- [ ] Submit each store page before its [build review](https://partner.steamgames.com/doc/store/review_process). Publish [Coming Soon](https://partner.steamgames.com/doc/store/coming_soon), record the date and check Steamworks for the earliest eligible launch. Test the Default candidates and supply reviewer instructions and saves.
- [ ] Release the approved [demo](https://partner.steamgames.com/doc/store/application/demos), check its base-page download button and collect feedback. Confirm Windows signoff and both full-game approvals before [manual release](https://partner.steamgames.com/doc/store/releasing). Verify purchase, install, save transfer and first race.
