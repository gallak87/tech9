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

export function createCalderaHeight(track) {
  const center = track.bounds.getCenter(new T.Vector3());
  const route = Array.from(
    { length: Math.ceil(track.length / 10) },
    (_, i) => track.sample(i * 10).position,
  );
  const basin = track.landmarks.basin;
  const rupture = track.landmarks.rupture;
  return (x, z) => {
    const radius = Math.hypot(x - center.x, z - center.z);
    const a = Math.atan2(z - center.z, x - center.x);
    const warp = terrainNoise(x * 0.0023, z * 0.0023) * 180;
    const rim = 676 + 68 * Math.sin(a * 3) + warp;
    // Cut deep saddles through the rim, so the distant peaks remain above
    // the foothills on the approach to the launch and around the Crown.
    const saddle = terrainNoise(
      ((x - center.x) / Math.max(1, radius)) * 3.4 + 5,
      ((z - center.z) / Math.max(1, radius)) * 3.4 - 9,
    );
    const exposure = T.MathUtils.smoothstep(saddle, 0.19, 0.75);
    const radial = T.MathUtils.smoothstep(radius, rim - 230, rim + 390);
    const broad = terrainNoise(x * 0.005, z * 0.005);
    const mid = terrainNoise(x * 0.017 + broad * 2, z * 0.017 - broad);
    const fine = terrainNoise(x * 0.045, z * 0.045);
    let y =
      -49 +
      radial * (85 + exposure * 230 + broad * 120) +
      (mid - 0.5) * (12 + radial * 82) +
      (fine - 0.5) * (5 + radial * 22);
    const mounds = [
      [310, -180, 210, 230],
      [-360, -470, 125, 180],
      [100, 290, 154, 210],
      [-320, 210, 145, 130],
    ];
    for (const [mx, mz, height, width] of mounds) {
      const distance = Math.hypot(x - mx, z - mz) / width;
      y += Math.exp(-distance * distance * 1.8) * height * (0.6 + broad * 0.65);
    }
    // Unequal erosion benches break the continuous rim into stacked shelves.
    const layerHeight = 31 + terrainNoise(x * 0.0018 + 21, z * 0.0018) * 27;
    const layer = (y + broad * 13) / layerHeight;
    const fraction = layer - Math.floor(layer);
    const terraced =
      (Math.floor(layer) + T.MathUtils.smoothstep(fraction, 0.64, 0.96)) *
        layerHeight -
      broad * 13;
    y = T.MathUtils.lerp(
      y,
      terraced,
      0.12 + terrainNoise(x * 0.006 - 40, z * 0.006 + 11) * 0.29,
    );
    const fractureNoise = terrainNoise(x * 0.006 + 2, z * 0.006 - 7);
    const fractured =
      T.MathUtils.smoothstep(fractureNoise, 0.46, 0.5) *
      (1 - T.MathUtils.smoothstep(fractureNoise, 0.51, 0.56));
    y -= fractured * (10 + radial * 30);
    const poolDistance = Math.hypot(
      (x - basin.center[0]) / (basin.radius * 1.6),
      (z - basin.center[2]) / (basin.radius * 1.23),
    );
    const faultX = x - rupture.position[0],
      faultZ = z - rupture.position[2];
    const localX =
      faultX * rupture.direction[2] - faultZ * rupture.direction[0];
    const localZ =
      faultX * rupture.direction[0] + faultZ * rupture.direction[2];
    const plungeDistance = Math.hypot(localX / 380, (localZ - 110) / 255);
    const pool = Math.min(poolDistance, plungeDistance);
    y = T.MathUtils.lerp(
      -49 + (fine - 0.5) * 5,
      y,
      T.MathUtils.smoothstep(pool, 0.78, 1.23),
    );
    for (const point of route) {
      const d = Math.hypot(x - point.x, z - point.z);
      if (d < 240) {
        const shoulder = T.MathUtils.smoothstep(d, 75, 240);
        y = Math.min(
          y,
          point.y - 55 + Math.max(0, d - 35) * 0.38 + shoulder * 150,
        );
      }
    }
    return y;
  };
}

export function createCalderaTerrain(
  track,
  material,
  heightAt = createCalderaHeight(track),
) {
  const center = track.bounds.getCenter(new T.Vector3());
  const geometry = new T.PlaneGeometry(2900, 2900, 232, 232).rotateX(
    -Math.PI / 2,
  );
  const positions = geometry.getAttribute('position');
  for (let i = 0; i < positions.count; i += 1) {
    const x = positions.getX(i) + center.x,
      z = positions.getZ(i) + center.z;
    const y = heightAt(x, z);
    positions.setXYZ(i, x, y, z);
  }
  colorCalderaTerrain(geometry);
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Cindercoil / weathered caldera, scoria slopes and ash shelves';
  mesh.receiveShadow = true;
  return mesh;
}
