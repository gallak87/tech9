# VN rebrand checklist

The game title is **Vertical Nova**, styled **VERTICAL//NOVA**. The initials are **VN**. Ship, course and equipment names are separate decisions. Rival names can wait.

Write **Keep**, **Later** or the exact replacement in the last column. A blank means undecided. For ships, choose a name and a two-digit number separately. For grouped rows, list only the changes. Tick a pass once the choices have been applied and checked.

- [x] **1a.** [Title and marks](#title-and-marks) — **VERTICAL//NOVA** across the game, artwork, desktop builds and trailer.
- [ ] **1b.** [Ships and rivals](#ships-and-rivals) — choose names and numbers before updating the hulls and cockpit plates.
- [ ] **2.** [Road pickups](#road-pickups) · [Garage equipment](#garage-equipment-and-collection) — match the short HUD labels, tutorials and editor.
- [ ] **3.** [Courses](#courses) · [Trackside lettering](#trackside-lettering-and-sponsors) — follow shared worlds through specialist courses, signs and [editor presets](#track-workshop).
- [ ] **4.** [Career and rewards](#career-and-rewards) · [Cups](#cups-and-pilot-license) — check the demo, license, trophies and ending separately.
- [ ] **5.** [Modes and HUD](#modes-and-hud) · [Tunes](#tunes) — review repeated terms and decide which groups to keep.
- [ ] **6.** [Release checklist](#release-checklist) — check the new build, desktop packages and public materials.

**One decision per name.** Use the names and IDs below to find each item. Apply each choice across the game, from the lettering on the art to the filenames, IDs and save keys that use the name. See [where the title appears in code](#where-the-title-appears-in-code).

**Looking for lettering inside the art?** Start with the [asset inspection](#asset-inspection) and [trackside signs](#trackside-lettering-and-sponsors). The [pilot’s jacket](../public/assets/menu/pilots/blaze-kestrel.webp) carries the V/N monogram.

## Title and marks

| Current                                                                 | Where people see it                                                                                                                              | Keep or replace with |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------- |
| Vertical Nova                                                           | Plain title for the app, links, file dialogs, accessibility and store text                                                                       | Applied              |
| VERTICAL//NOVA                                                          | Uppercase wordmark, red double slash, title animation                                                                                            | Applied              |
| Vertical Nova Demo                                                      | Separate desktop product and window title                                                                                                        | Applied              |
| VN                                                                      | Initials                                                                                                                                         | Keep                 |
| V/N                                                                     | Stitched on the pilot’s chest in the 3D preview and all [20 portraits](../public/assets/menu/pilots/). The single slash picks up the ship color. | Keep                 |
| V                                                                       | Red browser and desktop icons, completion medal                                                                                                  | Keep                 |
| V-shaped flight insignia                                                | All four cockpit yokes. The [badge](../assets/ships/cockpits/parts.py) is made of angled panels.                                                 | Keep                 |
| VERTICAL / NOVA                                                         | Two separate words printed on the four ship hulls                                                                                                | Applied              |
| Factory 07 · VERTICAL // NOVA                                           | Garage wall. Choose the bay number separately from Kestrel’s 07.                                                                                 | Title applied        |
| `vertical-nova-YYYY-MM-DD.json`, `vertical-nova-backup-YYYY-MM-DD.json` | Suggested save and backup filenames                                                                                                              | Applied              |
| High Stakes                                                             | Trailer subtitle, also part of a cup name                                                                                                        |                      |

### Where the brand appears

- [x] [Browser tab, loading message and favicon](../index.html), [Start and Careers](../src/frontend/entry.js), [title animation](../src/frontend/entry.css), [main menu and setup](../src/frontend/index.js), [collection header](../src/progression/menu.js) and [pilot license](../src/frontend/pilot-license.js). Check the narrow header as the logo moves. The title uses italic Arial at weight 900 and the [UI fonts](../src/ui/typography.css) use Barlow, Barlow Condensed and Saira.
- [x] [HUD, home link and pause screen](../src/ui/index.js), [ship inspector](../src/ships/inspector.js), [editor header](../src/editor/index.js) and [completion wordmark, medal and credits](../src/frontend/completion-overlay.js). Check hidden headings, `aria-label`, `title` and alt text. Preserve contributor credits.
- [x] [Hull and cockpit art](#four-playable-ships), [garage wall](../assets/ships/factory-07/build.py) and [trailer end card](../tools/marketing/endcard.mjs) have their own lettering. The garage source spells the logo `V E R T I C A L   / /   N O V A`. A search for the full title misses all three.
- [x] The [jacket embroidery](../src/ships/cockpit/jacket.js) stays V/N in the [3D pilot preview](../src/frontend/pilot-preview.js) and [portraits](../tools/capture-pilot-previews.mjs) for five helmets × four ships. The first-person race camera omits the jacket.
- [x] [Desktop icons](../desktop/icons/), [product names](../tools/desktop/policy.mjs), [packages and store materials](#release-checklist). Keep the word **Vector** in the [pickup list](#road-pickups) as a separate decision.

### Asset inspection

**Roads and signs.** The road and trackside sign audit found no additional branding or unexplained readable text. The [sign inventory](#trackside-lettering-and-sponsors) includes the actual shop tiles, warnings, station numbers and course names. The [four hulls](#four-playable-ships) and garage now spell out VERTICAL and NOVA.

**Four separate uses of 07.** Kestrel’s factory number, the garage bay, the [Asterion launch carrier](../public/assets/menu/hero/orbital.webp) and portal 07 Gantry leap each have their own source. Changing Kestrel’s number leaves the other three intact.

**What was checked at `4e9db5def`**

- Scanned 430 image entries in a production build (376 distinct by content) with macOS Vision text recognition. Reviewed the thumbnails and all 123 detections visually. The scan covered 247 standalone images, one raw texture, two inline PNGs and 180 embedded textures. Of the 86 GLB models checked, 20 contained images. Compressed KTX2 textures were decoded at full resolution.
- Checked all 31 course previews and their menu cards. Cross-checked lettering drawn in code, including both Neon deck states, the 16 shop tiles, the Colossus stencils and all seven active Asterion portal signs. Text drawn with tubes or panels can escape a search for words.
- Tiny, angled or hidden lettering can still slip through. This was a visual and source audit, with no full lap from every camera. For an asset’s recorded origin see the [asset manifest](ASSET_MANIFEST.json). Text recognition alone cannot establish who wrote a word or whether AI was involved.

## Ships and rivals

### Four playable ships

The [fleet catalog](../src/ships/catalog.js) displays the name and role. The two digits below come from the actual factory paint and cockpit plates. Pick them separately. Kestrel is the demo’s only playable ship. In the full campaign you borrow Kestrel for the exhibition, then earn Shrike first.

| Ship and preview                                   | Source ID | Factory number | Role and silhouette                | Keep or replace name | Keep or replace number |
| -------------------------------------------------- | --------- | -------------- | ---------------------------------- | -------------------- | ---------------------- |
| [Kestrel](../public/assets/menu/ships/kestrel.jpg) | `kestrel` | 07             | Balanced · red split prow          |                      |                        |
| [Shrike](../public/assets/menu/ships/shrike.jpg)   | `shrike`  | 08             | Acceleration · teal crescent wings |                      |                        |
| [Bastion](../public/assets/menu/ships/bastion.jpg) | `bastion` | 09             | Endurance · orange twin hull       |                      |                        |
| [Needle](../public/assets/menu/ships/needle.jpg)   | `needle`  | 10             | Speed · violet single engine       |                      |                        |

**When applying the choices**

- [ ] Edit the catalog, [campaign text](../src/progression/saga.js), [reward names and contract conditions](../src/progression/catalog.js), [empty garage](../src/frontend/garage.js), [demo setup](../src/frontend/index.js), [Nacre intro](../src/levels/nacre/metadata.js) and [inspector placeholder](../src/ui/ship-controls.js) (`AERODYNAMICS DIVISION / 07`, `KESTREL`). The inspector replaces that placeholder with live ship details. The [campaign gallery](../src/frontend/saga.js) builds image paths with `shipArt(name.toLowerCase())`. Match the filenames to the chosen names.
- [ ] Update [Kestrel paint](../assets/ships/kestrel/finish.py) and [fleet paint](../assets/ships/fleet_finish.py). All four carry `VERTICAL`, `NOVA`, a model label and a number. Kestrel’s main 07 is drawn as polygons. Its two fin numbers are text. The other three print `id.upper()` on the hull. Bastion has two extra `NOVA` stencils, one on each nose. Kestrel, Shrike and Needle also carry `NO STEP`.
- [ ] Update all four [cockpit plates](../assets/ships/cockpits/) including Kestrel’s fixed-width plaque. Check every new character before baking. Kestrel’s stencil font has only `ACEHIKLNOPRSTVX`, digits `0127`, space and hyphen. The other hulls and [cockpit helper](../assets/ships/cockpits/workshop.py) add `BD89`. Extend the font as needed.
- [ ] After the title and plates are settled, [rebuild hulls, then matching cockpits](../assets/ships/README.md), refresh [collision source hashes and proxies](../src/ships/README.md#collision-hulls), run the cockpit and collision tests and recapture [four menu stills](../tools/capture-ship-previews.mjs). The capture deliberately blanks the number area. Check actual hulls from above, both sides and the pilot seat too.
- [ ] Decide separately whether the garage keeps bay **07**. Both the [garage backdrop](../public/assets/ships/factory-07.webp) and [reflection probe](../public/assets/ships/factory-07-light.webp) carry `07` and `VERTICAL // NOVA`. The [Blender script](../assets/ships/factory-07/build.py) also numbers the shutters 03–06. Update the sign and [render both images](../assets/ships/factory-07/provenance.json) together.

### Paint and pilot choices

[Paint presets](../src/ships/appearance.js) work across all four ships. [Pilots](../src/ships/pilot-finishes.js) are helmet finishes. The [pilot license](../src/frontend/pilot-license.js) uses the player’s career name.

| Current                                                                                              | ID or group   | Where it appears                                   | Keep or replace with |
| ---------------------------------------------------------------------------------------------------- | ------------- | -------------------------------------------------- | -------------------- |
| Factory                                                                                              | `factory`     | Stock paint                                        |                      |
| Ember                                                                                                | `ember`       | Starter livery · orange on graphite                |                      |
| Tidal                                                                                                | `tidal`       | Starter livery · blue and ice                      |                      |
| Alpine                                                                                               | `alpine`      | Complete Pilot Trials                              |                      |
| Pulse                                                                                                | `pulse`       | Win a cup                                          |                      |
| Aureus                                                                                               | `aureus`      | Become World Champion                              |                      |
| Carbon                                                                                               | `carbon`      | Satin black · Smoke                                |                      |
| Blaze                                                                                                | `blaze`       | Crimson · Silver mirror                            |                      |
| Flux                                                                                                 | `flux`        | Midnight blue · Ice mirror                         |                      |
| Solar                                                                                                | `solar`       | Pearl white · Smoked gold                          |                      |
| Triple Crown                                                                                         | `crown`       | Polished gold · Obsidian · three specialist badges |                      |
| Factory, Pearl, Graphite, Vermilion, Tangerine, Solar, Acid, Jade, Ice, Cobalt, Ultraviolet, Fuchsia | Paint palette | Solar also names a helmet                          |                      |
| Ceramic, Metallic, Matte                                                                             | Finish        | [Garage](../src/frontend/garage-customization.js)  |                      |
| Factory, None, Twin, Slash                                                                           | Stripes       | Garage                                             |                      |
| None, Wing, Bolt, Star                                                                               | Decal         | [Stencil symbols](../src/ships/race-stencil.js)    |                      |

- [ ] Check [pilot badges](../public/assets/menu/badges/) and [hull overlays](../src/ships/license-decal.js) with Pilot badge, a custom number (00–99), and the demo’s original factory number. The five badge images and [three ship reward icons](../public/assets/rewards/icons-v2/) have no readable names or numbers. If artwork changes, [export badges](../tools/export-license-badges.mjs) and [recapture pilot portraits](../tools/capture-pilot-previews.mjs) as applicable. The saved-look accessibility label currently reads the livery ID directly.

### Opponents and targets

**Deferred.** The nine [race opponents](../src/race/roster.js) each have a distinct [rival model](../src/ships/rivals.js). The role comes from the inspection panel. Handling identifies the shared driving profile. **Manta is a rival only.** The rosters have no separate rival race numbers or team names.

| Current | Source ID | Role        | Handling | Keep or replace later |
| ------- | --------- | ----------- | -------- | --------------------- |
| Rook    | `rook`    | Wedge       | Kestrel  |                       |
| Latch   | `latch`   | Open frame  | Shrike   |                       |
| Mule    | `mule`    | Workhorse   | Bastion  |                       |
| Pike    | `pike`    | Interceptor | Needle   |                       |
| Tern    | `tern`    | Twin boom   | Shrike   |                       |
| Manta   | `manta`   | Flying wing | Bastion  |                       |
| Vise    | `vise`    | Hammerhead  | Kestrel  |                       |
| Kite    | `kite`    | Diamond     | Shrike   |                       |
| Gannet  | `gannet`  | Gull wing   | Needle   |                       |

Rook, Kite and Manta also fly as [Interceptor allies](../src/events/interceptor-field.js). The [HUD](../src/events/interceptor-view.js) builds their hit messages and accessible names by capitalizing IDs. Rook is also in developer pickup previews. The [development leaderboards](../src/online/local.js) cycle Nova, Vertical, Flux and Apex with suffixes 1–36.

| [Interceptor target](../src/events/interceptor-bosses.js) | Source ID | Role and markings                     | Mission            | Keep or replace later |
| --------------------------------------------------------- | --------- | ------------------------------------- | ------------------ | --------------------- |
| [Goliath](../src/ships/interceptor-target.js)             | `goliath` | Armored courier · GOLIATH · 04        | Crucible Dispatch  |                       |
| [Wraith](../src/ships/wraith-target.js)                   | `wraith`  | Arc hunter · WRAITH · 02 · WR · WR-02 | Helion Breach      |                       |
| [Bulwark](../src/ships/bulwark-target.js)                 | `bulwark` | Wake layer · BULWARK · 03 · B3        | Nightweir Lockdown |                       |

If these change, align the target specifications, mission intros, HUD defaults, accessible text and [sound inspector](../src/audio/sounds.js). Rebuild both quality levels with the [boss livery baker](../tools/bake-boss-livery.mjs). Goliath also has cargo locks 01–03, `CARGO`, `LOCK` and `CAUTION`.

- [ ] Check both of [Wraith’s induction covers](../src/ships/wraith-target.js) beside the Arc bolt. The raised `WR-02` lettering is built separately from the paint. Its `registrationStrokes` only defines W, R, hyphen, 0 and 2. Update the lettering, mesh labels and any missing strokes together.

## Road pickups

These five activate on contact. [Equipped items](#garage-equipment-and-collection) have their own names and controls.

| Current name and ID     | How to recognize it                  | Other text to match                                                                                                           | Keep or replace with |
| ----------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| Vector boost · `vector` | Amber chevrons, forward launch       | VECTOR, VECTOR DRIVE, Boost strip, Catapult, Vector strip, sustained Vector boost in [Ravel](../src/levels/ravel/metadata.js) |                      |
| Aegis shield · `aegis`  | Mint hex gate, shield coats the hull | AEGIS, Shield acquired, Get a shield, Fly through green gate, hit / blocked / expired                                         |                      |
| Repulsor · `repulsor`   | Pink radial pulse                    | REPULSOR, Repulsor incoming, charge + pulse                                                                                   |                      |
| Arc burst · `arc`       | Blue lightning bolt, forward burst   | ARC BURST, Arc, Arc hunter. [Electrical road hazards](../src/levels/narrows/ui.js) also say Arc.                              |                      |
| Ion wake · `ion`        | Violet waves trailing the ship       | ION WAKE, Ion, incoming wake. Review [Ionwake](#tunes) independently.                                                         |                      |

- [ ] Start with [pickup messages and icons](../src/pickups/presentation.js), [combat names](../src/pickups/combat-geometry.js), [device colors](../src/pickups/theme.js), [drive HUD](../src/ui/index.js) and [cockpit](../src/ships/cockpit/instruments.js). Both the pickup and cockpit code compare the literal `VECTOR` to choose behavior. Check the strip effect and cockpit indicator together.
- [ ] Match [flight lesson](../src/core/flight-lesson.js) to [touch hints](../src/ui/action-hint.js), which look up `Repulsor incoming` by its exact wording. Check [editor picker](../src/editor/pickups.js) and [map](../src/editor/map.js), which capitalizes raw IDs for four of the five devices.
- [ ] Check course-specific `devices.js` labels, [studio demonstrations](../src/ships/pickup-preview-sequence.js), [inspector instructions](../src/ships/pickup-inspector.js) and [sound labels](../src/audio/sounds.js). The road markings are shapes. Revisit their symbols if the effect or visual identity changes.

### Interceptor attacks

The [battle HUD](../src/events/interceptor-view.js) and pickup notifications use different forms. Keep the [target list](#ships-and-rivals), weapon names and mission descriptions aligned.

| Target  | Attack labels               | Related wording                            | Keep or replace with |
| ------- | --------------------------- | ------------------------------------------ | -------------------- |
| Goliath | Pressure Cannon, Pressure   | Rear vent, core breach, armor hit          |                      |
| Wraith  | Ion Scissors                | Resonance, lock, capacitors, boost counter |                      |
| Bulwark | Breaker Slab, Breaker Slabs | Wake emitter, wake cut, emitter rupture    |                      |

## Courses

The current [menu catalog](../tools/menu-catalog.mjs) has **22 race courses and 9 specialist courses**. Each name links to its menu text. Each ID links to the route model, which also supplies a name. Check both. Afterburn Flats is off this branch.

### Race courses

The full game opens 19 after the exhibition. The three Encore courses unlock at 37/37. The demo opens Quick Race on Jackpot Boulevard, runs Nacre then Jackpot in its cup, and offers the Asterion exhibition separately.

| Course                                                   | Level ID                                                      | Format  | Cup appearances   | Keep or replace with |
| -------------------------------------------------------- | ------------------------------------------------------------- | ------- | ----------------- | -------------------- |
| [Asterion Orbital](../src/levels/orbital/metadata.js)    | [`orbital`](../src/levels/orbital/track/model.js)             | Circuit | Founders          |                      |
| [Nacre Tempest](../src/levels/nacre/metadata.js)         | [`nacre`](../src/levels/nacre/track/model.js)                 | Circuit | Demo, Founders    |                      |
| [Vesper Forest](../src/levels/vesper-forest/metadata.js) | [`vesper-forest`](../src/levels/vesper-forest/track/model.js) | Circuit | Frontier          |                      |
| [Glasswake Comet](../src/levels/glasswake/metadata.js)   | [`glasswake`](../src/levels/glasswake/track/model.js)         | Circuit | Frontier, Apex    |                      |
| [Cindercoil](../src/levels/cindercoil/metadata.js)       | [`cindercoil`](../src/levels/cindercoil/track/model.js)       | Circuit | Frontier          |                      |
| [Saffron Leviathan](../src/levels/saffron/metadata.js)   | [`saffron`](../src/levels/saffron/track/model.js)             | Circuit | Horizon           |                      |
| [Zephyr Basilica](../src/levels/zephyr/metadata.js)      | [`zephyr`](../src/levels/zephyr/track/model.js)               | Circuit | Horizon           |                      |
| [Helion Flare](../src/levels/helion/metadata.js)         | [`helion`](../src/levels/helion/track/model.js)               | Circuit | Apex              |                      |
| [Umbra Fold](../src/levels/umbra/metadata.js)            | [`umbra`](../src/levels/umbra/track/model.js)                 | Circuit | Apex              |                      |
| [Shatterline](../src/levels/shatterline/metadata.js)     | [`shatterline`](../src/levels/shatterline/track/model.js)     | Sprint  | Horizon           |                      |
| [Worldspire](../src/levels/worldspire/metadata.js)       | [`worldspire`](../src/levels/worldspire/track/model.js)       | Sprint  | Apex              |                      |
| [Nightweir](../src/levels/nightweir/metadata.js)         | [`nightweir`](../src/levels/nightweir/track/model.js)         | Sprint  | —                 |                      |
| [Colossus Works](../src/levels/colossus/metadata.js)     | [`colossus`](../src/levels/colossus/track/model.js)           | Circuit | Apex              |                      |
| [Ravel](../src/levels/ravel/metadata.js)                 | [`ravel`](../src/levels/ravel/track/model.js)                 | Circuit | Encore            |                      |
| [Nomad Procession](../src/levels/nomad/metadata.js)      | [`nomad`](../src/levels/nomad/track/model.js)                 | Sprint  | Encore            |                      |
| [Oriel](../src/levels/oriel/metadata.js)                 | [`oriel`](../src/levels/oriel/track/model.js)                 | Circuit | Encore            |                      |
| [Tornado Alley](../src/levels/tornado/metadata.js)       | [`tornado`](../src/levels/tornado/track/model.js)             | Circuit | High Stakes       |                      |
| [Jackpot Boulevard](../src/levels/jackpot/metadata.js)   | [`jackpot`](../src/levels/jackpot/track/model.js)             | Circuit | Demo, High Stakes |                      |
| [Costa Aurea](../src/levels/costa/metadata.js)           | [`costa`](../src/levels/costa/track/model.js)                 | Circuit | High Stakes       |                      |
| [Momiji Pass](../src/levels/momiji/metadata.js)          | [`momiji`](../src/levels/momiji/track/model.js)               | Circuit | Velocity          |                      |
| [Alpine Rush](../src/levels/alpine/metadata.js)          | [`alpine`](../src/levels/alpine/track/model.js)               | Sprint  | Velocity          |                      |
| [Neon Narrows](../src/levels/narrows/metadata.js)        | [`narrows`](../src/levels/narrows/track/model.js)             | Circuit | Velocity          |                      |

### Specialist courses

Quick Race and campaign [Specials](../src/levels/access.js) share these names. Use the world column when changing a whole family. Crucible Dispatch borrows the [Colossus setting](../src/levels/interceptor/index.js) with a different course title.

| Course                                                                | Level ID                                                                      | Mode        | Related world or target  | Keep or replace with |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ----------- | ------------------------ | -------------------- |
| [Zephyr Skywell](../src/levels/zephyr-skywell/metadata.js)            | [`zephyr-skywell`](../src/levels/zephyr-skywell/track/model.js)               | Freestyle   | Zephyr Basilica          |                      |
| [Oriel Sunvault](../src/levels/freestyle-oriel/metadata.js)           | [`freestyle-oriel`](../src/levels/freestyle-oriel/track/model.js)             | Freestyle   | Oriel                    |                      |
| [Ravel Sailbreak](../src/levels/freestyle-ravel/metadata.js)          | [`freestyle-ravel`](../src/levels/freestyle-ravel/track/model.js)             | Freestyle   | Ravel                    |                      |
| [Glasswake Fracture](../src/levels/eliminator-glasswake/metadata.js)  | [`eliminator-glasswake`](../src/levels/eliminator-glasswake/track/model.js)   | Eliminator  | Glasswake Comet          |                      |
| [Saffron Ossuary](../src/levels/eliminator-saffron/metadata.js)       | [`eliminator-saffron`](../src/levels/eliminator-saffron/track/model.js)       | Eliminator  | Saffron Leviathan        |                      |
| [Nomad Last Convoy](../src/levels/eliminator-nomad/metadata.js)       | [`eliminator-nomad`](../src/levels/eliminator-nomad/track/model.js)           | Eliminator  | Nomad Procession         |                      |
| [Crucible Dispatch](../src/levels/interceptor/metadata.js)            | [`interceptor`](../src/levels/interceptor/track/model.js)                     | Interceptor | Colossus Works · Goliath |                      |
| [Helion Breach](../src/levels/interceptor-helion/metadata.js)         | [`interceptor-helion`](../src/levels/interceptor-helion/track/model.js)       | Interceptor | Helion Flare · Wraith    |                      |
| [Nightweir Lockdown](../src/levels/interceptor-nightweir/metadata.js) | [`interceptor-nightweir`](../src/levels/interceptor-nightweir/track/model.js) | Interceptor | Nightweir · Bulwark      |                      |

- [ ] Check each course’s `name`, `ui.intro`, `tag`, `tagDetail`, `edition`, `subtitle`, `courseLabel`, optional heading, button text and older route-study copy. Some names are assembled in shared models.
- [ ] Check the [race cards and results](../src/frontend/index.js), [Time Trial records](../src/frontend/records.js), [campaign invitations](#campaign-names), demo finale, [license](../src/frontend/pilot-license.js), [editor](#track-workshop) and [audio auditions](../src/audio/circuit-sounds.js). Search the short world name as well as the full title.
- [ ] Review [signs](#trackside-lettering-and-sponsors), [transfer names](#freestyle-transfer-names) and [secondary names](#secondary-course-names) separately. A number on a dock, mill or section marker can stay independent of a ship’s number.

## Career and rewards

### Campaign names

Use the [campaign route](campaign.md) for context. [Event data](../src/progression/saga.js) holds titles, briefs, results and prizes. [Campaign screens](../src/frontend/saga.js) add chapter labels, objectives, invitation text, debriefs and the demo showcase. The [career slots](../src/frontend/entry-progress.js) repeat chapter and promotion text.

| Current             | Where it appears                           | Keep or replace with |
| ------------------- | ------------------------------------------ | -------------------- |
| Road to Apex        | Full campaign tab · `story`                |                      |
| Factory series      | Demo campaign tab · `story`                |                      |
| Pilot Trials        | Chapter 1 · `trials`                       |                      |
| World Tour          | Chapter 2 · `tour`, license A, demo ending |                      |
| Factory contracts   | World Tour group, unlock and results copy  |                      |
| Specials            | Optional chapter 4 · `specials`            |                      |
| Trophy room         | `trophies`, ceremony replay                |                      |
| Collection & saves  | `collection`, full game                    |                      |
| Collection Complete | 37/37 cinematic and credits                |                      |

Chapter 3 uses **Apex Cup** below. The World Champion title follows the campaign win. The separate 37/37 collection opens Encore.

| Event title        | Event ID   | Brief label and location                          | Keep or replace with |
| ------------------ | ---------- | ------------------------------------------------- | -------------------- |
| Factory exhibition | `delivery` | Prologue · Asterion Orbital. Demo uses Test drive |                      |
| First Heat         | `debut`    | Reserve · Costa Aurea                             |                      |
| Above the canopy   | `canopy`   | Reserve · Vesper Forest                           |                      |
| Catch the pack     | `pursuit`  | Reserve · Jackpot Boulevard                       |                      |
| Into the storm     | `storm`    | Reserve · Nacre Tempest                           |                      |
| Last call          | `qualify`  | Reserve · Glasswake Comet                         |                      |
| Trial by fire      | `bastion`  | Independent · Cindercoil                          |                      |
| Needle contract    | `needle`   | Factory contracts · Nightweir                     |                      |
| Kestrel contract   | `kestrel`  | Factory contracts · Saffron Leviathan             |                      |

| World Tour invitation | Branch ID   | Two event titles copied from the courses            | Keep or replace with |
| --------------------- | ----------- | --------------------------------------------------- | -------------------- |
| Flight                | `flight`    | Shatterline (`shatterline`), Alpine Rush (`alpine`) |                      |
| Precision             | `precision` | Zephyr Basilica (`zephyr`), Momiji Pass (`momiji`)  |                      |
| Pursuit               | `pursuit`   | Neon Narrows (`narrows`), Tornado Alley (`tornado`) |                      |

- [ ] Review the six invitation titles in the event data when renaming those maps. Check Asterion Dockyard, Summit Station, Winter Arena, Kowloon Express and the Hollow Mountain in the briefs. Search short references too, including Asterion, Vesper and Glasswake.
- [ ] Check both uses of `pursuit`, one event and one invitation. The UI also compares `event.chapter === 'Reserve'` to choose a debrief.
- [ ] In the demo, `demoFinale()` repeats Momiji Pass, Alpine Rush, Neon Narrows, Shrike, Bastion and Needle. It builds image paths from lowercased ship names.

### Cups and pilot license

[Cup definitions](../src/race/cup.js) supply the schedules. [Cup art](../src/frontend/cup-art.js) uses the IDs. The demo shares the Founders trophy and background.

| Current         | Cup ID        | Also check                                          | Keep or replace with |
| --------------- | ------------- | --------------------------------------------------- | -------------------- |
| Founders Cup    | `founders`    | Deflector, Quad Core                                |                      |
| Frontier Cup    | `frontier`    | Lateral Thrusters, Quad Core                        |                      |
| Horizon Cup     | `horizon`     | Quad Core                                           |                      |
| High Stakes Cup | `high-stakes` | Trophy room                                         |                      |
| Velocity Cup    | `velocity`    | Trophy room                                         |                      |
| Apex Cup        | `apex`        | Road to Apex, chapter 3, Lance, Quad Core, ceremony |                      |
| Encore Cup      | `encore`      | 37/37 ending, View Encore                           |                      |
| Demo Cup        | `demo`        | Demo chapter Cups, event `demo-cup`, finale         |                      |

| Class on license | Grade and tier    | Promotion or slot label · issued at | Keep or replace with |
| ---------------- | ----------------- | ----------------------------------- | -------------------- |
| Factory test     | D · `factory`     | Factory pilot · Asterion Orbital    |                      |
| Reserve          | C · `reserve`     | Reserve pilot · Asterion Orbital    |                      |
| Independent      | B · `independent` | Independent · Glasswake Comet       |                      |
| World Tour       | A · `tour`        | World Tour · Cindercoil             |                      |
| World Champion   | S · `champion`    | World Champion · Apex Cup           |                      |

- [ ] Check [license and podium](../src/frontend/pilot-license.js), including the two-line title and trophy alt text. The demo has a separate `demo` tier with “Demo pilot” in the data. Medal labels are Gold, Silver and Bronze.
- [ ] Sweep the literal “Apex” in [round HUD](../src/ui/index.js), [leave dialog](../src/frontend/index.js), campaign prompts and license. The [collection ending](../src/frontend/completion-overlay.js) repeats Encore Cup, Oriel, Ravel, Nomad Procession, a Shatterline accessibility description, the wordmark and a single V medal.

### Garage equipment and collection

The [reward catalog](../src/progression/catalog.js) supplies 28 [collection](../src/progression/completion.js) entries. Nine specialist course credits bring the total to 37. The [demo kit](../src/progression/edition.js) uses some of the same names without the unlock ledger.

| Current full name | HUD name   | Equipment ID  | Function                                                 | Keep or replace with |
| ----------------- | ---------- | ------------- | -------------------------------------------------------- | -------------------- |
| Jump Drive        | Jump       | `jump`        | Manual launch                                            |                      |
| Reserve Injector  | Injector   | `injector`    | Refill boost                                             |                      |
| Slipstream Drive  | Slipstream | `slipstream`  | Surge behind a rival                                     |                      |
| Deflector         | Deflector  | `deflector`   | Block one weapon on demand, separate from the Aegis gate |                      |
| Lateral Thrusters | Thrusters  | `thrusters`   | Sideways burst or counter-slide                          |                      |
| Lance             | Lance      | `lance`       | Aimed shot, also issued in Interceptor                   |                      |
| Quad Core         | —          | `exotic-slot` | Four equipment slots on one ship                         |                      |

The six gear claims use `equipment-<id>`. Quad Core uses its own ID. Keep both the long and short names in sync across [HUD and tooltips](../src/equipment/presentation.js), [Garage](../src/frontend/garage.js), [flight lesson](../src/core/flight-lesson.js), campaign text, Interceptor tips and results.

| Fleet upgrade  | ID stem        | Other wording                                     | Keep or replace with |
| -------------- | -------------- | ------------------------------------------------- | -------------------- |
| Top speed      | `speed`        | Speed                                             |                      |
| Acceleration   | `acceleration` | Also affects Boost intensity                      |                      |
| Handling       | `handling`     | First completed invitation                        |                      |
| Braking        | `braking`      | Garage stats                                      |                      |
| Boost duration | `boost`        | Boost, Boost Duration I, Time Trial prerequisites |                      |
| Toughness      | `toughness`    | Weapon and world-hazard mitigation                |                      |

- [ ] Each stat produces I, II and III (`-1`, `-2`, `-3`). Review rarities Stock, Uncommon, Rare, Epic and Exotic. [Reward goals](../src/progression/goals.js) shorten two labels with literal string replacements. Check [cards and stats](../src/progression/view.js) and [unlock messages](../src/progression/reward-toasts.js).
- [ ] Three more rewards duplicate ship names at `ship-bastion`, `ship-needle`, `ship-kestrel`. Shrike is granted by the exhibition. Update six event requirements copied into the catalog, covering the three ship events and the Injector, Slipstream and Deflector heats. Cup requirements build labels from capitalized IDs, and the Quad Core requirement explicitly names four cups. Use the chosen display labels in both paths.
- [ ] The seven [trophies](../public/assets/menu/cups/), five [license badges](../public/assets/menu/badges/) and 28 [reward icons](../public/assets/rewards/icons-v2/) show no readable names. Revisit the ship icons if silhouettes or liveries change.

### Specials and targets

[Specials](../src/levels/access.js) generate badge titles in the [award code](../src/progression/result-coordinator.js) and license. Each [badge SVG](../public/assets/menu/specials/) also includes a literal title. These rewards fall outside the 37 collection entries.

| Current                | ID                       | Also check                                                               | Keep or replace with                            |
| ---------------------- | ------------------------ | ------------------------------------------------------------------------ | ----------------------------------------------- |
| Freestyle Specialist   | `specialist-freestyle`   | Freestyle                                                                |                                                 |
| Eliminator Specialist  | `specialist-eliminator`  | Eliminator                                                               |                                                 |
| Interceptor Specialist | `specialist-interceptor` | Interceptor                                                              |                                                 |
| Triple Crown           | `helmet-crown`           | Helmet style `crown` in [pilot finishes](../src/ships/pilot-finishes.js) | [Use helmet decision](#paint-and-pilot-choices) |
| Pursuit kit            | Issued gear              | [Lance and Reserve Injector](../src/events/interceptor-loadout.js)       |                                                 |

Use the [deferred target table](#opponents-and-targets) for boss name and number decisions.

- [ ] Pair [target definitions](../src/events/interceptor-bosses.js) with course metadata, including uppercase edition and tag lines. [Interceptor HUD](../src/events/interceptor-view.js) has literal Goliath fallbacks and Lance prompts. [Squad setup](../src/events/interceptor-field.js) repeats Rook, Kite and Manta from the regular roster.
- [ ] [Steam achievements](steam/release.md) have code hooks for a race finish (`VN_FINISH`), clean trial (`VN_CLEAN`) and cup win (`VN_CUP`). Production setup is pending. Review the achievement IDs and store labels together.

## Modes and HUD

These are the shared terms to review if the rebrand extends to everyday menu language. Most can be kept as a group. Match the [menu](../src/frontend/index.js), [HUD and pause](../src/ui/index.js), [results](../src/frontend/results.js), retry buttons, control hints and accessibility labels.

| Surface                                                                                    | Current wording                                                                                                                                                                                                                                   | Keep or replace with |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| [Start and slots](../src/frontend/entry.js)                                                | Start, Careers, Career 1–3, Settings, Tunes                                                                                                                                                                                                       |                      |
| Navigation                                                                                 | Campaign, Quick Race, Cups, Garage, Editor, Records, Pilot license                                                                                                                                                                                |                      |
| Race sessions                                                                              | Quick Race, Practice, Cup Race, Time Trial, Downhill Sprint, Solo Descent, Circuit, Sprint                                                                                                                                                        |                      |
| [Records](../src/frontend/records.js)                                                      | Time Trial records, Personal bests, Personal ghost, Standing lap, Flying lap, 1 descent, Stock ship                                                                                                                                               |                      |
| [Freestyle](../src/freestyle/overlay.js)                                                   | Air score, transfer practice, chain, bank, rotation brake, [Barrel roll, Flip, Flat spin, Corkscrew](../src/freestyle/rules.js), [Miss, Good, Great, Perfect](../src/freestyle/arcade.js)                                                         |                      |
| [Eliminator](../src/events/eliminator-view.js)                                             | Survive the cut, Next cut, At risk, Last racer standing, First to the lead deck                                                                                                                                                                   |                      |
| [Interceptor](../src/events/interceptor-view.js)                                           | Pursuit kit, target, squad, allied damage, [attacks](#interceptor-attacks)                                                                                                                                                                        |                      |
| Drive and energy                                                                           | Core reserve, Magnetic drive, Vector drive, Boost engaged, Air boost, Airborne, recovery, airbrake                                                                                                                                                |                      |
| Course mechanics                                                                           | [Supercharge, Charge your wings, Landing boost](../src/levels/alpine/hints.js) · [Magnetic slings](../src/levels/momiji/metadata.js) · [Polarity shift](../src/levels/narrows/metadata.js) · [Pinball bumpers](../src/levels/jackpot/metadata.js) |                      |
| [Garage](../src/frontend/garage.js)                                                        | Fleet, Equipment, Tuning, Liveries, Paint, Racing number, Pilot badge, Statistics, Race history, saved looks                                                                                                                                      |                      |
| [Tuning](../src/frontend/garage-tuning.js)                                                 | Power (Acceleration / Top speed), Turn (Stability / Rotation), Boost (Intensity / Duration), Airbrake (Progressive / Aggressive), Flight (Steady / Agile)                                                                                         |                      |
| [Ship inspector](../src/ui/ship-controls.js)                                               | Speed, Accel, Handling, Braking, Grip, Boost. Review role, design and description in the ship catalog.                                                                                                                                            |                      |
| [Collection](../src/progression/goals.js)                                                  | Fleet, Weapon, Equipment, Exotic, New equipment, progress, unlocks                                                                                                                                                                                |                      |
| [Difficulty](../src/frontend/track-challenge.js)                                           | Easy, Medium, Hard, Unrated. Track difficulty is separate from opponent or encounter difficulty.                                                                                                                                                  |                      |
| [Settings](../src/frontend/settings-panel.js)                                              | Race Controls, Audio & Video, Gameplay, Master volume, Game SFX, Tunes, Reduced motion, Graphics (High / Low)                                                                                                                                     |                      |
| [Cameras](../src/ui/choice-switcher.js) and [controller layouts](../src/input/bindings.js) | Chase, Cockpit, Vista · Race, Shoulders, Arcade                                                                                                                                                                                                   |                      |

The UI builds camera and difficulty labels from their IDs. The reward text tests `Fleet` and the HUD legend tests `Boost`. Check both when changing these terms.

## Track Workshop

The full-game [editor](../src/editor/index.js) repeats 15 names from [Courses](#courses) in a [separate biome catalog](../src/editor/biomes.js). Use the course decision for that column. The final column here is for local preset names.

| Biome             | Scenery presets                                      | Keep or replace with |
| ----------------- | ---------------------------------------------------- | -------------------- |
| Nightweir         | Waterfront · Industrial basin · Reclaimed waterfront |                      |
| Asterion Orbital  | Orbital shipyard · Deep-space observatory            |                      |
| Nacre Tempest     | Storm archipelago · Open-water stations              |                      |
| Vesper Forest     | Old-growth valleys · River groves                    |                      |
| Cindercoil        | Ash caldera · Furnace district                       |                      |
| Saffron Leviathan | Dune sea · Fossil fields                             |                      |
| Zephyr Basilica   | Basilica isles · Garden isles                        |                      |
| Helion Flare      | Solar arrays · Stellar observatory                   |                      |
| Umbra Fold        | Accretion monuments · Quiet vaults                   |                      |
| Shatterline       | Limestone canyon · Receiving campus                  |                      |
| Worldspire        | Mineral spire · Cloud ridges                         |                      |
| Colossus Works    | Mountain quarry · Factory districts                  |                      |
| Ravel             | Sail fields · Folded canopies                        |                      |
| Nomad Procession  | Salt works · Freight yards                           |                      |
| Oriel             | Civic gardens · Habitat districts                    |                      |

| Source                                                  | Other visible names                                                                                           | Keep or replace with |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | -------------------- |
| [Library](../src/frontend/custom-levels.js) and editor  | Editor, Track Editor, Track Workshop, Game tracks, Custom levels, Test drive, Custom circuit, Custom downhill |                      |
| [Playable starters](../src/editor/playable-starters.js) | Harbor braid, Waterfront loop, Forest descent, Canyon jump practice                                           |                      |
| [Road presets](../src/editor/road-presets.js)           | Circuit, Downhill · Stacked, Flowing, Technical, Woven, Big Air                                               |                      |
| [Pickup patterns](../src/editor/pickups.js)             | Balanced, Boost heavy, [five device labels](#road-pickups)                                                    |                      |
| [New track defaults](../src/editor/document.js)         | Untitled Nightweir, Untitled Nightweir Descent, Untitled + biome name + optional Descent                      |                      |

- [ ] Nightweir’s three names live in [world presets](../src/editor/world-presets.js). Check [road finish sections](../src/editor/biome-spans.js), picker descriptions, [environment thumbnails](../src/editor/environment-thumbnails.js) and [track import messages](../src/editor/track-file.js).

## Tunes

The [player](../src/audio/player.js) and [settings](../src/frontend/settings-panel.js) call the music panel **Tunes**. The compact button, entry tab, shortcuts and pause controls repeat it. The [playlist](../src/audio/tracks.js) separates title, ID and audio path. Blue Hour is the startup selection.

| Title         | Source ID       | Keep or replace with |
| ------------- | --------------- | -------------------- |
| Tunes         | Panel label     |                      |
| Blue Hour     | `blue-hour`     |                      |
| Phase Shift   | `phase-shift`   |                      |
| Nightshift    | `nightshift`    |                      |
| Undertow      | `undertow`      |                      |
| Ionwake       | `ionwake`       |                      |
| Event Horizon | `event-horizon` |                      |
| Slipstream    | `slipstream`    |                      |
| Mirage        | `mirage`        |                      |

Review **Slipstream** alongside Slipstream Drive and the train draft, **Ionwake** alongside Ion wake, and **Undertow** alongside the Nacre section. **Phase Shift** is also credited in the [trailer notes](../marketing/rc7/README.md).

## Trackside lettering and sponsors

Two course names have especially prominent lettering. **NEON NARROWS** is 3D geometry. **ASTERION** is drawn directly on seven signs. No central named sponsor list surfaced in the course code. The [demo’s sponsored kit](../src/progression/edition.js) is a loadout.

| Surface                                                                             | Current words or symbols                                                                                                                                                                                                                                                                                                                                        | What to check                                                                                                                                                                                                                                                                                                    | Keep or replace with |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| [Neon Narrows market gantry](../src/levels/narrows/environment/landmarks/street.js) | NEON NARROWS                                                                                                                                                                                                                                                                                                                                                    | Only N E O A R W S and spaces are supported. Add tube paths for any other letters before changing the string or the level can fail to load. Refit spacing and adjust the four-letter color split.                                                                                                                |                      |
| [Asterion portal signs](../src/levels/orbital/track/materials.js)                   | ASTERION / 02 Vacant cradle, 04 Horizon dive, 05 Low catch, 07 Gantry leap, 10 Apogee, 11 Keel run, 13 Docking turn                                                                                                                                                                                                                                             | [Placements](../src/levels/orbital/track/portals.js) select seven of thirteen section names. Check the uppercase rendering and the smaller text line. Match Asterion Dockyard in [campaign copy](../src/progression/saga.js) and Asterion Orbital dockyards in the [editor](../src/editor/procedural-biomes.js). |                      |
| Asterion advice                                                                     | ORBITAL TRANSIT RING, MAGNETIC DESCENT, DOUBLE RIGHT, DOCKING, DOUBLE RIGHT · EASE OFF, 98° BANK, WALL RIDE AHEAD, HORIZON, MAGNETIC DIVE                                                                                                                                                                                                                       | Also in the portal source. The atlas includes 98° BANK / MAINTAIN LINE for a section without a current overhead placement.                                                                                                                                                                                       |                      |
| [Asterion launch carrier](../src/levels/orbital/environment/launch.js)              | 07                                                                                                                                                                                                                                                                                                                                                              | Look up on the launch approach. Ceramic strips form the digits on two red panels per side, at bays 1 and 6. Check the [course preview](../public/assets/menu/hero/orbital.webp) too.                                                                                                                             |                      |
| [Nomad carrier doors](../src/levels/nomad/environment.js)                           | 01, 02, 05, 06, 09, 10                                                                                                                                                                                                                                                                                                                                          | The [carrier order](../src/levels/nomad/track/model.js) sets the [illuminated digits](../../../worldkit/modules/industrial/src/convoy-portal.js). Both [Procession](../public/assets/menu/hero/nomad.webp) and [Last Convoy](../public/assets/menu/hero/eliminator-nomad.webp) show 02 over the bay.             |                      |
| [Neon Narrows train](../src/levels/narrows/ui.js)                                   | Kowloon Express, Train slipstream, Follow gold                                                                                                                                                                                                                                                                                                                  | Match the HUD, [route](../src/levels/narrows/track/model.js), [briefing](../src/levels/narrows/metadata.js), campaign and [sound inspector](../src/audio/circuit-sounds.js).                                                                                                                                     |                      |
| [Deck signs](../src/levels/narrows/track/guidance.js)                               | CEILING, FLOOR, CLEAR, AUTO RETURN, MERGE, TRAIN DRAFT, BOOST + ARC, BOOST, ARC                                                                                                                                                                                                                                                                                 | ARC here warns of an [electrical hazard](../src/levels/narrows/hazards.js) that switches decks each lap. Treat it separately from the Arc pickup.                                                                                                                                                                |                      |
| [Neon shopfronts](../src/levels/narrows/environment/city/signs.js)                  | 茶室, 牛肉, 海味, 火鍋, 魚丸, 米粉, 早茶, 小食, 金玉, 明月, 山水, 太子, 永安, 光華, 天星, 大中                                                                                                                                                                                                                                                                  | Two characters per tile with custom strokes and icons. The [LED ads](../src/levels/narrows/environment/city/facade.js) also use the last eight tiles alongside coin, fish, blossom and sunset motifs.                                                                                                            |                      |
| [Colossus Works halls](../src/levels/colossus/environment/stencils.js)              | 01 ROLL MILL, 02 PRESS, 03 CROSSFEED, 04 GANTRY, 05 COOLING, 06 HEADSTOCK                                                                                                                                                                                                                                                                                       | Process numbers are independent of racers.                                                                                                                                                                                                                                                                       |                      |
| [Glasswake survey lights](../src/levels/glasswake/environment/survey.js)            | Stations 1–9 in Comet and 1–7 in [Fracture](../src/levels/eliminator-glasswake/environment.js)                                                                                                                                                                                                                                                                  | Built from light segments.                                                                                                                                                                                                                                                                                       |                      |
| Decorative marks                                                                    | [Jackpot starbursts and card suits](../src/levels/jackpot/environment/resorts/signs.js), [casino crests](../src/levels/jackpot/environment/theatre/marquee.js), [Costa pennants](../src/levels/costa/environment/pennants.js), [Momiji maple crests](../src/levels/momiji/environment/bonsho.js), [Oriel banners](../src/levels/oriel/environment/districts.js) | Optional visual review if the art direction changes.                                                                                                                                                                                                                                                             |                      |
| [Timed downhill HUD](../src/ui/index.js)                                            | Shatterline · SUMMIT → RECEIVING ARRAY, Worldspire · CROWN → ROOT GATE, Nightweir · RESERVOIR → HARBOR, Nomad · CONVOY → TERMINUS, Alpine · SUMMIT → ARENA                                                                                                                                                                                                      | Shatterline uses the HUD fallback. Others use `ui.courseLabel` in each course’s `metadata.js`. Summit Station and Winter Arena also appear in campaign copy.                                                                                                                                                     |                      |

The game generates the signs above at runtime. After a visible change, [refresh affected menu previews](../ARCHITECTURE.md#circuit-preview-refresh) and inspect reused shots. For new [level models](../public/assets/levels), repeat the [asset inspection](#asset-inspection) on the built textures and check the signs from the road.

### Freestyle transfer names

The [Freestyle HUD and practice selector](../src/freestyle/overlay.js) use these labels in order.

| Course                                                          | Transfers 1–5                                                           | Keep or replace with |
| --------------------------------------------------------------- | ----------------------------------------------------------------------- | -------------------- |
| [Zephyr Skywell](../src/levels/zephyr-skywell/track/model.js)   | Crown Hook, Bell Dive, Veil Bore, Counterbank, Last Light               |                      |
| [Oriel Sunvault](../src/levels/freestyle-oriel/track/model.js)  | Garden Vault, Reservoir Dive, Sunline Bore, Civic Reverse, Canal Throat |                      |
| [Ravel Sailbreak](../src/levels/freestyle-ravel/track/model.js) | Reelbreak, Anchor Throat, Silver Crown, Spindle Dive, Heliopause Catch  |                      |

### Secondary course names

The 31 models contain 328 section entries and 97 jump entries, counting reused routes. Shared names are grouped below. The 15 Freestyle transfers are listed above.

<details>
<summary>Route sections, extra jump names and older course copy</summary>

These names come from the route models. Most are useful in testing or descriptive copy. Only some reach the race view. The rows link to model entry points, which can import labels from other files. Extra jumps have labels distinct from the section names. Shatterline uses Summit Array twice.

| Course                                                                                                                        | Existing names in route order                                                                                                                                                                                                                                                                                                                                                                | Keep or replace with |
| ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| [Asterion Orbital](../src/levels/orbital/track/model.js)                                                                      | Departure berth, Vacant cradle, Ocean overlook, Horizon dive, Low catch, Induction climb, Gantry leap, Outer anchorage, Limb wall ride, Apogee, Keel run, Blue approach, Docking turn                                                                                                                                                                                                        |                      |
| [Nacre Tempest](../src/levels/nacre/track/model.js)                                                                           | Breaker Sound, The Gathering, Storm Leap, The Divided Sea, Fan Gardens, The Encounter, Whitewater Ascent, Caldera Flight, Undertow                                                                                                                                                                                                                                                           |                      |
| [Vesper Forest](../src/levels/vesper-forest/track/model.js)                                                                   | Saplight River, Heartwood Gate, The Hanging Forest, Lantern Crown, Crown Corkscrew, Rootfall, Silverwater Return                                                                                                                                                                                                                                                                             |                      |
| [Glasswake Comet](../src/levels/glasswake/track/model.js)                                                                     | Sunward Ridge, Rift Dive, Solar Scar, Ice Crown, Terminator, Breakaway, Ion Tail                                                                                                                                                                                                                                                                                                             |                      |
| [Cindercoil](../src/levels/cindercoil/track/model.js)                                                                         | Ashgate, First Breath, The Drawdown, Curtain Reach, Furnace Coil, Rupture, Blackglass Crown, Last Breath                                                                                                                                                                                                                                                                                     |                      |
| [Saffron Leviathan](../src/levels/saffron/track/model.js)                                                                     | Survey Reach, The Excavation, Open Maw, Broken Neck, The Spine, Dust Bowl, Leviathan Vista, Windward Climb, Sandfall, The Last Rib. **Extra jumps** · Spine Skip                                                                                                                                                                                                                             |                      |
| [Zephyr Basilica](../src/levels/zephyr/track/model.js)                                                                        | Lake Roof, Reservoir Steps, Broken Rose, Lantern Nave, Behind the Falls, The Petals, Bronze Sluices, Detached Choir, Broken Halo, Bronzewake Return                                                                                                                                                                                                                                          |                      |
| [Helion Flare](../src/levels/helion/track/model.js) and [Helion Breach](../src/levels/interceptor-helion/track/model.js)      | Cold Face, Radiator Vault, Copper Teeth, The Rim, Solar Face, Shutter Roots, Prominence Vault, Coronal Shelf, Afterglow Return                                                                                                                                                                                                                                                               |                      |
| [Umbra Fold](../src/levels/umbra/track/model.js)                                                                              | Broken Meridian, Lensward, Parallax Stacks, The Bearing, Dark Meridian, The Far Image, Event Fold, Three Towers                                                                                                                                                                                                                                                                              |                      |
| [Shatterline](../src/levels/shatterline/track/model.js)                                                                       | Summit Array, Summit Chute, Summit Array, Severance Reach, Service Corkscrew, Service Cut, Crown Valley, Overturn Weave, Fracture Run, Avalanche Sweep, Scissor Dive, Horizon Array. **Extra jumps** · First Break, Ridge Skip, The Severance, Service Transfer, Cut Crossing, The Crown Shot, Coil Break, Avalanche Break, Avalanche Cut, Fracture Leap, Scissor Transfer, Horizon Transfer |                      |
| [Worldspire](../src/levels/worldspire/track/model.js)                                                                         | Sun Crown, Crown Flight, The Upper Balcony, The Hanging Ribs, The Great Fracture, Heart Chasm, The Mineral Gallery, The Hollow Mountain, The Inverted Plunge, Daybreak, Echo, Echo Shelf, The Broken Stair, Buried Meridian, Root Gate Flight, The Three Roots, Root Weave, The Salt Flat. **Extra jumps** · Root Gate                                                                       |                      |
| [Nightweir](../src/levels/nightweir/track/model.js)                                                                           | Reservoir Crown, Upper Lock, Upper Terraces, Great Spillway, Central Station, Exchange Boulevard, Pressure Works, Turbine Leap, The Waterstairs, Canal Shear, The Lower Weirs, Harbor Leap, Homeward Quay, Receiving Quay                                                                                                                                                                    |                      |
| [Colossus Works](../src/levels/colossus/track/model.js)                                                                       | The Intake, Screw Feed, Roller Race, Stamping Pit, The Downstroke, Three Shoes, Crossfeed, Reverse Auger, The Great Lift, Bucket Run, Powerhouse Ascent, Quarry Face, Ejector Bank, Crown Drive, Bucket Wheel                                                                                                                                                                                |                      |
| [Ravel](../src/levels/ravel/track/model.js)                                                                                   | Sail Berth, First Wave, Shuttle Crossing, Shear Turn, Anchor Wall Ascent, First Tension Corkscrew, Anchor Sail Plunge, Sundiver Transfer, Reverse Shuttle Corkscrew, The Braided Sails, Outer Sail Transfer, Return Sail Corkscrew, Return Cut, Reel Wall, Crown Reverse Corkscrew. **Extra jumps** · Crest Skip                                                                             |                      |
| [Nomad Procession](../src/levels/nomad/track/model.js) and [Nomad Last Convoy](../src/levels/eliminator-nomad/track/model.js) | Tailforge / Loading Wake, Shoulder Ascent, High Balcony, Portside Dive, Freight Cathedral, Overtaking Wall, Passing Deck, Lower Hold, Crane Alley, Saltwind Galleries, Nomad Terminus. **Extra jumps** · The Passing Window, other transfers use the destination name plus “Transfer”                                                                                                        |                      |
| [Oriel](../src/levels/oriel/track/model.js)                                                                                   | Lakeside Promenade, Terrace Ascent, Hanging Gardens, Inverted Borough, Sunline Bow, Orchard Descent, Waterside Return. **Extra jumps** · Terrace flight and Sunline transfer in [playtest controls](../src/levels/oriel/index.js)                                                                                                                                                            |                      |
| [Tornado Alley](../src/levels/tornado/track/model.js)                                                                         | Freight S-Bend, Boxcar Hop, Rail Cut, Turbine Switch, Silo Spiral, Highline, Highline Landing, Crosswind Esses, Storm Inversion, Storm Wall, Skyfall, Floodway Landing, Spillway Hairpin, Spillway Sling, Underpass                                                                                                                                                                          |                      |
| [Jackpot Boulevard](../src/levels/jackpot/track/model.js)                                                                     | The Grand Marquee, Roulette Royale, Fountain Parade, The Penthouse, Crown Leap, Neon Mile, The Pavilion, Sidewinder, Royal Flush, Double Down, Lucky Horseshoe, The Vault, Jackpot Drop, The Terrace, Palm Gardens, Encore                                                                                                                                                                   |                      |
| [Costa Aurea](../src/levels/costa/track/model.js)                                                                             | Riviera Grande, Lemon Steps, Ponte del Porto, Regatta Row, Piazza del Sole, Orchid Bay, Ponte Regina, Palace Quay, Capo Azzurro, Cape Plunge, Sky Ribbon, Via Limone, Vineyard Switchbacks, Campanile, Corniche Leap, La Corniche, Coastal Kink, Azure Gate                                                                                                                                  |                      |
| [Momiji Pass](../src/levels/momiji/track/model.js)                                                                            | Momiji Pass, Torii Walk, First Bell, Second Bell, Third Bell, Cedar Hollow, The Cascade, Vermilion Bridge, Lake Flight, Pagoda Island, Shoreline, Hot Springs, Bamboo Run, Bamboo Wall, Ginkgo Ridge, Summit Bridge, Maple Ravine, Home Straight                                                                                                                                             |                      |
| [Alpine Rush](../src/levels/alpine/track/model.js)                                                                            | Summit Station, Knife Edge, Cornice Leap, Giant Slalom, Chalet Traverse, Sérac Roll, Black Run, Lauber Ski Jump, Belfry Bank, Switchback, Snow Gallery, Funnel Roll, Schuss, Viaduct Flight, Lower Bowl, Winter Arena                                                                                                                                                                        |                      |
| [Neon Narrows](../src/levels/narrows/track/model.js)                                                                          | Temple Street, The Galleria, Kowloon Express, Rail Cut, Exchange, Tower Helix, Balcony Dive, Midnight Junction, Twin Dragons, Polarity Gate, Sky Coil, The Roof Gardens, Harbour Bend, Harbour Leap, Kowloon Quay, Lantern Hook, Market Return                                                                                                                                               |                      |
| [Glasswake Fracture](../src/levels/eliminator-glasswake/track/model.js)                                                       | Rim station, The split crown, Fault descent, The blue vault, Ringfall return                                                                                                                                                                                                                                                                                                                 |                      |
| [Saffron Ossuary](../src/levels/eliminator-saffron/track/model.js)                                                            | Fossil-glass apron, Rib gallery, The crown plunge, Marrow causeway, Dune return                                                                                                                                                                                                                                                                                                              |                      |
| [Crucible Dispatch](../src/levels/interceptor/track/model.js)                                                                 | Dispatch apron, The exchanger crown, Under the hot works, Cooling causeway, The return manifold                                                                                                                                                                                                                                                                                              |                      |
| [Nightweir Lockdown](../src/levels/interceptor-nightweir/track/model.js)                                                      | Lock control apron, Reservoir ward, The generating terraces, Tailrace crescent, The upper weir return                                                                                                                                                                                                                                                                                        |                      |

[Course metadata](../src/levels/contract.js) includes older headings, alternate titles, descriptive tags and route-study copy. The HUD uses `metadata.name` for the title. The [campaign](../src/frontend/saga.js) also reads Eliminator intros. Check these terms for consistency even where the field is unused.

| Course group                                     | Other terms in `src/levels/<id>/metadata.js`                                                                                                                                                   | Keep or replace with |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| Orbital, Nacre, Vesper                           | High Orbit · Commissioning Run, Orbital Shipyard, Beneath the Storm, Kestrel in Nacre’s intro, Nocturnal Transport Guild · 004, Beneath the Living Crown                                       |                      |
| Glasswake, Cindercoil, Saffron, Zephyr           | Comet Expedition, Comet Surf, Through the Rupture, Horizon / Saffron Survey, The Leviathan Excavation, Floating Cathedrals, Cathedral Archipelago                                              |                      |
| Helion, Umbra, Shatterline, Worldspire           | Helion Observatory, At the Edge of a Star, Gravity Observatory, Hold Your Orbit, Ignition, Planetary Launch Array, The Hollow Mountain, The Awakening                                          |                      |
| Nightweir, Colossus, Ravel, Nomad, Oriel         | Blackstart, The City Comes Alive, The Working Giant, The Bucket Wheel, Keel Over, Folded Sails, Sundiver, Vector boost, The Salt Procession, The Inward World                                  |                      |
| Tornado, Jackpot, Costa, Momiji, Alpine, Narrows | Prairie Circuit, Midnight Circuit, Riviera Circuit, Mountain Circuit, Downhill Sprint, Hong Kong Circuit, Swiss Alps, temple bells, dust devils and twisters                                   |                      |
| Special events                                   | Five Impossible Arrivals, Commit. Connect., Split Nucleus, Fossil Galleries, Goliath Dispatch, The Dispatch Pursuit, Helion Thermal Pursuit, The Blackstart Lockdown, Blackstart Basin Circuit |                      |

</details>

## Where the title appears in code

The [title](#title-and-marks) uses `vertical-nova` in paths and storage. These are the places to check when the name changes.

- [x] **Project and assets.** Check `games/vertical-nova`, the [package name, scripts and imports](../package.json), [Vite plugin](../vite.config.js), asset directories and build scripts. Match renamed files to paths in code, tests and documentation.
- [x] **Careers and records.** The `vertical-nova.` prefix covers [full and demo profiles](intro-and-profiles.md#storage-contract), preferences, [backups and exports](../src/progression/save-transfer.js), [Time Trial](../src/race/time-trial.js) and [Freestyle](../src/freestyle/records.js). Match the game name in exported files and [desktop file handling](../desktop/files.cjs).
- [x] **Workshop and ending.** Check [track files](../src/editor/track-file.js) (`vertical-nova-track`), [library](../src/editor/library.js), [drafts](../src/editor/draft-recovery.js) and the [completion recording](../src/frontend/completion-config.js) (`vertical-nova-completion-race`).
- [x] **Desktop and platform.** Check [product and data folder names](../desktop/main.cjs), [app IDs](../tools/desktop/policy.mjs), the [desktop bridge](../desktop/preload.cjs) (`verticalNovaDesktop`) and [lobby tag](../desktop/platform.cjs) (`vertical-nova/3`). Review both full and demo packages.

## Release checklist

### Apply the names

- [ ] Check short labels, uppercase forms, articles, plurals, possessives, numbers and acronyms in context. Update visible errors and file filters in [career export](../src/progression/menu.js), [save validation](../src/progression/save-transfer.js), [track validation](../src/editor/document.js), [track import](../src/editor/track-file.js), [desktop save](../desktop/files.cjs) and [desktop track dialogs](../desktop/tracks.cjs).
- [ ] Search file paths and contents from the game root. Review matches in source, tests, tools and documentation for each changed name.

```sh
git ls-files | rg -i 'vertical[ /_-]*nova|kestrel|shrike|bastion|needle'
rg -il 'vertical[ /_-]*nova|VERTICAL<span>|V E R T I C A L|N O V A' -g '!docs/REBRAND.md'
rg -il 'kestrel|shrike|bastion|needle|aegis|repulsor|arc burst|ion wake|vector (drive|boost|strip)' src assets tools marketing
rg -ni 'fillText\(|strokeText\(|monogram|insignia|glyph|registrationStrokes|hull number|stencil\(' src/levels src/ships assets/ships
```

- [ ] For changed art, rebuild from the linked sources. Recheck garage reflections, cockpit plates, hull numbers, livery overrides, course signs and shared scenery. Refresh affected [menu card and hero previews](../ARCHITECTURE.md#circuit-preview-refresh) and their [manifest](../public/assets/menu/previews.json). Maintain [asset provenance](ASSET_MANIFEST.json).
- [ ] Check the [completion capture procedure](../tools/README.md). Its manifest tracks source bytes, including transitive imports. For affected art-only edits run `npm run completion:capture` after the sources are final. If hull or route identity actually changes, follow the separate new-race procedure.

### Check the game

- [ ] Start a fresh career. Check the selected ship, racing number, cup, Time Trial ghost and Freestyle best after a reload. Export that career and a new Workshop track, then import both in the same build. Check the filenames and labels in each dialog.
- [ ] Check Start, all three career slots, Garage, race setup, HUD and cockpit, results, podium, license, 37/37 ending and demo finale. Test long names on cards, leaderboards and buttons, including keyboard and controller focus. Check actual artwork for missing characters and clipped text.
- [ ] Use [the maintained checks](../tools/README.md) on Node 22. Run targeted tests and `npm run build`. With a local dev server, run `VN_URL=http://127.0.0.1:5179 npm run verify -- --desktop` and `VN_URL=http://127.0.0.1:5179 node tools/entry-verify.mjs --desktop` (adjust port as needed). Run the responsive checks once desktop edits are final. Check both offline editions with [desktop build and test](steam/desktop.md#build-and-test).

### Package and publish

- [ ] Update [desktop policy](../tools/desktop/policy.mjs), [generated product metadata and notices](../tools/desktop/build.mjs) and [packager company fields](../tools/desktop/package.mjs). Match both executable names (`VerticalNova` and `VerticalNovaDemo`) to launch entries and [SteamPipe descriptions](../tools/desktop/steam.mjs). Rebuild archives, manifests and checksums from source.
- [ ] Review [High Stakes RC7](../marketing/rc7/README.md), [script](../marketing/script.md), [edit plan](../marketing/edit-plan.json) and [end card](../tools/marketing/endcard.mjs). The logo is measured and drawn as two words. Check the opening Kestrel close-up, ship lineup, gameplay captions and final four seconds from **1:01.350**. Export a new cut for publication if the footage or title changes.
- [ ] Update the [game overview](../README.md), [repository listing](../../../README.md), live documentation, relevant [workflow labels](../../../.github/workflows/vertical-nova-desktop.yml.disabled) and public play link (currently `/tech9/vertical-nova/`). Test the published URL.
- [ ] Outside this checkout, check any store and demo listings, capsule images, library art, screenshots, descriptions, trailer titles, downloads, press kit and social links. [Steam release work](steam/release.md) has its own checklist. External listings and name availability have not been audited here.

[Back to the decision list](#vn-rebrand-checklist)
