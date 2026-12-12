# Weather

Composable Three.js rain, persistent wetness, settled snow, snowfall and shared wind. The forest baseline is the complete working example: `baselines/web-3d-world/src/world/ForestWeather.js` chooses participants and applies condition state to its own sky, lights, fog and interface. Consume through `@worldkit/environment/weather`. Requires Three.js r186, WebGL2, metres and +Y up. No external assets or network requests; particle shapes, surface variation and ambience are authored in the source files.

```js
import { createWeather, WEATHER_PRESETS } from '@worldkit/environment/weather';

const weather = createWeather({
  targets: [
    { material: groundMaterial, ground: true },
    { material: rockMaterial },
    { material: plantMaterial, foliage: true, wind: 0.65, snow: 0.75 },
  ],
  surfaceBounds: { minX: -80, maxX: 80, minZ: -80, maxZ: 80 },
  sampleSurface(x, z) {
    // Your query, including the height of any overhead shelter.
    return {
      position: [x, groundHeight(x, z), z],
      normal: [0, 1, 0],
      exposure: 1,
      coverHeight: groundHeight(x, z),
      snowRetention: 1,
      puddle: 0.6,
    };
  },
  settings: { ...WEATHER_PRESETS.drizzle, muted: true },
});
await app.register(weather); // calls init(context), then configure(settings)
weather.configure({ rain: 0 }); // ground remains wet and dries over time
weather.configure({ snow: 0.8, snowfall: 0, wind: 0.5 });
// app's existing frame loop calls weather.update(dt, elapsed).
// Read weather.condition to coordinate application-owned lights, fog and sky.
// From an explicit sound-button click:
await weather.unlockAudio();
weather.configure({ muted: false });
// At teardown: app.unregister('weather'), which calls dispose().
```

`init` needs `{scene, camera, bounds}`. Bounds may be supplied as `surfaceBounds` instead. No renderer or second frame loop is created. Use a fresh layer for each activation. Dispose before disposing participating materials. Weather preserves existing `onBeforeCompile` and program keys, and restores its own hooks without overwriting a later owner. Material targets must be unique in meaning: a material shared between two objects receives the same weather policy. Clone it if those objects need different policies. Standard, physical and Lambert materials are supported, with optional `ground`, `foliage` and 0–1 `snow`, `wet`, `wind`, `depth` response scales. `depth` scales geometric snow lift separately from coverage; set it to zero for small debris that should be buried by terrain snow. Wind bends above local Y=0; use plant geometry rooted at its base. Normals account for nonuniform instance scaling. Surface hooks compose terrain textures, wetness and snow without replacing original material maps.

Upright +Y pine impostors use `{material: basicMaterial, snowMask, depth:0, wind:0}`. `snowMask` is a linear texture aligned with the diffuse map UVs; red encodes upward-facing snow coverage as `smoothstep(.23,.8,normalY)`. The landscape module bakes it from the same pine geometry/views as its color atlas. This provides prefiltered per-branch snow coverage and shared seasonal/wet tint without a second wind oscillator or weather-time atlas rebakes. These cards must remain upright (Y rotation and uniform scale); their baked illumination and approximate receiving position cannot reproduce arbitrary relighting or exact close-up geometry. Weather borrows this texture and does not dispose it. Basic materials without this explicit atlas contract remain unsupported.

`configure(patch)` or `configure({weather: patch})` accepts independently adjustable 0–1 `rain`, `snowfall`, `snow`, `wetness`, `wind`, `cloud`, `winter`; heading `windDirection` in degrees (0 toward +X, 90 toward +Z); `transition` seconds (0–30); `dryingTime` seconds (1–3600); and boolean `muted`, `paused`. Unknown app settings are ignored. Presets are `clear`, `drizzle`, `rain`, `winter`, `snowfall`; they intentionally leave the wetness reservoir intact. Explicit wetness values set that reservoir. Snow is artist-controlled accumulation and stays when snowfall stops. `condition` and `stats` return copies. State time is accumulated from clamped dt, so focus changes and long frames cannot fast-forward particles or drying. Mute and pause silence ambience; sound must be unlocked by a user gesture.

Disable unneeded features with `features: {rain:false, snowfall:false, wetness:false, snow:false, wind:false, impacts:false, audio:false}`. Targets may be empty for precipitation-only scenes. Surface data is still needed for receiving surfaces and shelter; without a query, particles have no receiving surface and no impacts spawn.

## Snow release

`createSnowRelease` from `@worldkit/environment/weather` pairs billowing powder
and tumbling ice in two instanced draws. Add `mesh` to a local +Y-up parent.
The emitter runs once per pair with four deterministic samples in [0,1) and
its index. Return a position in metres, velocity in metres per normalized
flight and a delay in [0,1). The two drop distances control downward travel
in metres, with seeded variation. `particleScale` scales particle sizes only.

```js
const spray = createSnowRelease({
  count: 96,
  particleScale: 0.1,
  powderDrop: 14,
  spallDrop: 23,
  sampleEmitter: ([u, v, w, t]) => ({
    position: [12 * (u - 0.5), v, 0],
    velocity: [0, 0, 2 + w],
    delay: t * 0.2,
  }),
});
ledge.add(spray.mesh);
spray.update(phase, lowQuality ? 36 : 96);
```

Supply absolute phase from 0 to 1 for seeking, pause and replay. The optional
visible count selects a stable prefix of the allocation. Keep the spray clear
of gameplay surfaces as there is no collision pass. Call `spray.dispose()` at
teardown or include both draws in the parent's single disposal traversal.

