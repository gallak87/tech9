# Kastra 09 / Concept 01

This rebuild follows the approved split prow, swept planform, canted fins and twin exhausts. The body and drives are generated from new cross sections in game metres. The previous model supplies dimensions and silhouette references only.

## Editable source

- [kastra.blend](kastra.blend) contains individually editable components, bevel modifiers, mapped materials and a separate review studio. Keep [textures/](textures/) beside it.
- [airframe.py](airframe.py) lofts the wing skins and open ducts, fits the curved blades into rolled ceramic inlets and builds a lined cockpit under tinted glazing.
- [drives.py](drives.py) builds the paired nacelles, overlapping titanium petals, machined lips, stators and recessed emitters.
- [finish.py](finish.py) registers the vermilion graphics, KASTRA wordmark and 09 racing number on a 2048 px ceramic atlas. Both fins and the [cockpit plate](../cockpits/kastra.py) share the same 09 stencil. Graphite twill, steel and heat-tinted titanium use 512 px maps. The emitter rings read a power ramp from a free corner of the ceramic atlas. The generator stores local contact shading in mesh corner colors and packs occlusion with roughness on export.
- [build_kastra.py](build_kastra.py) assembles the source, saves it and joins export copies by material. The [manifest](asset-manifest.json) records bounds, anchors, budgets and export hashes. See [provenance](provenance.json) for reference images and authorship.

## Rebuild

Run from the game directory with Blender 5.2.3 LTS and Khronos KTX-Software 4.4.2. A production rebuild replaces the blend, PNG maps, manifest and [runtime GLB](../../../public/assets/ships/kastra/kastra.glb). Rebuild the [cockpit](../README.md#pilot-interiors) after the final hull export, including any separate texture compression. Its triangle selection and canopy UVs depend on the exported hull. The cockpit test checks the hull’s SHA-256 digest and verifies that both views share the same geometry.

```sh
blender --background --factory-startup --threads 6 --python-exit-code 1 --python assets/ships/kastra/build_kastra.py -- --toktx /path/to/toktx
blender -b --factory-startup -t 6 --python-exit-code 1 -P assets/ships/cockpits/build.py -- kastra
node --test src/ships/cockpit.test.js
```

For isolated work, use these arguments after `--`. Both modes leave production assets untouched.

- `--preview` writes a scalar-material GLB to `.experiments/kastra-material-preview/`.
- `--study --toktx /path/to/toktx` writes a mapped blend, textures, manifest and compressed GLB to `.experiments/kastra-finish-study/`. Omit `--toktx` for a GLB with lossless PNGs.

Use the [ship comparison workflow](../README.md#visual-improvement-workflow) to inspect the GLB in Three.js. After changing production geometry, [regenerate the contact hulls](../../../src/ships/README.md#collision-hulls) and update the menu still.

## Runtime contract

Local +Z points forward and +Y points up. The runtime owns world pose and attaches propulsion along −Z at the identity-rotation empties `Exhaust_L` and `Exhaust_R`. Their origins remain at (±0.955, 0.448, −3.23) m. `Kastra_Power` drives the aperture and central emitter. `Kastra_Standby` supplies the secondary glow. The GLB embeds all twelve mipmapped UASTC textures and excludes the review studio.
