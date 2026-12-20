# Vesper Forest sources

The circuit builds the oak in Three.js at level load. The editable source is in [environment](../../../src/levels/vesper-forest/environment/). No Blender export is required for the hollow.

- [oak-shell.js](../../../src/levels/vesper-forest/environment/oak-shell.js) cuts the entrance and exit from samples of the route, then closes both skins around each opening.
- [oak-growth.js](../../../src/levels/vesper-forest/environment/oak-growth.js) and [heartwood.js](../../../src/levels/vesper-forest/environment/heartwood.js) attach roots, forks and wall trees. Check actual transformed geometry against the driving and camera corridor when changing the road or plantings.
- [lake.js](../../../src/levels/vesper-forest/environment/lake.js) supplies the shoreline, tree sites and water mesh. Collision uses that mesh. [rain-lake.js](../../../src/levels/vesper-forest/environment/rain-lake.js) applies Worldkit Water and ocean normals. The river uses the shared river layer. Keep the spill lip attached to the moving limb and the landing visible from both driving cameras.

The [Living Forest module](../../../../../worldkit/modules/living-forest/README.md) owns the Sapling meshes, foliage, bark, height map and sky. The level relights the panorama and places the vegetation. The ledges and terrain use the CC0 granite scan from [Worldkit landscape](../../../../../worldkit/modules/landscape/assets/runtime/ASSETS.md). See the [asset manifest](../../../docs/ASSET_MANIFEST.json) for sources and rights.

The [understory extractor](extract-understory.mjs) keeps Grass Medium 01 Tall B and Fern 02 A and D from Worldkit’s `forest-kit.glb`. It simplifies the meshes while protecting the root and outline, then packs the original masked color and normal maps once per species. From the game directory on Node 22, run `node assets/levels/vesper-forest/extract-understory.mjs` to regenerate [the runtime asset](../../../public/assets/levels/vesper-forest/understory.glb.gz). Add `--check` to compare the uncompressed GLB against the export.

Run `node --test src/levels/vesper-forest/environment/*.test.js` for clearance, terrain contact, the spill sequence and disposal. Refresh the circuit still after a visual change using the [preview workflow](../../../ARCHITECTURE.md#circuit-preview-refresh).
