# Player ship source assets

Kestrel, Shrike, Bastion and Needle retain their approved silhouettes and named exhaust anchors. Runtime meshes are exported from editable Blender sources, with original procedural PBR surfaces. No downloaded model or texture assets are used; generated concept images remain references only. Per-ship provenance records retain the original concept and approval history.

Rebuild from `games/vector-nova`:

```sh
blender --background --threads 6 --python assets/ships/kestrel/build_kestrel.py -- --toktx /path/to/toktx
blender --background --threads 6 --python assets/ships/build_fleet.py -- --toktx /path/to/toktx
```

Use Khronos KTX-Software 4.4.2. The fleet generator accepts `--ship bastion` (or `shrike` / `needle`) after `--` for an individual ship. Add `--render` for Blender review stills in ignored `.experiments/`. Sources are saved before export consolidation, preserving components, modifiers and editable materials. Omitting `--toktx` exports a lossless PNG GLB for authoring; production assets use mipmapped UASTC KTX2.

For a fast material and geometry check, generate a scalar preview and compare it with the production hull in the inspection stage. Run the comparison against a Vite development server.

```sh
blender --background --threads 6 --python assets/ships/build_fleet.py -- --ship shrike --preview
VN_URL=http://127.0.0.1:5179 npm run ship:compare -- --ships shrike --preview --label intake-pass
```

The Blender preview skips baking and writes `.experiments/fleet-material-preview/shrike/shrike.glb`. For Kestrel, run its builder with `-- --preview`. Captures use the production Three.js inspection stage and fixed front, aft and close-up views. The baseline and candidate PNGs go under `.experiments/ship-art/intake-pass/` and render counts print to stdout. Use `--views front,bow --detail-center=X,Y,Z --detail-span N` to frame a specific assembly in model metres, or `--baseline PATH --candidate PATH` to compare two saved GLBs. The scalar preview shows geometry and broad material response. Inspect the fully baked export separately for texture detail.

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

[Kestrel](kestrel/README.md) uses its own paint atlas, repeating material maps and per-corner contact shading. The sixteen source maps pack into twelve runtime images. Shrike, Bastion and Needle use `clean_finish.py` and `surface_finish.py` for procedural materials and baking. Their additional blue-grey service ceramic brings each to twenty source maps and fifteen runtime images.

All four use 2048 px maps for the main pearl ceramic and 512 px maps for secondary families. The stock glTF exporter packs roughness and occlusion together. Clearcoat reuses the existing normal image. Broad lighting remains dynamic; setup and inspection share a procedural 256px PMREM studio while tracks retain their own lighting.

Ceramic uses softer bevels than machined retaining lips. Bastion has individual aft shoulder plates and recessed transverse cleats that reveal the existing graphite skeleton while retaining its slim catamaran envelope. Kestrel seats a smoked canopy on a graphite surround above the cockpit. The three fleet additions have formed canopy coamings and gaskets. All nozzles keep real recessed throats and their original propulsion origins. On the three fleet additions, cold mounting cuffs and aft petals form two axial layers around a recessed dark pressure sleeve; two broad spring keepers bridge the overlap, with a bright machined retaining lip. Satin blue-grey service ceramic distinguishes nacelle saddles and selected panel families from the main pearl shell. Colored livery is painted rather than metallic, and resin-coated graphite remains distinct from the metal fittings. The additions use `propulsion_chamber.py` for a recessed central emitter and three supporting baffles per nozzle. Kestrel uses `kestrel/drives.py` for the diffuser, stators and stepped emitter rings. The small active face shares the existing Power material, so throttle and boost control it together with the surrounding aperture. Short-range cavity occlusion and narrow service-cowling gaskets reinforce sheltered joints. The dark canopies use tinted low-metallicity dielectric surfaces with a clear coat. Kestrel’s intake uses cambered blades inside a recessed metal frame. Approved silhouettes, livery, hull envelopes and exhaust anchors remain the contract; exact exported dimensions, triangle counts, material groups and anchors are recorded in each asset manifest.
