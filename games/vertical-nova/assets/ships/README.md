# Player ship source assets

Kastra, Shrike, Bastion and Needle retain their approved silhouettes and named exhaust anchors. Runtime meshes are exported from editable Blender sources, with original procedural PBR surfaces. No downloaded model or texture assets are used; generated concept images remain references only. Per-ship provenance records retain the original concept and approval history.

The archived images predate the Kastra 09 name and number. Their original files and hashes are preserved. Fleet prompt text uses the current ship name and number.

Rebuild from `games/vertical-nova`:

```sh
blender --background --threads 6 --python assets/ships/kastra/build_kastra.py -- --toktx /path/to/toktx
blender --background --threads 6 --python assets/ships/build_fleet.py -- --toktx /path/to/toktx
```

Use Khronos KTX-Software 4.4.2. The fleet generator accepts `--ship bastion` (or `shrike` / `needle`) after `--` for an individual ship. Add `--render` for Blender review stills in ignored `.experiments/`. Sources are saved before export consolidation, preserving components, modifiers and editable materials. Omitting `--toktx` exports a lossless PNG GLB for authoring; production assets use mipmapped UASTC KTX2.

For a fast material and geometry check, generate a scalar preview and compare it with the production hull in the inspection stage. Run the comparison against a Vite development server.

```sh
blender --background --threads 6 --python assets/ships/build_fleet.py -- --ship shrike --preview
VN_URL=http://127.0.0.1:5179 npm run ship:compare -- --ships shrike --preview --label intake-pass
```

The Blender preview skips baking and writes `.experiments/fleet-material-preview/shrike/shrike.glb`. For Kastra, run its builder with `-- --preview`. Captures use the production Three.js inspection stage and fixed front, aft and close-up views. The baseline and candidate PNGs go under `.experiments/ship-art/intake-pass/` and render counts print to stdout. Use `--views front,bow --detail-center=X,Y,Z --detail-span N` to frame a specific assembly in model metres, or `--baseline PATH --candidate PATH` to compare two saved GLBs. The scalar preview shows geometry and broad material response. Inspect the fully baked export separately for texture detail.

## Pilot interiors

Run one builder per ship with Blender 5.2. Substitute `shrike`, `bastion` or `needle` for `kastra`.

```sh
blender -b --factory-startup -t 6 --python-exit-code 1 -P assets/ships/cockpits/build.py -- kastra
```

The [builder](cockpits/build.py) replaces `assets/ships/<ship>/cockpit.blend` and `public/assets/ships/<ship>/cockpit.glb`. Keep design changes in the Python sources so regeneration preserves them. Add `--study` after the ship ID for a faster trial export to `.experiments/cockpits/<ship>/cockpit.glb` that leaves both production files untouched.

The eye is the Blender origin in metres, looking along +Y with Z up. Match the `Hood` eye (height, forward distance) to the [camera seat](../../src/camera/cockpit.js). [Enclosure](cockpits/enclosure.py) reads the ship’s `airframe.py` for the glass. Each ship imports its seat, body panels and fittings from the exterior master `<ship>/<ship>.blend`. Keep the relative `textures/` directory alongside that file and rebuild the cockpit after changing the hull. The ID plates use the alphabet in `kastra/finish.py`.

Each ship module fits its own dashboard, steering assembly and consoles below the glass. The editable scene retains separate parts, packed interior maps and live bevels. [Workshop](cockpits/workshop.py) applies modifiers, batches by material and moving assembly and bakes contact shading. [Canopy reflections](cockpits/optics.py) trace the fixed interior from the neutral eye, excluding the moving yoke and live displays. Circuit lighting comes from the game.

