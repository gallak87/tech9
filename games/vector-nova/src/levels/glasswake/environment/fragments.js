import * as T from 'three';
import { variation as random } from './nucleus.js';

const Y = new T.Vector3(0, 1, 0);

// Broken bedding planes in local XZ, wound counterclockwise. The first
// outline has a sheared-off edge at +X. Turn a second casting around to
// reveal the split between the two faces.
const outlines = [
  [
    [-1.04, -0.25],
    [-0.42, -0.85],
    [-0.21, -0.54],
    [0.09, -0.93],
    [0.52, -0.69],
    [0.52, 0.75],
    [-0.22, 0.94],
    [-0.35, 0.37],
    [-0.88, 0.58],
  ],
  [
    [-1.07, -0.33],
    [-0.48, -0.94],
    [-0.09, -0.63],
    [0.87, -0.57],
    [0.98, 0.14],
    [0.47, 0.22],
    [0.28, 0.85],
    [-0.47, 0.74],
    [-0.6, 0.28],
  ],
  [
    [-1.14, 0.06],
    [-0.29, -0.4],
    [-0.23, -0.86],
    [0.71, -0.58],
    [0.91, 0.49],
    [0.29, 0.86],
    [0.07, 0.41],
  ],
];

function fragment(outline, seed) {
  const xyz = [];
  // Shallow chips at the crown, long cantilever over a torn underside.
  const layer = (h, scale, shear, roughness) =>
    outline.map(([x, z], i) => {
      const cut = x === 0.52;
      const noise = random(i * 17 + seed * 223 + h) - 0.5;
      const r = cut ? 1 : scale + noise * roughness;
      return [
        x * r + (cut ? 0 : shear),
        h + x * 0.13 - z * 0.18 + noise * roughness,
        z * r,
      ];
    });
  const levels = [
    layer(-0.8, 0.53, 0.08, 0.4),
    layer(-0.11, 0.96, -0.07, 0.31),
    layer(0.56, 1, 0, 0.19),
    layer(0.74, 0.72, 0.03, 0.33),
  ];
  for (let i = 0; i < outline.length; i++) {
    const j = (i + 1) % outline.length;
    xyz.push(0, -0.93, 0, ...levels[0][i], ...levels[0][j]);
    for (let k = 1; k < levels.length; k++) {
      const lower = levels[k - 1],
        upper = levels[k];
      xyz.push(...lower[i], ...upper[i], ...lower[j]);
      xyz.push(...upper[i], ...upper[j], ...lower[j]);
    }
    xyz.push(0.06, 1.08, 0.17, ...levels[3][j], ...levels[3][i]);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function fragments(track, material) {
  const group = new T.Group(),
    formations = [],
    drifters = [];
  const route = [];
  for (let i = 0; i < track.length; i += 13)
    route.push(track.sample(i).position);
  const temp = new T.Object3D();
  const objects = [[], [], []];
  const geometry = outlines.map(fragment);
  const add = (p, batch, x, y, z, rotation, drift, phase, spin) => {
    // Bound the full tumble about the local origin and the entire orbit.
    const positions = geometry[batch].attributes.position;
    let radius = 0;
    for (let i = 0; i < positions.count; i++)
      radius = Math.max(
        radius,
        (x * positions.getX(i)) ** 2 +
          (y * positions.getY(i)) ** 2 +
          (z * positions.getZ(i)) ** 2,
      );
    const margin = 117 + Math.sqrt(radius) + 2.1 * drift;
    if (route.some((v) => p.distanceToSquared(v) < margin ** 2)) return;
    temp.position.copy(p);
    temp.scale.set(x, y, z);
    temp.rotation.copy(rotation);
    temp.updateMatrix();
    drifters.push({
      batch,
      n: objects[batch].length,
      base: temp.clone(),
      drift,
      phase,
      spin,
    });
    objects[batch].push(temp.matrix.clone());
  };

  const bounds = new T.Box3().setFromPoints(route),
    c = bounds.getCenter(new T.Vector3());
  // A handful of great tilted plates trailing streams of smaller flakes.
  for (let i = 0; i < 240; i++) {
    const s = i * 17 + 5517;
    const a = random(s) * 6.283,
      r = 1530 + random(s + 1) * 2400;
    const p = new T.Vector3(
      c.x + Math.cos(a) * r,
      c.y + random(s + 3) * 1950 - 610,
      c.z + Math.sin(a) * r,
    );
    const main = i % 10 === 0;
    const k = main ? 100 + 117 * random(s + 4) : 7 + 54 * random(s + 4) ** 2;
    const tilt = new T.Euler(random(s + 5), a - 1, random(s + 6) * 2.7 - 1);
    const phase = 6 * random(s + 7);
    add(
      p,
      i % 3,
      k,
      k * (0.2 + random(s + 8) * 0.53),
      k * 0.68,
      tilt,
      main ? 12 : 52,
      phase,
      main ? 0.008 : 0.06,
    );
    if (!main) continue;
    for (let n = 1; n <= 9; n++) {
      const t = s * 37 + n * 3;
      const size = k * (0.025 + 0.35 * random(t) ** 3);
      const q = new T.Vector3(
        0.77 + n * 0.24,
        (random(t + 1) - 0.5) * 0.21 * n,
        (random(t + 2) - 0.5) * 1.6,
      )
        .applyEuler(tilt)
        .multiplyScalar(k)
        .add(p);
      const angle = tilt.clone();
      angle.z += 0.16 * n;
      add(
        q,
        (n % 2) + 1,
        size,
        size * 0.45,
        size * 0.37,
        angle,
        12 + n * 3,
        phase,
        0.024 + n * 0.011,
      );
    }
  }

  for (const [j, jump] of track.jumps.entries()) {
    const f = track.sample(jump.takeoff);
    const a = f.tangent.clone().setY(0).normalize();
    const side = Y.clone().cross(a);
    const heading = Math.atan2(a.x, a.z);
    const place = (along, lateral, height) =>
      f.position
        .clone()
        .addScaledVector(a, along)
        .addScaledVector(side, lateral)
        .addScaledVector(Y, height);

    // Two halves drifting apart over the open side of Breakaway. Keep
    // their cut faces parallel and rake the spray away from the landing.
    if (j === 1) {
      const left = new T.Euler(0, heading, 0.48, 'YXZ');
      const right = new T.Euler(0, heading + Math.PI, -0.48, 'YXZ');
      add(place(504, 269, -125), 0, 94, 48, 79, left, 7, 2, 0);
      add(place(504, 399, -58), 0, 126, 60, 83, right, 7, 2, 0);
    } else {
      add(
        place(440, -302, -99),
        1,
        135,
        61,
        105,
        new T.Euler(-0.36, heading, -0.58, 'YXZ'),
        11,
        4,
        0.012,
      );
    }
    add(
      place(625, j ? -410 : 401, 100),
      2,
      159,
      64,
      95,
      new T.Euler(0.4, heading + 0.24, j ? -0.28 : 0.66, 'YXZ'),
      10,
      j,
      0.01,
    );

    for (let i = 0; i < 150; i++) {
      const s = (j * 200 + i) * 13;
      const plume = i < 76;
      const d = random(s + 2);
      const k = 1.5 + random(s + 3) ** 5 * (plume ? 24 : 45);
      const p = plume
        ? place(
            (j ? 486 : 420) - d * 294,
            (j ? 1 : -1) * (324 + (random(s + 4) - 0.5) * (50 + 230 * d)),
            -88 + 235 * d + (random(s + 5) - 0.5) * (91 + d * 106),
          )
        : place(
            220 + d * 650,
            (i % 2 ? -1 : 1) * (165 + random(s + 4) * 389 + k),
            random(s + 5) * 592 - 398,
          );
      const angle = new T.Euler(
        random(s + 6) - 0.5,
        heading + (plume ? 1.4 : random(s + 7) * 6),
        random(s + 8) * 1.5 + (plume ? 0.1 : -1),
        'YXZ',
      );
      add(
        p,
        plume ? 2 : i % 3,
        k,
        k * (0.19 + random(s + 9) * 0.41),
        k * (plume ? 0.34 : 0.68),
        angle,
        9 + 24 * d,
        plume ? 2 + d : random(s + 1) * 6,
        0.025 + 0.08 * d,
      );
    }
  }
  for (const [i, list] of objects.entries()) {
    const mesh = new T.InstancedMesh(geometry[i], material, list.length);
    mesh.name = 'Glasswake / orbiting fragments ' + i;
    list.forEach((m, k) => mesh.setMatrixAt(k, m));
    mesh.frustumCulled = false;
    formations.push(mesh);
    group.add(mesh);
  }
  return {
    group,
    update(time) {
      for (const { batch, n, base, phase, drift, spin } of drifters) {
        const t = phase + 0.34 * time;
        temp.position.copy(base.position);
        temp.position.x += drift * Math.sin(t);
        temp.position.y += drift * 0.64 * Math.cos(t);
        temp.position.z += drift * 1.7 * Math.cos(t + 0.22);
        temp.rotation.copy(base.rotation);
        temp.rotation.y += spin * time;
        temp.scale.copy(base.scale);
        temp.updateMatrix();
        formations[batch].setMatrixAt(n, temp.matrix);
      }
      for (const mesh of formations) mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const m of formations) {
        m.geometry.dispose();
        m.dispose();
      }
    },
  };
}
