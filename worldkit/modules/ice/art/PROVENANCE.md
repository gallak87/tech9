# Glasswake scene assets

## Origin and editable sources

The [selected scene reference](scene-reference.png) and [exact prompt](scene-prompt.txt) were generated with built-in imagegen for this level without external artwork. The drawing establishes cobalt comet ravines, fractured pale ice, clear supported crystal spans, real fracture jumps, a luminous calving cavern and violet-green aurora. Reference pixels do not load as nearby scenery.

The current [glasswake-environment-v5.blend](glasswake-environment-v5.blend) contains editable metre-scale prototype meshes. [finish-environment-v5.py](finish-environment-v5.py) exports `../assets/glasswake-environment-v5.glb.gz`: 65,092 source triangles and 2,953,172 uncompressed bytes (1,318,769 gzipped), with no embedded textures. [asset-manifest-v5.json](asset-manifest-v5.json) records the export. CPU geometry/export uses Blender 5.1.1; no GPU render or bake is required.

The rebuild chain requires the original [generate-environment.py](generate-environment.py) scene, [refine-environment.py](refine-environment.py), [author-environment-v3.py](author-environment-v3.py), [finish-environment-v4.py](finish-environment-v4.py), and their input Blender files. Retain these generator dependencies when pruning old runtime exports. No downloaded models or third-party licensing dependencies are involved.

## Image assets

- [aurora-sky-v1.png](../assets/aurora-sky-v1.png): original 1774×887 panorama; [exact prompt](sky-prompt.txt) and [sky provenance](SKY_PROVENANCE.md). The native PNG supplies distant atmosphere and reflections. Consumers handle equirectangular wrapping and texture lifetime.
- [ice-surface-v1.png](../assets/ice-surface-v1.png): original 1254×1254 imagegen glacier tile without reference input; [exact prompt](ice-surface-prompt.txt). The native PNG supplies triplanar colour, approximated roughness/relief, frost crust and a restrained transparent-deck veil. These are authored material approximations rather than scanned PBR measurements.

## Runtime construction

Worldkit owns the prototype geometry, generated textures and material recipes. The kit supplies stratified cliffs, vaults, fractured crevice walls, a mineral inclusion, crystal arches, landing shelves, dock hardware and layered calving pieces. Consolidation preserves separate hardware and lights. Seeded seracs, hanging ice and mineral forms share the same vertex roles and surface tile. The weather package supplies the procedural snow release.

Vector Nova uses this kit for Glasswake, Glasswake Fracture and the editor. The game places the formations, checks supports and clearance, lights the caverns and animates the two collapses. The original ice crack and snow rush synthesis stays in the game.
