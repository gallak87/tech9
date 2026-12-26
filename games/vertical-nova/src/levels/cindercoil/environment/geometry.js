import * as T from 'three';

import {
  colorCalderaTerrain,
  terrainNoise,
} from '@worldkit/environment/volcanic';

export function disposeOwned(group, extraGroups = [], extraMaterials = []) {
  const geometries = new Set();
  const materials = new Set(extraMaterials);
  const textures = new Set();
  for (const root of [group, ...extraGroups])
    root?.traverse((node) => {
      if (node.isInstancedMesh) node.dispose();
      if (node.geometry) geometries.add(node.geometry);
      for (const material of [node.material].flat().filter(Boolean))
        materials.add(material);
    });
  for (const material of materials) {
    for (const [key, value] of Object.entries(material))
      if (value?.isTexture && key !== 'envMap') textures.add(value);
    material.dispose();
  }
  for (const geometry of geometries) geometry.dispose();
  for (const texture of textures) texture.dispose();
  group.clear();
}

// A single survey supplies the rendered slopes, support footings and launch
// collision. Index nearby ribbon samples once rather than scanning the lap at
// every terrain vertex. The lake bottom is below the lowest return shelf.
const surveys = new WeakMap();
export const LOW_WATER = -394;

export function createCalderaHeight(track) {
  if (surveys.has(track)) return surveys.get(track);
  const center = track.bounds.getCenter(new T.Vector3());
  const size = track.bounds.getSize(new T.Vector3());
  const [bx, , bz] = track.landmarks.basin.center;
  const { radius } = track.landmarks.basin;
  const { position, direction } = track.landmarks.rupture;
  const bins = new Map();
  const key = (x, z) => x * 65536 + z;
  for (let s = 0; s < track.length; s += 12) {
    const p = track.sample(s).position;
    for (let i = Math.floor((p.x - 300) / 100); i <= (p.x + 300) / 100; i++)
      for (let j = Math.floor((p.z - 300) / 100); j <= (p.z + 300) / 100; j++) {
        const id = key(i, j);
        if (!bins.has(id)) bins.set(id, []);
        bins.get(id).push(p);
      }
  }
  const vent = new T.Vector3()
    .fromArray(track.landmarks.launch.takeoff)
    .lerp(new T.Vector3().fromArray(track.landmarks.launch.landing), 0.52);
  const heightAt = (x, z) => {
    const broad = terrainNoise(x * 0.0027 + 6, z * 0.0027 - 9);
    const flank = terrainNoise(x * 0.008 - broad, z * 0.008 + broad);
    const seam = terrainNoise(x * 0.029, z * 0.029);
    const rim = Math.hypot(
      (x - center.x) / (size.x / 2 + 130),
      (z - center.z) / (size.z / 2 + 130),
    );
    const outside = T.MathUtils.smoothstep(rim + 0.34 * broad, 1.04, 1.75);
    // Slabs weather in beds. Use broad fields for the skyline and narrow
    // steps for the broken strata alongside the descending road.
    let y =
      -215 +
      broad * 285 +
      (flank - 0.5) * 97 +
      outside * (73 + 236 * broad + flank * 112);
    const layer = (y + 8 * seam) / 39;
    const bed = Math.floor(layer);
    y =
      y * 0.48 +
      (bed + T.MathUtils.smoothstep(layer - bed, 0.58, 0.93)) * 39 * 0.52 +
      (seam - 0.5) * (14 + 23 * outside);
    const lip = Math.hypot(x - bx, z - bz) / radius;
    const dx = x - position[0],
      dz = z - position[2];
    const foot = Math.hypot(
      (dx * direction[2] - dz * direction[0]) / 320,
      (dx * direction[0] + dz * direction[2] - 98) / 170,
    );
    const bowl = Math.hypot(x + 811, z - 111);
    const pool = Math.min(lip * 0.69, foot * 0.86);
    // Open the western flank towards the hollow furnace. Under the roll
    // the pilot looks out across the lava floor and up through the supports.
    // Keep the bed below the furnace pool, with occasional high ledges.
    // The launch cut beyond the south rim has its own terrain survey.
    y = T.MathUtils.lerp(
      -386 + 24 * seam + flank * 15,
      y,
      Math.max(
        1 - T.MathUtils.smoothstep(z, -285, -145),
        T.MathUtils.smoothstep(bowl + broad * 110, 535, 850),
      ),
    );
    y = T.MathUtils.lerp(
      LOW_WATER - 12 + 12 * (seam - 0.5),
      y,
      T.MathUtils.smoothstep(pool + 0.12 * flank, 0.81, 1.32),
    );
    const samples = bins.get(key(Math.floor(x / 100), Math.floor(z / 100)));
    if (samples) {
      let roof = Infinity;
      for (const p of samples) {
        const d2 = (x - p.x) ** 2 + (z - p.z) ** 2;
        if (d2 > 90000) continue;
        const d = Math.max(0, Math.sqrt(d2) - 48);
        roof = Math.min(roof, p.y - 68 + 0.34 * d + 0.012 * d * d);
      }
      y = Math.min(y, roof + 20 * (flank - 0.5) + 9 * (seam - 0.5));
    }
    const r = Math.hypot(x - vent.x, z - vent.z);
    return T.MathUtils.lerp(
      vent.y - 152 + 5 * flank,
      y,
      T.MathUtils.smoothstep(r, 38, 107),
    );
  };
  surveys.set(track, heightAt);
  return heightAt;
}

export function createCalderaTerrainGeometry(
  track,
  heightAt = createCalderaHeight(track),
) {
  const center = track.bounds.getCenter(new T.Vector3());
  const size = track.bounds.getSize(new T.Vector3());
  const geometry = new T.PlaneGeometry(
    size.x + 1700,
    size.z + 1700,
    242,
    242,
  ).rotateX(-Math.PI / 2);
  const positions = geometry.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i) + center.x,
      z = positions.getZ(i) + center.z;
    positions.setXYZ(i, x, heightAt(x, z), z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function createCalderaTerrain(track, material, heightAt) {
  const geometry = createCalderaTerrainGeometry(track, heightAt);
  colorCalderaTerrain(geometry);
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Cindercoil / weathered caldera, scoria slopes and ash shelves';
  mesh.receiveShadow = true;
  return mesh;
}
