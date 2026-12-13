# Vesper Forest passage clearance

The game exports a swept route cutter and checks the finished passage against
the road and camera corridor. Worldkit owns the [tree model, editable source,
bark and build recipe](../../../../../worldkit/modules/living-forest/art/ancient-oak/README.md).
The [night sky provenance](../../../../../worldkit/modules/living-forest/assets/sky-provenance.json)
also lives with the reusable forest art.

## Rebuild

From `games/vector-nova`, using Node 22:

```sh
node assets/levels/vesper-forest/export-tree-clearance.mjs
forest=../../worldkit/modules/living-forest
oak=$forest/art/ancient-oak
blender --background --factory-startup \
  --python "$oak/build_ancient_oak.py" -- \
  --passage .experiments/giant-rebuild/clearance.json \
  --output "$oak/ancient-oak-v1"
BLENDER_USER_RESOURCES=/path/to/isolated-sapling-profile \
  blender --background --factory-startup \
  --python "$oak/build_canopy.py" -- \
  --blend "$oak/ancient-oak-v1.blend"
blender --background --factory-startup \
  --python "$oak/build_old_growth.py" -- "$oak/ancient-oak-v1.blend"
mv "$oak/ancient-oak-v1.glb" "$forest/assets/ancient-oak-v1.glb"
```

The canopy step needs Sapling Tree Gen 1.0.0. Installation and attribution are in
the [Worldkit Sapling guide](../../../../../worldkit/modules/living-forest/art/sapling/README.md).
The [old growth finish](../../../../../worldkit/modules/living-forest/art/ancient-oak/README.md#old-growth-finish)
can run directly on the finished scene for crown changes.
The clearance JSON is deterministic build input regenerated from the current
route and terrain, and stays ignored. No local absolute source path is required
to rebuild the asset.

Review the wood with leaves hidden before judging the full canopy. Check the
actual retained bark, heartwood, twigs and moving foliage against the entire
road/camera corridor after rebuilding, then refresh the circuit's menu preview.
