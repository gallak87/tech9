# Fleet

`catalog.js` defines four versioned ships with distinct strengths. Kestrel is the all-rounder, Shrike excels at acceleration, Bastion has the longest boost reserve, and Needle reaches the highest speed. `await createShip({id, plumeExposure, model})` loads one GLB; an omitted/unknown id uses Kestrel. The returned `{group, update, dispose}` owns its geometry, materials and asset textures. Supplied parsed models are cloned. Borrowed renderer reflections remain renderer-owned.

Pass `licenseTier` to `createShip` or `createFleetShip` to print the pilot's current badge. [License decals](license-decal.js) use the ceramic paint coordinates from the [ship generators](../../assets/ships/README.md#materials-and-construction). They cover the old racing numbers on the panel and fins before clearcoat and lighting. Use `blank` for unnumbered catalog stills. A promotion can replace the badge texture on a retained hull. The source GLB and other pilots' materials stay unchanged.

Pass the selected ship's saved [appearance](appearance.js) as `appearance` to either factory, or update a preview with `ship.setAppearance(appearance)`. Null and omitted values restore factory paint. [Hull paint](hull-paint.js) reuses the existing UVs, material batches and paint shader. A racing number replaces the license badge on the shoulder and fins. The opposite shoulder carries the optional insignia. They share one [384 × 192 stencil](race-stencil.js), allocated only when needed. Finish and paint edits keep the original geometry and texture maps. Wake, glove trim and jacket trim default to the hull accent and can each be painted independently. Exhaust controls nozzle emission, spill lights and plume. Appearance never changes a ship's handling or replay identity.

`createFleetShip` exposes the stable world pose (`group`), a stable attachment for hull effects (`airframe`) and the selected mesh hierarchy (`hull`). Attach surface effects to `airframe` so they follow the active ship into the cockpit pass. Keep trailing smoke in the world scene. Rebind borrowed geometry when the selected hull changes.

During a menu swap, `select(id, fitHull, licenseTier, appearance)` runs the optional cabin binding before releasing the current chassis. Failed or superseded requests leave the active ship usable. Core owns fresh simulation state, shader warmup and camera fitting. Paddock and inspection use the same selector and locally saved choice. Replay compatibility checks ship id/version. Changing ships resets lap history.

**Inspect Ships → AI racers** loads Rook, Latch, Mule, Pike, Tern, Manta, Vise, Kite and Gannet through the separate `rivals.js` mesh catalog. They race on competitive circuits using the fleet handling profiles assigned in `src/race/roster.js`; they are not player-selectable. Core owns the selected inspection preview, cancels superseded requests, releases it on tab/scene exit, and preserves the player's chassis and saved choice. Sources and rebuild instructions live in [rival assets](../../assets/ships/rivals/README.md). Both player selectors use a vertical list beside stacked performance bars.

Assets use metres, local +Z forward and +Y up. Twin-engine ships export `Exhaust_L` and `Exhaust_R`; Needle exports only `Exhaust_C`. Exhaust points aft along -Z. `update({speed,boost,steer,time,energy,reducedMotion})` animates local emission, pressure response and short-range nozzle light only. Reserve is normalized to 0–1 for presentation. `group.userData.bounds` contains static local hull bounds without animated exhaust.

Source models/concepts/provenance: `assets/ships/<id>/`. Runtime models: `public/assets/ships/<id>/<id>.glb`. Rebuild the additions from the app directory with:

```sh
blender --background --threads 6 --python assets/ships/build_fleet.py -- --toktx /path/to/toktx
```

