import { createAshColumn, createFountains } from './fountains.js';
import * as T from 'three';
import {
  createBasaltField,
  createEruption,
} from '@worldkit/environment/volcanic';

const up = new T.Vector3(0, 1, 0);
const HIGH_WATER = 55;

// Only the sunken basin moves. The road hangs from the rim on permanent
// supports and is clear even if a pilot parks during the drawdown.
export function lakeHeight(track, time) {
  return T.MathUtils.lerp(
    HIGH_WATER,
    track.landmarks.basin.lakeY,
    T.MathUtils.smootherstep(time, 4.4, 12.7),
  );
}

function addGauge(group, basalt, bottom) {
  const fittings = [];
  const pose = new T.Object3D();
  const white = new T.Color('#f4edd7'),
    black = new T.Color('#302e31'),
    vermilion = new T.Color('#ba4125');
  for (const angle of [2.81, 3.63, 5.72, 1.17]) {
    const facing = new T.Vector3(Math.sin(angle), 0, Math.cos(angle));
    const across = new T.Vector3().crossVectors(up, facing);
    const box = (x, y, depth, w, h, d, color) => {
      pose.position
        .copy(facing)
        .multiplyScalar(depth)
        .addScaledVector(across, x);
      pose.position.y = y;
      pose.rotation.y = angle;
      pose.scale.set(w, h, d);
      pose.updateMatrix();
      fittings.push([pose.matrix.clone(), color]);
    };
    const foot = facing.clone().multiplyScalar(86);
    basalt.column(foot.x, bottom, foot.z, 28, 69 - bottom, 28, 0);
    // The high-water bar stays on the rock. The ten-metre divisions below
    // it appear in succession as the lake sinks past the cliff.
    box(0, (bottom + 98) / 2, 111, 26, 98 - bottom, 23, black);
    for (const x of [-12, 12])
      box(x, (bottom + 98) / 2, 123, 2, 98 - bottom, 3, vermilion);
    for (let i = 0; i < 42; i++) {
      const y = HIGH_WATER - i * 10;
      const major = i % 5 === 0;
      box(major ? 0 : -5, y, 124, major ? 32 : 13, major ? 6 : 2.4, 2.5, white);
      if (major) box(0, y, 108, 36, 7.6, 29, black);
    }
    box(0, HIGH_WATER + 21, 124, 22, 30, 3, white);
    box(0, HIGH_WATER + 21, 126, 12, 20, 2, black);
    box(0, HIGH_WATER + 21, 127.4, 5, 13, 2, white);
  }
  const material = new T.MeshStandardMaterial({
    roughness: 0.64,
    metalness: 0.14,
  });
  const marks = new T.InstancedMesh(
    new T.BoxGeometry(),
    material,
    fittings.length,
  );
  marks.name = 'Cindercoil / ceramic depth gauges';
  fittings.forEach(([matrix, color], i) => {
    marks.setMatrixAt(i, matrix);
    marks.setColorAt(i, color);
  });
  group.add(marks);
}

