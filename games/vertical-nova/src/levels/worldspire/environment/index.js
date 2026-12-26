import { createVanes } from './vanes.js';
import { mineralGeometries } from './root-crown.js';
import { mineralLayout } from './mineral-layout.js';
import { addFaultLight, shaftDust } from './fault-light.js';
import { createSaltFlat } from './salt-flat.js';
import { finishVeinedObsidian } from '@worldkit/environment/landscape';
import { createHorizon } from './horizon.js';
import * as T from 'three';
import { assetURL } from '../../../assets/url.js';
import { batchStaticWorld } from '../../../renderer/static-batches.js';
import { createAwakening } from './awakening.js';
import { createWorldspireClouds } from './clouds.js';
import { finishSpireLighting } from './lighting.js';
function release(group, borrowed = new Set()) {
  const gs = new Set(),
    ms = new Set(),
    ts = new Set();
  group.traverse((o) => {
    if (o.isBatchedMesh) o.dispose();
    else {
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry) gs.add(o.geometry);
    }
    for (const m of [o.material].flat().filter(Boolean)) {
      ms.add(m);
      for (const v of Object.values(m))
        if (v?.isTexture && !borrowed.has(v)) ts.add(v);
    }
  });
  gs.forEach((g) => g.dispose());
  ms.forEach((m) => m.dispose());
  ts.forEach((t) => t.dispose());
  group.clear();
}
export async function createWorldspireEnvironment({
  track,
  shape = false,
  proximity = true,
  view,
  settings,
  loadTexture = (u) => new T.TextureLoader().loadAsync(u),
}) {
  const group = new T.Group();
  group.name = 'Worldspire / the monolith and its mineral heart';
  if (shape) return { group, dispose: () => group.clear() };
  const loaded = await Promise.allSettled([
    loadTexture(assetURL('assets/levels/worldspire/mineral-v2.png')),
    loadTexture(assetURL('assets/levels/worldspire/fractured-obsidian-v1.png')),
  ]);
  if (loaded.some((r) => r.status === 'rejected')) {
    for (const value of new Set(
      loaded.filter((r) => r.status === 'fulfilled').map((r) => r.value),
    )) {
      value.dispose();
    }
    const failed = loaded.findIndex((result) => result.status === 'rejected');
    const asset = ['mineral texture', 'mineral grain'][failed];
    // ImageLoader rejects with a DOM event, which has no message for the UI.
    throw new Error(
      `The Worldspire ${asset} could not load. Reload to try again.`,
      {
        cause: loaded[failed].reason,
      },
    );
  }
  const root = new T.Group(),
    texture = loaded[0].value,
    substrate = loaded[1].value;
  substrate.colorSpace = T.SRGBColorSpace;
  substrate.wrapS = substrate.wrapT = T.RepeatWrapping;
  substrate.anisotropy = Math.min(
    8,
    view?.renderer?.capabilities.getMaxAnisotropy() ?? 1,
  );
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.anisotropy = 8;
  const materials = new Map();
  mineralGeometries(track, (name, geometry, kind) => {
    if (!materials.has(kind)) {
      const m = new T.MeshStandardMaterial({
        name: 'Worldspire / ' + kind,
        vertexColors: true,
      });
      finishVeinedObsidian(m, substrate, texture, { jade: kind === 'jade' });
      if (kind !== 'jade') addFaultLight(m, kind === 'blades');
      materials.set(kind, m);
    }
    geometry.computeVertexNormals();
    const mesh = new T.Mesh(geometry, materials.get(kind));
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  });
  if (proximity) root.add(createVanes(track));
  batchStaticWorld(root, { cellSize: 720 });
  group.add(root, createHorizon(track), createSaltFlat(track, texture));
  view?.registerStaticShadowCasters?.(root);
  const awakening = createAwakening(track, texture);
  const silt = shaftDust(track);
  group.add(awakening.group, silt.dust);
  finishSpireLighting(group);
  group.userData.awakeningOverride = null;
  // A few nearest steady practical lights reveal the actual cavity walls.
  const lights = Array.from({ length: 4 }, () => {
    const l = new T.PointLight('#98d8c8', 0, 430, 2);
    group.add(l);
    return l;
  });
  const fixtures = mineralLayout(track).fixtures.map((fixture) => ({
    ...fixture,
    // Pull the practical away from the authored seam plane so the adjacent
    // mineral faces receive a broad wash instead of a small specular hotspot.
    position: new T.Vector3(...fixture.position).addScaledVector(
      new T.Vector3(...fixture.normal),
      32,
    ),
    radius: 680,
  }));
  const clouds = createWorldspireClouds({
    track,
    camera: view?.camera,
    settings,
  });
  group.add(clouds.group);
  const detachClouds = view?.attachWorldPass?.(clouds.pass);
  const borrowedTextures = new Set();
  let disposed = false;
  return {
    group,
    setReflection(probe) {
      borrowedTextures.add(probe);
      root.traverse((o) => {
        for (const material of [o.material].flat().filter(Boolean)) {
          material.envMap = probe;
          material.needsUpdate = true;
        }
      });
    },
    update(frame = {}) {
      const { camera } = frame;
      clouds.update(frame);
      silt.update(frame);
      awakening.update({
        ...frame,
        override: group.userData.awakeningOverride,
      });
      if (!camera) return;
      const near = fixtures
        .map((f) => ({
          ...f,
          d: f.position.distanceToSquared(camera.position),
        }))
        .sort((a, b) => a.d - b.d)
        .slice(0, lights.length);
      lights.forEach((l, i) => {
        const f = near[i];
        const radius = f?.radius ?? 430;
        // Fade the fixed light pool beyond its physical reach instead of popping
        // a wall wash on when the camera crosses a hard distance threshold.
        l.intensity = f
          ? f.intensity *
            (1 - T.MathUtils.smoothstep(f.d, radius ** 2, (radius + 240) ** 2))
          : 0;
        if (f) {
          l.position.copy(f.position);
          l.color.set(f.color);
          l.distance = f.radius ?? 430;
        }
      });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      detachClouds?.();
      clouds.dispose();
      release(group, borrowedTextures);
    },
  };
}
