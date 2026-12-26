# VERTICAL//NOVA Steam release

Target **Windows x64, single-player first**. Planned US price **$7.99**. Regional pricing, discount, dates and other platforms remain open. Standard [desktop packages](desktop.md#build-and-test) run offline. Steam rankings and achievements can ship independently of live racing.

See [phases 1–6](../../ROADMAP.md#steam-and-multiplayer) for current coverage. Proceed with Phase 7 while [multiplayer validation](#multiplayer-validation) is parked. Shared ghosts and Steam Workshop are separate follow-ups.

## Phase 7 — Production Steam integration

- [ ] Finish [onboarding](https://partner.steamgames.com/doc/gettingstarted/onboarding), banking, tax and Steam Direct. Create linked full/demo App IDs, Windows depots, package assignments and launch entries.
- [ ] **Separate Steam sign-in from live racing.** The [full-game menu](../../src/frontend/index.js) currently shows Online and initializes lobby controls when the platform connects. Add an independent switch, off in release builds. Verify that Online, invites, joins, matchmaking and race packets stay disabled in the menu and [bridge](../../desktop/platform.cjs) while rankings, achievements and non-joinable presence work.
- [ ] Package and audit `vn_steam.node` and `steam_api64.dll` for the [native full build](desktop.md#build-and-test). Verify the expected App ID, overlay, Rich Presence and offline fallback. Exclude the SDK and test ID file from both editions.
- [ ] Validate [Global, Around Me and Friends](#time-trial-leaderboards-and-ghosts) on the full-game App ID. Preserve offline trials when Steam is unavailable.
- [ ] Provision [achievements](https://partner.steamgames.com/doc/features/achievements) for valid race finish (`VN_FINISH`), clean trial (`VN_CLEAN`) and cup win (`VN_CUP`). Verify persistence and repeat unlocks. Keep demo writes off.
- [ ] Verify full-game native career and backup exports on Windows. Check [demo save isolation](../intro-and-profiles.md#storage-contract). Add per-account [Steam Cloud](https://partner.steamgames.com/doc/features/cloud) storage, conflict recovery and two-machine offline tests.
- [ ] [Prepare SteamPipe](desktop.md#steampipe), inspect both preview manifests and test intentional uploads on private branches. Verify install, update, offline launch and save retention on clean Windows hardware.

## Time Trial leaderboards and ghosts

Follow the [Time Trial roadmap](../../ROADMAP.md#time-trial-revamp). Personal records and ghosts already work locally. The [ranking UI](../../src/online/boards.js) and [native score calls](../../desktop/native/steam.cpp) exist. Neither [Vite sample data](desktop.md#local-checks) nor App 480 verifies production scores.

- [ ] **Global and Around Me.** Provision [Steam leaderboards](https://partner.steamgames.com/doc/features/leaderboards) using the exact `boardName` keys. The bridge looks up existing boards. Use ascending milliseconds and KeepBest for each official course, standing/flying lap or sprint, and each ship plus all ships. When handling, routes or rules become incompatible, version the boards and [local identities](../../src/race/time-trial.js) together.
- [ ] Submit only newly driven valid official trials. Exclude imports, offline backfill, custom tracks, developer runs and the demo. Coalesce improvements to respect [Steam's upload limits](https://partner.steamgames.com/doc/api/ISteamUserStats#UploadLeaderboardScore). Test ties, repeated laps, paging and service failures. Distinguish a pilot's improved rank from a world record.
- [ ] **Friends.** Test with two accounts on the same board. Check a friend with no time, a faster friend, a changed rank and switching between friends and global views without losing the run selection.
- [ ] **Downloadable ghosts, follow-up.** Prototype opt-in [score attachments](https://partner.steamgames.com/doc/api/ISteamUserStats#AttachLeaderboardUGC) using the exact run credited on each board. Check course, rules, ship, start type, duration and bounded pose data before playback. Reject stale or malformed downloads, preserve personal ghosts and let the player race without a ghost.

## Steam Workshop

Planned for full-game track sharing. [Track Workshop](../TRACK_EDITOR.md#saves-and-limits) already handles local editing and file exchange. The native Steam Workshop integration is still to build. Keep it independent of career Cloud saves, leaderboard ghosts and multiplayer.

- [ ] **Compatibility.** Check that the same [track file](../../src/editor/track-file.js) yields the same course identity on supported runtimes. Require a driveable Circuit or Downhill with bundled assets only. Validate the version, biome, layout and 1 MiB limit on both publish and install. Keep incomplete drafts local.
- [ ] **Publish and update.** Configure [Steam Workshop](https://partner.steamgames.com/doc/features/workshop/implementation) and add `ISteamUGC` support to the full desktop bridge. Preview the name, image, tags and visibility before confirming. Handle agreement prompts, failures and retries. Store the owner's Steam item ID separately from the local track ID so edits update the same listing.
- [ ] **Subscribe and race.** Support browsing via Steam and show install, update and error states under Custom levels. Open installed courses read-only in Quick Race, Practice and local Time Trial. Offer **Save a copy** for editing. Keep official scores and campaign rewards separate.
- [ ] **Verify on two accounts.** Publish a friends-only test item, subscribe from a friend account, race, update, restart offline and unsubscribe. Keep local copies and drafts intact. Recheck ghost compatibility after geometry changes. Test keyboard and physical Steam Input, including focus after returning from the overlay.

## Multiplayer validation

**Parked for launch.** Phases 1–5 have local coverage for the native bridge, sample rankings, lobby, synchronized driving and host-controlled combat. Phase 6 allows ten seats. Earlier browser races covered up to four local clients. Ten-human performance and live Steam connectivity remain unverified.

- [ ] When work resumes, run the [two-machine 480 test](desktop.md#two-machine-steam-test) with the Windows client. Verify invitations including cold launch, relay connectivity, public search, host exit, guest takeover and rematches.
- [ ] Increase human counts toward ten on separate machines. Check host frame time and upload, steering corrections, collisions, weapons and matching results under delay and loss. Confirm the supported cap before advertising it.

## Release gates

- [ ] Playtest the [first ten minutes](../../ROADMAP.md#first-race-and-demo-proposals) without coaching. Check the Asterion lesson, starting equipment, both cup rounds and the post-cup preview. Add and test a link to the full game when its Steam App ID is available.
- [ ] Test all courses, modes, cups, records, backups and repeated races. Verify keyboard, [controller presets](../../README.md#controls), [Steam Input](https://partner.steamgames.com/doc/features/steam_controller), reconnects, focus loss, fullscreen, resizing and audio. Measure startup, frame pacing and memory before publishing requirements.
- [ ] Set public-site scope, move VN and Worldkit to a private repository and restore desktop CI. Windows builds are unsigned. Mac test builds use ad hoc signing. Linux and Steam Deck remain unverified.
- [ ] Check [asset rights](../ASSET_MANIFEST.json), music, notices and the [Content Survey](https://partner.steamgames.com/doc/gettingstarted/contentsurvey). Prepare capsules, screenshots, descriptions, languages, pricing and support. Review the [trailer](../../marketing/rc7/README.md) and confirm wishlists before sharing.
- [ ] Submit each store page before its [build review](https://partner.steamgames.com/doc/store/review_process). Publish [Coming Soon](https://partner.steamgames.com/doc/store/coming_soon), record the date and check Steamworks for the earliest eligible launch. Test the Default candidates and supply reviewer instructions and saves.
- [ ] Release the approved [demo](https://partner.steamgames.com/doc/store/application/demos), check its base-page download button and collect feedback. Confirm Windows signoff and both full-game approvals before [manual release](https://partner.steamgames.com/doc/store/releasing). Verify purchase, install, save transfer and first race.