Build the production hull first, including final texture compression. Follow the [Kastra rebuild instructions](kastra/README.md#rebuild) or use the fleet builder above. The [cockpit exporter](cockpits/pilot_hull.py) matches the fitted panels to triangles in `<ship>.glb` and maps reflection UVs into the exterior canopy’s vertex order. It removes those meshes from `cockpit.glb` and stores the seat, hull hash, index ranges and optical references in `pilotHull` scene extras. The game draws those ranges from the live hull in the cockpit. Rebuild the corresponding interior after each hull export and run `node --test src/ships/cockpit.test.js` to verify the SHA-256 digest and alignment.

The [pilot model](../../src/ships/cockpit/driver.js) fits both gloves and jacket sleeves to the exported `Yoke` at runtime. Set each grip centre and thumb contact in millimetres in Three.js yoke space, with +Z toward the pilot. The [arm rig](../../src/ships/cockpit/arm-rig.js) keeps the wrists attached through the full steering arc. Leave room for the curled fingers between each grip and its fixed console.

[Garage → Pilots](../../src/frontend/pilot-preview.js) reuses this rig, suit material and the selected interior’s steering pivot. The first-person view skips the rigid jacket, helmet and seat around the eye. Keep [helmet profiles](../../src/ships/cockpit/helmet.js) in jacket millimetres, facing +Z. Changing helmets swaps the fitted surfaces without a separate head pivot. Run `node --test src/ships/pilot.test.js` to compare both views on every ship.

After changing the pilot or jacket colors, point `VN_URL` at the local dev server and run `node tools/capture-pilot-previews.mjs`. This renders transparent WebP portraits for each helmet and ship combination. To refresh one finish, append its ID, e.g. `node tools/capture-pilot-previews.mjs crown`. Campaign reads one portrait without starting a 3D preview. The picker crops the same portraits for the four starter helmets and the full game's Triple Crown reward, and shows the selected pose until the interactive model is ready.

Keep the `Yoke` pivot, UV-mapped `DashScreen`, paired eight-lamp `ShiftLamps` banks and `Glass` finish. The [instrument pod](cockpits/parts.py) places a circular speedometer forward of the two side displays. All three surfaces share one draw and a [live atlas](../../src/ships/cockpit/instruments.js) with a 768 × 320 coordinate system. Check the lower end of each reserve rail against the moving grip. The [cockpit test](../../src/ships/cockpit.test.js) loads the production GLBs and checks glazing and forebody alignment within 0.1 mm, paint coordinates, sightlines, scale, control animation, hand contact, arm lengths, displays, resource lifetime and mesh budgets. Check display clearance at both steering limits in the game as well.

## Interceptor hulls

The three missions and the inspection studio use [loadBossTarget](../../src/ships/boss-livery.js). The synchronous [chassis factory](../../src/ships/boss-targets.js) supplies the geometry for the baker and collision tests. Keep the frozen hulls and exhaust anchors intact.

After changing a chassis or its paint, run `node tools/bake-boss-livery.mjs goliath` from the game directory, substituting `wraith` or `bulwark` as needed. The tool writes High and Low maps in [bosses](bosses/). RGB weights blend the original finish, light markings and accent paint. Alpha stores ambient visibility from the high-detail chassis. Check both qualities in the studio and inspect a chase and a turn in the corresponding mission.

## Visual improvement workflow

Ship finish work has previously plateaued during repeated procedural geometry/material tweaks and expensive full bakes. Treat that as an authoring and feedback-loop problem: more seams, scratches, roughness noise or critique rounds do not by themselves make simple surfaces look like manufactured parts.

1. Establish the baseline and a specific visual target. When diagnosing Blender versus Three.js, match the camera, object scale, lighting/environment, image size and display transform as closely as possible. Record remaining differences, including procedural source versus baked maps, offline lighting versus runtime approximations, and studio versus gameplay presentation. An attractive Blender render alone does not demonstrate export degradation or browser quality.
2. Choose one representative assembly, such as an intake with its ceramic surround, composite carrier and metal fittings. Author coherent profiles, thicknesses, curved transitions, seated joints and material response together. Improve the large and medium forms before adding fine surface detail. Preserve approved silhouette and gameplay contracts.
3. Use fast scalar-material previews and in-engine lighting/material comparisons to establish that construction and broad surface response visibly improve. These previews omit baked detail, so validate that separately when needed. Do not pay for a full-ship bake after every speculative tweak; bake once the proposed change has demonstrated value, then inspect the actual exported result.
4. Compare fixed before/after views at both normal presentation size and close range. Require an obvious overall improvement at normal size before extending the treatment across the ship or fleet. Critic scores and completed checklist items supplement visual evidence; they do not replace it. Separate defect repairs from progress toward the visual target.
5. If two successive passes deliver only marginal improvement, stop repeating the same tweak-and-bake strategy. Reassess the reference, underlying shape/UV/texture authoring and lighting diagnosis; change the method or explain the unresolved limitation. Do not keep extending the loop to chase a score. This is a reassessment rule, not an extra approval gate.
6. Keep the approved clean finish. Add wear only when the requested direction calls for it, with a physical cause and location; random dirt or damage is not a realism shortcut. Do not attribute a quality ceiling to Three.js or performance budgets without a controlled comparison or measurement. Measure runtime cost before rolling out a proven treatment.

Keep comparison captures and one-off scripts in ignored `.experiments/`; retain images explicitly requested as deliverables. Keep durable authoring/API decisions here, and visual targets in the [art direction](../../docs/ART_BIBLE.md).

## Materials and construction

[Kastra](kastra/README.md) uses its own generator. For Shrike, Bastion and Needle, `build_fleet.py` calls each ship’s `airframe.py` and the shared `fleet_drives.py`. Structural mesh names are inputs to [collision extraction](../../src/ships/README.md#collision-hulls). The separate primitives used by the rival builder keep their original bevels and materials.

`fleet_finish.py` registers the 08, 09 and 10 racing numbers, stencils and livery in metres on the pearl panels. Fin markings occupy the unused forward corners of each atlas. The nozzle light guides sample a blue gradient in a reserved strip behind the aft panels. The three ships reuse the Kastra material helpers for carbon twill, brushed alloy, heat tint, tangent normals and per-corner contact shading. Each heat gradient starts at its own nozzle plane. Glazing stays clear of the contact bake so the seat and harness are visible.

All four ships use 2048 px maps for the main ceramic and 512 px maps for secondary surfaces. The glTF exporter packs occlusion with roughness. Clearcoat shares the base normal. Kastra has sixteen source maps and twelve runtime images. The three additions also map the blue-grey service ceramic, giving each twenty source maps and fifteen runtime images. Runtime lighting stays with the shared inspection studio and the individual tracks.

Add `--study` to the fleet generator to write the blend, textures, manifest and GLB under `.experiments/fleet-study/<id>/`. Combine it with `--preview` for an isolated scalar assembly or with `--toktx /path/to/toktx` for a compressed study. Use `--candidate .experiments/fleet-study/<id>/<id>.glb` with the comparison tool. The full exporter enforces the envelope, anchor, material and triangle limits in `CONTRACTS`.
