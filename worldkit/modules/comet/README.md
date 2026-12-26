# Comet

Use the public `@worldkit/environment/comet` entry. These are original procedural Three.js meshes, textures and shaders by the VERTICAL//NOVA and Worldkit contributors. They derive from the Glasswake Comet course. The package carries the editable JavaScript sources and needs no baked models, image files or other asset packs. The host owns placement, sun direction, elapsed time, scene integration and collision. Use metres, Y up and a unit vector toward the sun.

## Ice and structures

- `createCometNucleus({bounds, sun, deposit, trim, carve, outcrops})` returns indexed geometry. Supply a padded Three.js Box3. The temporary volume samples 22 m cells, so bound it to the region of interest. The function calls `deposit(rock)` to place inclined masses with `rock(center, rx, ry, rz, lean, skew)`. Optional `trim(x, y, z)` returns a lower bound for the signed field before erosion. Positive distances are outside. Then `carve(clear)` can open passages with `clear(center, horizontalRadius, verticalRadius)`. Eroded boundaries are irregular. Check the final triangles for clearance.
- Optional `outcrops` adds faceted formations to the same geometry around a sampled `path` of Vector3 points. `reach` limits the distance from the path. `radius` protects the path and `columnRadius` protects the vertical shafts at `columns` (also Vector3 points). Defaults are 520, 56 and 78 metres respectively. The host chooses spacing and extra safety margins.
- `createCometMineralMap()` generates a repeating texture. `createCometIce(map, sun, fragment = false)` borrows it. The nucleus supplies the scalar attributes `exposure` and `sunlight`. Use the fragment variant for tumbling instances. Dispose the geometry, material and shared texture separately.
- `createCometDeck({width, jumps, currents, laneDashes})` returns caller-owned `deck`, `rail` and `minerals`. Both surfaces need `roadCoord` (distance, signed lateral offset). The deck uses `across` (right vector), the rail uses `rim` (height). Optional jumps specify `takeoff` and `landingStart`. Current lanes specify `start`, `end`, `min` and `max`. Omit either list to omit its markings. The optional dash pattern specifies `offset`, `repeat`, `center` and `length` in metres.

## Moving layers

The sky, fragments and snow each expose a group, an update method and a disposer. Release each owner when removing it from the scene.

- `createCometSky({sun, yaw})` uses degrees measured from −Z toward +X. Call `update({time, phase})` with seconds and normalized progress through the flyby. At phase 0.5 the observer crosses the rings. The sky owns the textures exposed in `ownedTextures`.
- `createCometFragments({material, instances, accept, name})` borrows the material and composes three shard shapes. Provide a Vector3 position and scale, an Euler rotation, and optional batch (0–2), drift, phase and spin per instance. The optional `accept(position, radius)` filters using the full swept radius. Call `update(seconds)` with absolute time.
- `createSolarWind({clock, origin, length, width, height, count})` streams along −X from a YZ rectangle centred at the supplied three-number origin. Add `flow` to the scene, drive the borrowed clock uniform in seconds and call `dispose()` on the owner.
- `createCometSnow()` wraps two snowfall volumes and a drift layer around the camera. `update({eye, time, windX, windZ, intensity, density, stretch})` accepts the world-space eye Vector3, seconds, wind, intensity and density from zero to one, and streak stretch. It returns the active particle count.
- `cometVariation(index)` supplies reproducible variation in [0, 1) without consuming a shared random stream.
