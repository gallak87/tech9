import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createWoodGeometry } from '@worldkit/environment/living-forest';
import { spill, spillPhase, spillPoint } from '../spill-phase.js';
import { crownShore } from './lake.js';
import { addRainLake } from './rain-lake.js';
import { randomSource } from './terrain.js';
import {
  fallingMaterial,
  sprayMaterial,
  waterGrain,
} from './spill-materials.js';

const { lerp, smoothstep } = T.MathUtils;
const { sin, cos, PI } = Math;

// Grow a basin from the major limbs with a folded rim. The southern
// depression is plugged by a separate bough that pivots below lake level.
function basin(shore) {
  const xyz = [],
    uv = [],
    colors = [],
    index = [];
  const n = 7;
  shore.forEach(({ x, y, z }, i) => {
    const a = (i * 2 * PI) / (shore.length - 1);
    const rise = 17 + 10 * sin(a * 13) + 6 * sin(a * 24);
    const rim = smoothstep(z, 275, 423);
    const cove = 1 - smoothstep(Math.abs(x - 1287), 30, 95);
    const inset = 0.065 * cove * (1 - smoothstep(z, 467, 538));
    const d = 16 * sin(a * 9) + 8 * cos(a * 17);
    const slope = [
      [0.91, -22],
      [0.975, -3],
      [1, (rise + 9) * rim - 10],
      [1 - inset + 0.004 * rim * (d + 27) * 0.34, (rise + 17) * rim - 13],
      [1 - inset + 0.0016 * rim * (34 + d), -20 - 14 * rim],
      [0.84, -91 - d],
      [0, -154],
    ];
    for (let k = 0; k < n; k++) {
      const [r, h] = slope[k];
      xyz.push(lerp(1080, x, r), y + h, lerp(938, z, r));
      // Follow the measured drop over the lip. An even UV interval per
      // row stretches the grain down the long outer face of the basin.
      const vSpan = [0, 2.9, 5, 6.5, 10.4, 18, 49][k];
      uv.push(
        i * 1.55 + sin(a * 17 + k * 0.6) * 0.22,
        vSpan + 0.2 * cos(a * 16 + k),
      );
      const v = (0.77 + 0.16 * sin(47 * a)) * (k < 5 ? 1 : 0.53);
      colors.push(v * (k === 3 ? 0.64 : 1), v, v * 0.83);
      if (k < n - 1 && i < shore.length - 1) {
        const j = i * n + k;
        index.push(j, j + n, j + 1);
        if (k < n - 2) index.push(j + 1, j + n, j + n + 1);
      }
    }
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function arrayMesh() {
  const positions = [],
    data = [],
    uv = [],
    index = [];
  return {
    grid(cols, rows, point) {
      for (let i = 0; i <= rows; i++)
        for (let j = 0; j <= cols; j++) {
          const k = positions.length / 3;
          const [p, tex, attr] = point(j / cols, i / rows);
          positions.push(...p);
          uv.push(...tex);
          data.push(...attr);
          if (i < rows && j < cols)
            index.push(
              k,
              k + 1,
              k + cols + 1,
              k + cols + 1,
              k + 1,
              k + cols + 2,
            );
        }
    },
    geometry() {
      const geometry = new T.BufferGeometry();
      geometry.setAttribute(
        'position',
        new T.Float32BufferAttribute(positions, 3),
      );
      geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geometry.setAttribute('ribbon', new T.Float32BufferAttribute(data, 4));
      geometry.setIndex(index);
      geometry.computeBoundingSphere();
      geometry.boundingSphere.radius += 92;
      return geometry;
    },
  };
}

function waterfall({ start, end, width, yaw, timed }, sheets, plumes, random) {
  const dx = cos(yaw),
    dz = sin(yaw),
    surge = Number(timed);
  // The main sheet folds along its width. Smaller separated strands peel
  // away at the lip. Each cross section advances at constant time intervals.
  const count = timed ? 22 : 7;
  for (let i = 0; i < count; i++) {
    const seed = random() * 82;
    const w = width * (i ? 0.044 + 0.24 * random() : 1);
    const offset = i ? (width - w) * (random() - 0.5) : 0;
    const scatter = i ? (random() - 0.45) * width * 0.49 : 0;
    sheets.grid(i ? 3 : Math.ceil(w / 3), i ? 29 : 42, (u, t) => {
      const s = offset + (u - 0.5) * w;
      const rib = 3 * sin(0.22 * s + seed) + 2 * sin(0.48 * s);
      const bulge =
        sin(t * PI) * (scatter + rib) * (timed ? 1 : smoothstep(t, 0.07, 0.3));
      const spread = smoothstep(t, 0.02, 0.36);
      // The near edge folds under at the belly of the spill and opens
      // again over the pool, keeping spray clear of the banked approach.
      const taper = 1 - 0.21 * t - (s > 0 ? 0.43 : 0.13) * sin(t * PI);
      const across =
        s *
        (timed
          ? taper
          : Math.min(0.28, 11 / width) + spread * (0.71 + t * 0.5));
      const p = timed
        ? spillPoint(t)
        : [
            lerp(start[0], end[0], t),
            lerp(start[1], end[1] - 2, t * t),
            lerp(start[2], end[2], t),
          ];
      const x = p[0] + dx * across - dz * bulge;
      const z = p[2] + dz * across + dx * bulge;
      const y = p[1] + (timed ? sin(t * PI) * (0.33 * scatter + rib) : 0);
      return [
        [x, y, z],
        [u, t],
        [w, surge, i ? 0.68 : 1, seed],
      ];
    });
  }
  // Flat radial foam stays at the actual contact level. The denser lower
  // billows catch the droplets, then disperse on the ambient clock.
  for (let i = 0; i < (timed ? 88 : 35); i++) {
    const along = (random() - 0.5) * width * (timed ? 0.66 : 0.9);
    const x = end[0] + dx * along + random() * 21 - 10.5;
    const z = end[2] + dz * along + random() * 21 - 10.5;
    const foam = i % 5 === 0;
    const size =
      (timed ? 1.35 : 1) * (foam ? 37 + random() * 29 : 12 + random() * 24);
    const seed = random() * 23;
    plumes.grid(1, 1, (u, v) => [
      [x, end[1] + (foam ? 1.5 : 7), z],
      [u * 2 - 1, v * 2 - 1],
      [size, surge, Number(foam), seed],
    ]);
  }
}

export function addSpill({
  group,
  track,
  kit,
  forestKit,
  batches,
  ancientBark,
  lifetime,
  terrain,
}) {
  const random = randomSource(19298);
  const islands = [
    [758, 982, 61, 126],
    [956, 808, 75, 170],
    [1140, 1345, 44, 115],
    [1302, 823, 73, 147],
    [840, 1431, 60, 164],
    [1030, 525, 95, 174],
  ];
  const shore = crownShore();
  const uniforms = {
    islands: { value: islands.map((p) => new T.Vector4(...p)) },
    grain: { value: lifetime.own(waterGrain()) },
    clock: { value: 0 },
    crest: { value: new T.Vector3() },
    source: { value: new T.Vector3(...spill.source) },
    flow: { value: 0 },
    front: { value: 0 },
    splash: { value: 0 },
  };
  const mesh = (label, geometry, material, water = false) => {
    const node = new T.Mesh(lifetime.own(geometry), material);
    node.name = 'Vesper / ' + label;
    if (water) {
      node.userData.reflectionExclude = node.userData.aoExclude = true;
      node.renderOrder = material.transparent ? 2 : 0;
    } else node.receiveShadow = true;
    group.add(node);
    return node;
  };
  const pieces = [];
  const timber = (points, radii, segments = 24, sides = 16) =>
    createWoodGeometry(points, radii, {
      segments,
      sides,
      fluting: 0.134,
      seed: 43 * random(),
    });
  const merge = (name, parts) => {
    const geometry = mergeGeometries(parts);
    parts.forEach((p) => p.dispose());
    return mesh(name, geometry, ancientBark);
  };

  const configure = addRainLake({ group, lifetime, uniforms });
  pieces.push(
    basin(shore),
    timber(
      [
        [373, 211, 1072],
        [664, 258, 1045],
        [930, 287, 1190],
        [1370, 357, 1241],
        [1573, 381, 1160],
      ],
      [97, 81, 79, 53, 24],
    ),
    timber(
      [
        [319, 219, 881],
        [546, 253, 727],
        [773, 283, 575],
        [1098, 292, 491],
        [1285, 340, 400],
      ],
      [81, 89, 64, 58, 38],
    ),
    timber(
      [
        [656, 241, 1077],
        [876, 270, 914],
        [1100, 270, 728],
        [1478, 349, 737],
        [1646, 388, 824],
      ],
      [81, 102, 92, 59, 27],
    ),
  );
  const buds = [];
  for (let i = 27; i < shore.length - 5; i += 5) {
    const p = shore[i],
      q = shore[i + 4];
    const v = shore[i + 2].clone();
    const h = 2 + random() * 11;
    v.y += h;
    pieces.push(
      timber([p.clone().setY(385), v, q.clone().setY(394)], [17, 11, 6], 9, 9),
    );
    if (i % 10 === 7) {
      const mat = new T.Matrix4().makeRotationY(random() * 6.28);
      mat.scale(new T.Vector3(4, 2.8, 4));
      mat.setPosition(v);
      buds.push(mat);
    }
  }
  // Several narrow crests of bark break through the lake. Keep their roots
  // below the reflected waterline and well outboard of the landing corridor.
  const groves = [];
  for (const [x, z, r, height] of islands) {
    pieces.push(
      timber(
        [
          [x - r, 375, z + 32],
          [x - 12, 401, z],
          [x + r, 374, z - 31],
        ],
        [18, r * 0.44, 18],
        15,
        15,
      ),
    );
    const rootY = 403 + r * 0.18;
    for (let i = 0; i < 7; i++) {
      const a = (2 * PI * i) / 7;
      const step = (scale, h) => [
        x + cos(a) * r * scale,
        h,
        z + sin(a) * r * scale,
      ];
      pieces.push(
        timber(
          [
            step(0.07, rootY + 23),
            step(0.3, rootY - 6),
            step(0.7, 402),
            step(1, 387),
          ],
          [7, 8, 6, 0.5],
          12,
          8,
        ),
      );
      const mat = new T.Matrix4().makeRotationY(random() * PI * 2);
      mat.scale(new T.Vector3(3.8, 2.9, 3.8));
      mat.setPosition(...step(0.63, 404));
      buds.push(mat);
    }
    const form = forestKit.prototypes[3];
    for (const [ox, oz, f] of [
      [0, 0, 1],
      [r * 0.43, -r * 0.16, 0.69],
      [-r * 0.42, r * 0.2, 0.81],
    ]) {
      const angle = random() * PI * 2;
      const matrix = new T.Matrix4().makeRotationY(angle);
      const scale = (height * f) / form.height;
      matrix.scale(new T.Vector3(scale, scale, scale));
      matrix.setPosition(x + ox, 407, z + oz);
      groves.push({ matrix });
    }
  }
  const trees = batches(
    forestKit.prototypes[3].farParts,
    groves,
    'Vesper / Storm islets',
    group,
  );
  for (const tree of trees) tree.castShadow = false;
  // Interlocking roots clasp the exposed side of the basin above the dive.
  // Keep their leading tips inside the wooden lip of the spillway.
  const decorate = (points, matrices = buds) => {
    for (const [x, y, z, s] of points) {
      const m = new T.Matrix4().makeRotationY(random() * 2 * PI);
      m.scale(new T.Vector3(s, s * 0.82, s));
      matrices.push(m.setPosition(x, y, z));
    }
  };
  pieces.push(
    timber(
      [
        [1260, 383, 295],
        [1278, 395, 338],
        [1283, 401, 389],
        [1302, 398, 456],
        [1396, 381, 530],
      ],
      [12, 15, 11, 13, 26],
    ),
    timber(
      [
        [1221, 311, 397],
        [1264, 335, 412],
        [1281, 363, 350],
        [1264, 393, 311],
        [1222, 404, 283],
      ],
      [32, 20, 15, 12, 3],
    ),
    timber(
      [
        [1193, 299, 394],
        [1258, 323, 375],
        [1283, 365, 398],
        [1296, 404, 450],
        [1289, 413, 467],
      ],
      [27, 20, 10, 7, 1],
    ),
    timber(
      [
        [1309, 385, 475],
        [1287, 383, 418],
        [1288, 394, 378],
        [1276, 399, 334],
      ],
      [14, 10, 10, 6],
    ),
  );
  decorate([
    [1273, 402, 322, 3.4],
    [1279, 400, 347, 2.9],
    [1286, 408, 402, 4.6],
    [1296, 406, 444, 2.6],
    [1298, 412, 459, 3.5],
    [1254, 393, 295, 3.8],
    [1287, 382, 382, 4.5],
    [1282, 358, 354, 3.4],
    [1278, 373, 337, 2.7],
    [1284, 364, 408, 3.9],
    [1269, 346, 370, 2.9],
    [1265, 336, 398, 3.8],
  ]);
  // Interleave slipped bark plates and feeder roots beneath the crown
  // stand visible from the bank. Tuck their feet back into the basin.
  for (let i = 37; i < 50; i += 2) {
    const { x, z } = shore[i];
    const drape = 16 + 9 * sin(31 * i);
    pieces.push(
      timber(
        [
          [x - 22, 348, z + 17],
          [x - 5, 374, z - 26],
          [x + 4, 397, z - drape],
          [x + 23, 406, z + 12],
        ],
        [10, 14, 11, 5],
        16,
        11,
      ),
    );
    pieces.push(
      timber(
        [
          [x - 16, 392, z + 5],
          [x - 7, 390, z - 19],
          [x + 16, 375, z - 34],
          [x + 36, 345, z + 22],
        ],
        [4, 8, 6, 3],
        14,
        9,
      ),
    );
    decorate([
      [x + 2, 395, z - drape - 4, 2.7],
      [x - 14, 379, z - 29, 1.6],
    ]);
  }
  merge('Lake forks and rim', pieces);
  const thicket = (parent, matrices) => {
    for (const { geometry, material } of kit.shrubParts) {
      const m = lifetime.own(
        new T.InstancedMesh(geometry, material, matrices.length),
      );
      m.name = 'Vesper / Waterline thickets';
      matrices.forEach((matrix, i) => m.setMatrixAt(i, matrix));
      m.computeBoundingBox();
      m.computeBoundingSphere();
      m.receiveShadow = true;
      parent.add(m);
    }
  };
  thicket(group, buds);

  const pivot = new T.Vector3(1241, 362, 453);
  const limb = merge('Bending spillway limb', [
    timber(
      [
        pivot,
        [1246, 397, 331],
        [1180, 399, 275],
        [1000, 394, 276],
        [957, 441, 327],
      ],
      [39, 38, 28, 32, 7],
    ),
    timber(
      [
        [1151, 396, 278],
        [1055, 424, 266],
        [947, 475, 298],
        [842, 488, 355],
      ],
      [24, 20, 14, 2],
    ),
    timber(
      [
        [1111, 414, 266],
        [1005, 420, 277],
        [921, 402, 284],
        [863, 456, 260],
      ],
      [17, 12, 11, 1],
    ),
    timber(
      [
        [1236, 398, 307],
        [1235, 433, 328],
        [1194, 475, 374],
        [1204, 464, 411],
      ],
      [20, 12, 6, 2],
    ),
  ]);
  limb.geometry.translate(-pivot.x, -pivot.y, -pivot.z);
  limb.position.copy(pivot);
  const tips = [];
  decorate(
    [
      [1203, 465, 410, 4.6],
      [1196, 475, 375, 5.7],
      [1216, 454, 350, 3.8],
      [842, 488, 355, 5.9],
      [871, 484, 333, 4.7],
      [886, 480, 328, 5.4],
      [911, 479, 311, 4.2],
      [863, 456, 260, 5.3],
      [957, 435, 327, 4.8],
    ],
    tips,
  );
  for (const matrix of tips)
    matrix.premultiply(
      new T.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z),
    );
  thicket(limb, tips);
  const [cx, , cz] = track.landmarks.hollow.center;
  const overflow = {
    start: spill.source,
    end: spill.pool,
    width: 223,
    yaw: 0,
    timed: true,
  };
  const springs = [
    { start: [cx, 505, cz], end: [cx + 57, 0, cz + 60], width: 42, yaw: -0.66 },
    {
      start: [cx - 7, 511, cz - 3],
      end: [cx - 64, 0, cz + 37],
      width: 24,
      yaw: 0.84,
    },
    {
      start: [cx + 9, 498, cz - 11],
      end: [cx + 71, 0, cz - 38],
      width: 18,
      yaw: 1.4,
    },
  ];
  const branches = [];
  for (const [x, y, z, w] of [
    [130, 300, 1490, 45],
    [-320, 390, 1280, 60],
    [-25, 560, 905, 47],
  ]) {
    const normal = new T.Vector3(x - cx, 0, z - cz).normalize();
    const lip = new T.Vector3(x, y, z);
    const shelf = lip.clone().addScaledVector(normal, 94);
    shelf.y -= 23;
    const base = new T.Vector3(cx, y - 76, cz).addScaledVector(normal, 536);
    const end = lip.clone().addScaledVector(normal, -82);
    end.y = Math.max(0, terrain.surfaceHeight(end.x, end.z));
    branches.push(timber([base, shelf, lip], [48, 32, 24]));
    const yaw = Math.atan2(normal.z, normal.x) + PI * 0.5;
    springs.push({
      start: lip.toArray(),
      end: end.toArray(),
      width: w,
      yaw,
      timed: false,
    });
  }
  // The camera looks across the outer curve at speed. Feed closer cascades
  // from slots in the fluted wall so water passes the pilot at wing height.
  for (const [x, y, z, w] of [
    [311, 271, 1513, 57],
    [44, 334, 1664, 28],
    [-480, 365, 1402, 57],
    [-491, 446, 1163, 81],
    [-319, 513, 850, 63],
    [48, 592, 765, 44],
    [293, 589, 940, 72],
  ]) {
    const out = new T.Vector3(x - cx, 0, z - cz).normalize();
    const lip = new T.Vector3(x, y, z);
    const foot = lip.clone().addScaledVector(out, -11);
    foot.y = Math.max(0, terrain.surfaceHeight(foot.x, foot.z));
    const anchor = lip.clone().addScaledVector(out, 104);
    anchor.y -= 44;
    branches.push(
      timber(
        [anchor, lip.clone().addScaledVector(out, 31), lip],
        [38, 34, 24],
        16,
      ),
    );
    const yaw = Math.atan2(out.z, out.x) + PI * 0.5;
    const side = new T.Vector3(cos(yaw), 0, sin(yaw));
    const knot = lip.clone().addScaledVector(out, 13);
    branches.push(
      timber(
        [
          knot.clone().addScaledVector(side, -0.58 * w),
          knot.clone().addScaledVector(out, -8),
          knot.clone().addScaledVector(side, 0.58 * w),
        ],
        [6, 16, 8],
        13,
      ),
    );
    springs.push({ start: lip.toArray(), end: foot.toArray(), width: w, yaw });
  }
  merge('Hanging springs', branches);
  const water = lifetime.own(fallingMaterial(uniforms));
  const mist = lifetime.own(sprayMaterial(uniforms));
  const timedMeshes = [];
  for (const falls of [springs, [overflow]]) {
    const timed = falls[0] === overflow;
    const sheets = arrayMesh(),
      plumes = arrayMesh();
    for (const spring of falls)
      waterfall({ timed, ...spring }, sheets, plumes, random);
    if (timed) {
      // Small dispersed plumes and droplets follow the head of the new flow.
      for (let i = 0; i < 647; i++) {
        const puff = i < 66;
        const seed = random() * 51;
        const offset = (random() - 0.5) * 139 - 6;
        const dy = (random() - 0.5) * (puff ? 31 : 77);
        const depth = (random() - 0.5) * 58;
        const size = puff ? 8 + random() * 28 : 0.1 + random() ** 2 * 1.15;
        plumes.grid(1, 1, (u, v) => [
          [
            offset + spill.source[0],
            dy + spill.source[1],
            depth + spill.source[2],
          ],
          [u * 2 - 1, v * 2 - 1],
          [size, 1, puff ? 2 : 3, seed],
        ]);
      }
    }
    const name = timed ? 'Crown spill' : 'Heartwood falls';
    const curtain = mesh(name, sheets.geometry(), water, true);
    const spray = mesh(name + ' • spray', plumes.geometry(), mist, true);
    spray.renderOrder = 3;

    if (timed) {
      timedMeshes.push(curtain, spray);
      curtain.visible = spray.visible = false;
    }
  }

  const metrics = {
    springs: springs.length,
    bend: 0,
    flow: 0,
    front: 0,
    splash: 0,
  };
  return {
    metrics,
    configure,
    update(frame, presentation) {
      const reduced = frame.settings?.reducedMotion;
      const s = (frame.state?.distance ?? 0) % track.length;
      const phase = reduced
        ? { bend: 1, flow: 1, front: 1, splash: 1 }
        : spillPhase(s);
      Object.assign(metrics, phase);
      uniforms.clock.value = reduced ? 0 : presentation.time;
      uniforms.flow.value = phase.flow;
      uniforms.front.value = phase.front;
      uniforms.crest.value.fromArray(spillPoint(phase.front));
      uniforms.splash.value = phase.splash;
      limb.rotation.x = -phase.bend * 0.29;
      timedMeshes[0].visible = phase.flow > 0;
      timedMeshes[1].visible = phase.flow > 0;
    },
  };
}