Use Khronos KTX-Software 4.4.2. Add `--ship needle --render` after `--` for optional neutral review renders in ignored `.experiments/fleet-blender/`. A separate `-- --ship needle --preview` run exports scalar materials to `.experiments/fleet-material-preview/needle/needle.glb` without baking or replacing source/runtime assets. The saved blends retain individual meshes, modifiers, mapped materials and a studio. The runtime GLBs combine components by material and exclude the studio. Rebuild the matching [pilot interior](../../assets/ships/README.md#pilot-interiors) after each production hull export. See [source assets](../../assets/ships/README.md#materials-and-construction) for the livery, finish and study workflow. No third-party geometry, fonts or textures are used.

The main-menu Ship inspector button and direct `?inspect=1&ship=kestrel` link display the runtime models from a front three-quarter angle, with Driving initially enabled, auto-rotate initially off, drag rotation and a separate Boost control. Cockpit switches a player ship to its race seat with live instruments and returns to the previous exterior angle. The inspector loads the cabin on demand, fits it once per chassis and pauses orbit controls while seated. AI racers have exterior views only. Dragging pauses auto-rotation; the menu viewer previews driving at 400 km/h while leaving simulation state unchanged. Heat shimmer is always enabled when graphics and motion settings allow it. Reduced motion pauses decorative rotation and refraction; the main inspector also respects Low graphics. A lazily allocated, owned inspection pipeline runs the same depth-aware heat pass used in racing. The standalone `inspector.js` owns only its renderer, studio and ship previews. Without `dev=1` it never loads a level, physics, pickup testing modules or effects audio. Road-pickup and all six equipped-ability auditions, paired framing, target assets and test audio are imported only inside the dev boundary. It supplies the shared four-ship picker and returns its selection to race setup; any existing race remains suspended and unchanged in a separate runtime. The developer runtime inspection API continues to lock the chassis for an active run. Opening from the menu keeps Tunes available and provides a single Back to race setup action. `VN_URL=<server-url> npm run verify` checks the current selection/inspection/session flow without saving artifacts. `src/ships/fleet.test.js` verifies actual speed/turn/brake/endurance tradeoffs and exported geometry/anchors. Browsers stay hidden; temporary captures belong in ignored `.experiments/` and are removed after use.

Driving and Boost show the broad road wake on the studio floor in the selected hull's livery accent. Boost strengthens the wake. High also uses the racing lens. Reduced Motion suppresses the speed presentation.

## Kestrel

Kestrel keeps its approved silhouette, bounds, propulsion anchors and handling. The [source workflow](../../assets/ships/kestrel/README.md) builds the airframe, cockpit and drives from cross sections. Its surface generator aligns the 07 markings across the ceramic panels and creates the carbon twill and brushed titanium. Local contact shading is carried by vertex colors. Use `--preview` for scalar materials or `--study` for an isolated build with full maps.

Setup and inspection share a procedural 256px PMREM studio. Tracks own their lighting. `fleet.test.js` and `propulsion.test.js` cover geometry, handling and propulsion ownership. The maintained frontend harness covers inspection and driving flows.

The renderer borrows each plume’s `userData.exhaustHeat` field for a depth-aware refraction pass on High. High-speed cruise sustains the full heat wake even where the blue flame is faint; boost adds 12% width, 18% length and stronger refraction. Authored hull bounds protect the craft, and the pass rejects foreground depth at original and displaced sample positions. Low and reduced motion disable distortion; reduced motion also freezes decorative emission flow. Pressure follows simulation time, so pausing holds the effect and resetting or seeking restores the requested boost state. Inspection uses an owned neutral studio environment and restores borrowed race reflections after each draw.

Shrike, Bastion and Needle use the same clean finish family as Kestrel while preserving their existing silhouettes, teal/brass-orange/violet markings and named exhaust anchors. The shared studio applies to all four player ships; gameplay lighting and handling stay under their existing owners. Assess the exported assets in Three.js at normal viewing distance as well as close-up; map resolution and source detail alone do not establish visual quality.

## GPU-compressed ship maps

Player GLBs use `KHR_texture_basisu` with mipmapped UASTC textures. The original
PNGs remain the editable lossless source. A build with `--toktx` includes
compression. To convert an uncompressed GLB separately, use Khronos
KTX-Software **4.4.2**.

```sh
python3 assets/ships/compress_textures.py public/assets/ships/kestrel/kestrel.glb public/assets/ships/kestrel/kestrel.glb --toktx /path/to/toktx
```

Repeat for the other chassis. The converter preserves geometry and material
factors, uses UASTC quality 3 with Zstd level 18, makes full mip chains, writes
upper-left texture orientation, and records sRGB only for color/emissive maps.
Tangent normals stay RGB; do not use the encoder's X/alpha normal swizzle.
Already-compressed input is rejected: rebuild the PNG GLB to change settings.

`texture-loader.js` shares the two-worker KTX2 decoder in `src/assets/ktx2-loader.js` with road finishes. Requests and decoded textures stay independently owned: disposing a road cannot cancel fleet loading, and the last decoder client releases the workers. A live preview/race renderer supplies GPU capabilities when available. Otherwise a temporary unattached 1px renderer detects support and immediately releases its context, so compressed preloading finishes with the Ship accordion closed. PNG loads need neither the probe nor decoder. Cache disposal/page exit aborts fleet requests. Failed or
30-second-stalled decoding rejects the model rather than caching missing maps,
so selection/preload can retry. The matching Three.js 0.186.1 Basis decoder is
served through `assetURL` under `assets/ships/decoder/` (Apache-2.0).
`getMetrics()` reports actual transcoded mip payload bytes and format counts;
its total GPU figure remains an estimate excluding driver overhead.

With the dev server running, `VN_URL=http://127.0.0.1:5179 node tools/ship-textures-verify.mjs`
checks renderer-independent cold preload, real GPU uploads, shared road/fleet workers, preview/cache disposal and decoder
failure/timeout/retry. Add `--png-fixture /path/to/lossless.glb` to check ordinary
PNG loading before any renderer exists. Visual fidelity still requires matching
studio and chase captures; these checks do not establish art quality.

## Collision hulls

`collision-hulls.js` is generated from the shipped GLBs and their structural source assemblies. It supplies CPU-only contact proxies for all player/rival chassis; visual shape identity is separate from handling identity. Contacts use 4–14 convex parts per chassis, retaining the air between bodies, wings, engine pods and real cross braces. Small fittings belong to their nearest structural assembly. Aggregate `vertices`/`bounds` remain an outer envelope for support queries. The shared conservative hover/landing envelope is not the racer contact shape.

After changing a ship's editable source or exported GLB, run from the app root:

```sh
blender --background --python tools/extract-ship-collision-assemblies.py
node tools/generate-ship-collision-hulls.mjs
node --test tools/ship-collision-hulls.test.mjs
```

The extractor reads the unchanged Blender components and records their provenance, source hashes and reduced geometry in `assets/ships/collision-assemblies.json`. It does not rebuild visual assets. CPU generation clips each assembly's exact bounding box with source supporting planes, reducing dense bevel geometry while enclosing its complete source. Every resulting point is within 10 mm of the original convex assembly; exact outer bounds and open channels remain intact. This bound is checked after runtime coordinate rounding. Generation also checks that every exported GLB triangle is enclosed by a structural part and derives the replay shape identity from all contact geometry. The reducer uses the existing Three.js dependency. Normal generation/verification uses the checked-in intermediate without requiring Blender; Blender is needed only to refresh that intermediate after source/export changes.

Developer Powerups & equipment auditions share `equipment/effects.js` with the race HUD, catalogue durations/cooldowns and Lance projectile rules. Lance supports bare/shielded Rook impacts; Deflector has natural-expiry and block sequences. Both developer modes include Sounds with the same generated equipment recordings as gameplay. Utility auditions stage a bounded ballistic launch/landing, reserve refill, a four-second gap-closing surge and a lateral burst followed by counterthrust. A studio frame rotates the independently moving hull, rival and shared effects together; Stop, blur, retrigger, chassis changes and disposal restore the hull pose. These demonstrations never construct a collision world or mutate a race/career. `__VN_INSPECTOR.audition(kind, {time, paused, shielded})` provides deterministic developer capture staging; `getSnapshot().inspection.demonstration` reports its current stage and poses.