export function createIsland(track, material) {
  const group = new T.Group();
  group.name = 'Cindercoil / exposed volcanic plug';
  const [x, bottom, z] = track.landmarks.basin.center;
  group.position.set(x, 0, z);
  const field = createBasaltField(746);
  const { random, column } = field;
  // Split crown, successive clinker shelves and smaller toes. Avoid a
  // smooth cylindrical silhouette where the pilot rounds the mountain.
  for (let i = 0; i < 216; i++) {
    const angle = i * 2.39996;
    const radius = 100 * Math.sqrt((i + 1) / 216);
    const dx = Math.sin(angle) * radius,
      dz = Math.cos(angle) * radius;
    const y =
      139 +
      39 * Math.sin(0.074 * dx + 0.06 * dz) +
      24 * random() -
      radius * 0.7 -
      Math.max(0, radius - 78) * 5;
    const w = 11 + 14 * random();
    column(dx, bottom - 22, dz, w, y - bottom + 22, w * 0.91, dx * -0.08);
    if (radius < 75) continue;
    const r = 132 + 34 * random();
    column(
      Math.sin(angle) * r,
      bottom - 22,
      Math.cos(angle) * r,
      w,
      46 + 108 * random(),
      w,
      -dx * 0.11,
      0.12 * random(),
    );
  }
  // A breached weir frames the receding surface; basalt spurs between
  // each outlet give the cascading lip a serrated, grounded edge.
  for (let i = 0; i < 208; i++) {
    const a = i * 2.4;
    const gap = Math.max(0, -Math.cos(a)) ** 2;
    const r = 195 + random() * 15;
    const notch = (Math.sin(a * 13) + 0.54 * Math.cos(a * 21) + 1.55) / 3.1;
    const level = 69 + 16 * Math.sin(5 * a) + random() * 34 - 306 * notch * gap;
    // At the approach angle leave the view of the southern scales open.
    const h =
      gap > 0.35 && Math.sin(a) > -0.52
        ? Math.min(level, -92 + 28 * Math.cos(a * 18))
        : level;
    const width = 6 + random() * 9;
    column(
      Math.sin(a) * r,
      bottom - 16,
      Math.cos(a) * r,
      width,
      h - bottom + 16,
      width,
      3,
      0.04,
    );
    if (gap < 0.25) continue;
    const toe = 213 + random() * 3;
    column(
      Math.sin(a) * toe,
      bottom - 21,
      Math.cos(a) * toe,
      8,
      44 + 175 * random(),
      8,
      -2,
      0.14,
    );
  }
  addGauge(group, field, bottom - 20);
  const mesh = new T.Mesh(field.geometry(), material);
  mesh.name = 'Cindercoil / clinker spires and broken shelves';
  mesh.receiveShadow = true;
  group.add(mesh);
  return group;
}

// The fault opens towards Curtain Reach. Above its crest the same eruption
// is visible from the far side on the climb out of Blackglass Crown.
export function createRuptureSpray(track, time, rockTexture) {
  const { fountain, spatter, ventMaterial, ventRim } = createEruption({
    time,
    rockTexture,
  });
  const group = new T.Group();
  group.name = 'Cindercoil / crown eruption';
  const [x, , z] = track.landmarks.rupture.position;
  group.position.set(x, -44, z);
  fountain.name = 'Cindercoil / fault jets';
  spatter.name = 'Cindercoil / fault incandescent ejecta';
  const jets = createFountains(rockTexture, time, true);
  const cloud = createAshColumn(time);
  group.add(fountain, spatter, ventRim, jets, cloud);
  const pose = new T.Object3D();
  function update(phase, quality) {
    group.visible = phase > 0.005;
    group.scale.y = 0.01 + phase;
    fountain.scale.set(3.5, 2.2, 3.3);
    ventMaterial.emissiveIntensity = 0.85 + phase * 0.52;
    spatter.count = quality === 'low' ? 120 : spatter.instanceMatrix.count;
    for (let i = 0; i < spatter.count; i++) {
      const u = (time.value * (0.137 + 0.023 * (i % 4)) + i * 0.618034) % 1;
      const a = i * 2.4,
        radius = (60 + (i % 13) * 16) * u;
      pose.position.set(
        Math.sin(a) * radius,
        4 * u * (1 - u) * (140 + (i % 19) * 16),
        Math.cos(a) * radius,
      );
      pose.rotation.set(u * 4 + a, a, Math.cos(a) * u);
      const d = 1.3 + (i % 11) ** 2 * 0.036;
      pose.scale.set(d, d * (1 + Math.abs(0.5 - u) * 3), d);
      pose.updateMatrix();
      spatter.setMatrixAt(i, pose.matrix);
    }
    spatter.instanceMatrix.needsUpdate = true;
  }
  return { group, update };
}
