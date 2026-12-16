# VECTOR//NOVA Steam release plan

Target Windows x64 first, pending hardware testing. The planned US base price is **$7.99**. Regional pricing, launch discount, release date and additional platforms remain open. Mac packages are for owner testing.

The [desktop handoff](desktop.md) describes the builds that exist today. The offline Electron demo ships Kestrel, Halcyon and Nacre. Both editions have three local careers, separate saves, manual demo import and SteamPipe preparation. Steam runtime features and the lineup below are proposed.

## 1. Test the first ten minutes

Start this work while Steamworks onboarding is in progress. The [roadmap](../../ROADMAP.md#first-race-and-demo-proposals) summarizes the proposed introduction and Demo Cup.

- [ ] Offer **Learn to Fly**, **Start Racing** and **Explore** on a fresh career in both editions. Let returning players replay or skip training at any time.
- [ ] Try Halcyon as **Proving Grounds**, separate from competitive track lists. Teach airbraking, boost, magnetic grip and one forgiving jump in a solo lap. Use prompts for the active input. Leave the final descent unprompted. Allow retries without awarding race progress or recording ghosts.
- [ ] Test Asterion Orbital followed by Glasswake Comet as the two-race Demo Cup. Keep Kestrel, Quick Race, Practice and Time Trial with ghosts available for unlimited play. This pairing leaves Nacre as a new experience in the full Founders Cup.
- [ ] Give a new player the Windows build and a controller without coaching. Watch whether they can tighten a turn, clear a gap, recover from a miss and start another race. Repeat with a player who skips training. Use this test to choose the lineup before capturing store footage.
- [ ] Once selected, update the [edition policy](../../tools/desktop/policy.mjs), menus, package audits, previews and advertised course counts. Version the [Demo Cup](../../src/race/cup.js) so old results stay tied to the original tracks. Test all [four demo rewards](../../src/progression/edition.js), saved course selections and [career transfer](../intro-and-profiles.md#storage-contract). Keep earned trophies separate from Founders Cup progress.

## 2. Prepare the store and builds in parallel

- [ ] Confirm [publisher onboarding](https://partner.steamgames.com/doc/gettingstarted/onboarding), banking, tax verification and the Steam Direct credit in Steamworks. Record the fee date. Create the base app and [linked demo](https://partner.steamgames.com/doc/store/application/demos), each with its own App ID, Windows depot and launch executable.
- [ ] Decide what stays playable on the public site. Move the game and its Worldkit dependencies to a private repository, preserve other games’ hosting and restore the disabled desktop CI workflow for both editions.
- [ ] Review the [Blue Hour RC6 trailer](../../marketing/rc6/README.md) against the current game. Prepare screenshots, capsule and library art, descriptions, languages, support contact and pricing. Check [asset rights](../ASSET_MANIFEST.json), [music](../audio/README.md), [sound effects](../audio/sfx.md) and packaged notices. Complete the [Content Survey](https://partner.steamgames.com/doc/gettingstarted/contentsurvey), including generated content.
- [ ] Submit the base store page for review early. After approval, publish [Coming Soon](https://partner.steamgames.com/doc/store/coming_soon) and record the public date. Advertise only tested features. Prepare the demo’s own checklist and store assets.

## 3. Prove Steam delivery

- [ ] Download the [Steamworks SDK](https://partner.steamgames.com/doc/sdk) outside the repository. Keep credentials out of Git. SteamPipe uses the SDK upload tools. The offline game can run independently of the Steamworks API.
- [ ] [Build and audit](desktop.md#build-and-test) both Windows packages. Configure the full game to launch `VectorNova.exe` and the demo to launch `VectorNovaDemo.exe`. Check each depot’s package assignments.
- [ ] Follow the [SteamPipe commands](desktop.md#steampipe) with the actual IDs and complete packaged directories. Run SteamCMD with `Preview "1"` and inspect both manifests. For an intentional upload, set `Preview` to `0` and select a private beta branch for each build. [Valve upload guide](https://partner.steamgames.com/doc/sdk/uploading)
- [ ] On a clean Windows PC, test Steam install, first launch, offline play, updates and retention of all three careers. Exercise every course, cups, records, ghosts, backups, demo import and repeated races. Check [controller presets and dead zones](../../README.md#controls), reconnects, [Steam Input](https://partner.steamgames.com/doc/features/steam_controller), overlay, keyboard, focus loss, fullscreen, resizing and audio.
- [ ] Measure startup, frame pacing and memory on representative PCs. Resolve blocking issues and set measured system requirements.

## 4. Prioritize Steam features

Keep local play and manual career transfer working when Steam is unavailable. Decide which integrations ship before making store claims.

- [ ] **Demo handoff.** After the cup, offer replay and a link to the [full game’s store page](https://partner.steamgames.com/doc/api/ISteamFriends#ActivateGameOverlayToStore) for wishlisting or purchase. Preview later worlds without bundling their playable assets. Check the flow with the overlay disabled.
- [ ] **[Steam Cloud](https://partner.steamgames.com/doc/features/cloud).** Prototype per-account career exports with conflict recovery. Test two machines, offline edits and account changes. Keep demo imports explicit and protect existing full careers. Shared Cloud cannot sync to an unreleased base app, so retain the manual transfer path.
- [ ] **[Achievements](https://partner.steamgames.com/doc/features/achievements).** Start with full-game milestones such as a first cup win. Keep demo achievements disabled. Reconcile eligible imported progress once.
- [ ] **[Time Trial leaderboards](https://partner.steamgames.com/doc/features/leaderboards).** Pilot one course with valid runs only, fastest milliseconds first. Separate incompatible course and handling versions. Verify retries, offline runs and personal ghosts before expanding.

## 5. Review and launch

- [ ] For each app, submit store presence before build review. Put the tested candidate on Default and verify it through Steam. Give reviewers instructions for gated modes and an appropriate save. Follow Valve’s [review checklist](https://partner.steamgames.com/doc/store/review_process).
- [ ] With the base page visible and the demo approved, release the [demo](https://partner.steamgames.com/doc/store/application/demos). Republish the base store page and check the Download Demo button from a customer account. Collect feedback on first-race completion, controls and performance.
- [ ] Before dating the paid release, confirm [Steam Direct timing](https://partner.steamgames.com/steamdirect/) and the dashboard’s earliest release date. For first titles Valve currently specifies 21 days from the app fee and at least two weeks of public Coming Soon visibility. The windows can overlap.
- [ ] Confirm both full-game approvals, Windows signoff, price, discount and support channel. Follow the [manual release steps](https://partner.steamgames.com/doc/store/releasing), then verify the live listing, installation, demo transfer and first race.
