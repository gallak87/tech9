# Volcanic landscapes

Import from `@worldkit/environment/volcanic`. Cindercoil and the Vertical Nova editor use this module. It has no game, track, renderer or clock dependency. The course chooses placements, checks clearance and owns each object it creates. Geometry uses metres, Y up.

## Source kit

Load `calderaKitURL` as a gzip-compressed GLB. The [manifest](art/asset-manifest-v7.json) lists its named modules. The sRGB images are `basaltURL` (wrap on both axes) and `ashSkyURL` (panorama). The tiled `ceramicURLs` contain colour, normal and ARM KTX2 maps. Only colour is sRGB. See [provenance and editable sources](art/PROVENANCE.md).

- Pass `finishVolcanicKit(scene, time, rockTexture)` the parsed scene before instancing. It modifies shared materials once. It also accepts an individual mesh. The clock and texture are borrowed Three.js uniforms of the form `{ value }`.
- Use `createAshSkyMaterial(texture)` on an inward sky sphere. `createVolcanicHighlands({ radius, height, seed, sunDirection, haze, rockTexture })` returns a separate ring of folded rock. Haze is a colour.
- `createVolcanicMaterials({ rockTexture })` returns basalt and lava. Apply `colorCalderaTerrain(geometry)` to a terrain mesh with positions and normals before using basalt. `terrainNoise(x, z)` and `volcanicRandom(seed)` provide deterministic sampling.
- `createBasaltField(seed)` builds a single batch. Call `column(x, baseY, z, radiusX, height, radiusZ, leanX, heat)` on the field, then `geometry()`. Lean and heat default to zero.
- `createLavaPool(radiusX, radiusZ, lava, seed)` returns a mesh. For perched pools parent a `createLavaBank(pool.geometry, basalt, depth)` mesh to it. Depth must exceed 10 m. Drive the lava material’s time and pulse uniforms directly.

## Trackside finishes

`createKilnMaterials({ heat })` returns ceramic panels and structural materials. Map their UVs in metres. The panels also expect a normalized `ceramicPanel` attribute for each 6 × 12 m plate. The optional heat array holds live Vector2 values for a source’s boundary offset and strength. When present, provide a vec4 `heatCoord` per vertex containing signed longitudinal distance outside the source, lateral offset from centre, negative half-width and source index. Pass `shape: true` for neutral survey materials.

`createKilnBeacon()` supplies one 20 m marker as geometry and material. `createLavaFlowMaterial({ time, pulse, speed })` expects UVs in metres and signed `cinderEdge` coordinates. `createKilnWarning()` and `createContactGlow(pulse)` supply the warning and additive heat finishes. The glow uses a signed `spillEdge` attribute.

`createEruption({ time, rockTexture })` returns the fountain, rim, instanced spray and shared vent material. Align the gap along local X. The caller sets fountain scale and spray transforms. `createAshPlume({ time, heated, pulse })` returns geometry and material. Heated plumes need a per-instance `plumeAge` from zero to one. `createAirborneAsh()`, `createVentEmbers()` and `createHeatVeil()` supply the small particle and distortion materials. Advance their time, exposure or eruption uniforms from the host.

Dispose owned geometry, materials and instance buffers once. Keep borrowed textures, reflection probes and uniforms alive until all consumers have released them.