## Anchored foliage wind

`createFoliageWind({maxOffset: 2.4, response: 1})` is an opt-in response to an
existing Weather layer. It reads that layer's `condition.time`, `windX`, `windZ`
and `paused`, including the shared gust field; it creates no second weather
state, clock or frame loop.

```js
import { createFoliageWind } from '@worldkit/environment/weather';
const foliageWind = createFoliageWind({ maxOffset: 2.4 });
for (const mesh of leafMeshes) foliageWind.bind(mesh);
// In the existing frame loop, after weather.update(dt):
foliageWind.update(weather.condition, {
  reducedMotion: settings.reducedMotion,
});
// Dispose before the participating leaf materials/geometries:
foliageWind.dispose();
```

Bindings support baked static and instanced leaf meshes using Standard/Physical,
Lambert or Phong materials. Per-vertex `windAnchor` (vec3), `windWeight` (0–1),
`windGradient` (vec3 gradient of that weight) and `windPhase` (radians shared by a
spray) pin branch bases while the GPU bends tips through slow gusts and subtle
flutter. Sapling exports these as `_WIND_*` custom glTF attributes; its loader
decodes them. Living Forest understory supplies them with
`createLivingForestKit({includeTrees:false, foliageWind:true})`. Other consumers
remain static unless explicitly bound. `transformFoliageWindGeometry` transforms
anchors and inverse-transpose gradients alongside cloned/merged geometry; it
does not move positions itself.

`maxOffset` is a strict world-space displacement bound, independent of giant or
nonuniform instance scales. `response` is clamped by its 0–1 contract; short
sprays also cap their reach to avoid folding over. Consumers must reserve this
margin in route/camera exclusions. Binding expands culling spheres and preserves
the margin through normal instance-bound refreshes; bind again after changing
an object's own transform. Motion adds no meshes or render passes, and makes no
per-leaf CPU updates. Conservative bounds may correctly include an additional
existing shadow-frustum draw near a boundary.

Beauty normals use the analytic deformation differential. Directional/point
shadow materials share the displacement and alpha cutout; normal and depth
override passes retain the same deformed surface. Pause freezes shared weather
time; reduced motion holds the existing static pose. Disposal restores owned
hooks, override policy, shadow bindings and culling wrappers, disposes only
owned shadow materials, and preserves borrowed textures/materials/geometries.

Run `node --test modules/weather/tests/foliage-wind.test.js` for focused checks.
`node modules/weather/tests/foliage-wind.browser.mjs` uses a temporary local Vite
server and hidden muted Chrome to verify visible movement, normal/depth and both
shadow paths, pause/reduced-motion stability and matched-bound draw counts. It
captures no media and removes its temporary files/server/browser afterward.

## Surface and cover contract

`sampleSurface(x,z)` returns a downward receiving hit: `position` and `normal` are three-number arrays; normal is normalized by the module. Return null outside your world. `exposure` (0–1) is the fraction of precipitation reaching that hit below `coverHeight`. A canyon overhang can return ledge/ground position, exposure 0 and its overhead roof height. An open ledge returns exposure 1 and coverHeight equal to its own height. Forest canopy returns fractional throughfall. `snowRetention` controls ground deposition, for example a worn path; `puddle` marks suitable pooling spots, additionally filtered by slope and exposure. Rock/log hits need their own height and normal, not the terrain height beneath them.

The module samples a static 128² exposure/height field at init (configurable 8–256). Dynamic shelter requires a new layer; multiple vertically stacked receiving surfaces are not modeled. Particles end at the cover plane according to exposure and at the receiving plane otherwise. This is an approximation for sloped roofs and canopy, not triangle collision. Impacts are bounded to 160 and puddles to 52 around the viewer, with refresh after travel; rain and snowfall use at most 7,200 and 2,800 GPU instances. World-space wrapping keeps volumes at the viewer after jumps. Puddles are thin physical surfaces that reflect the consumer's Three.js environment map with procedural muddy margins and ripples. They do not capture moving scene objects or simulate water flow.

Winter styling reduces liquid gloss when rain is absent, while preserving the wetness reservoir. Snow is a slope/exposure/noise material layer with at most 6.5 cm of geometric lift; it is not a deep volumetric simulation. Retain bark and rock sidewalls by adjusting target retention. Provide the same thin-depth approximation to your controller's ground query. The forest adapter uses terrain slope, canopy exposure and path retention; differences between its analytic cover and the sampled material field stay within the 6.5 cm maximum. Its rock/log/crown proxies approximate authored geometry and static shadows retain the original vegetation pose. No snow footsteps, branch loading or physical melt is claimed.

`src/` is also the editable source for all procedural visual/audio assets. See `NOTICE.md`. Run focused tests from `_tech9`: `./run exec -- node --test modules/weather/tests/*.test.js`.

For a minimal running scene with a solid overhead shelter, launch from `_tech9`:

```sh
./run exec -- vite --host 127.0.0.1 --strictPort --port 4500
# Open /modules/weather/examples/
```

`examples/main.js` is a complete scene integration with explicit roof exposure and four preset buttons. It uses the framework's installed Three.js dependency and no forest assets.

`./run run verify:weather` exercises the example's preset buttons, pointer orbit and shader rendering with Playwright on port 4500. Captures and its report are written to framework `.artifacts/weather/example/`. Set `SCENE_PORT` for another port, `CHROMIUM_PATH` for a browser executable, or `HEADED=1` for a visible browser. Install the matching browser with `./run exec -- playwright install chromium` if needed.
