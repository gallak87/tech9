import {
  createLimestoneSpur,
  createFoldedRange,
  cutReservoir,
} from '@worldkit/environment/landscape';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as T from 'three';
import { shatterlineRouteSpace } from './route-space.js';
const hash = (x, z) => {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
const smooth = (t) => t * t * (3 - 2 * t);
const noise = (x, z) => {
  const i = Math.floor(x),
    j = Math.floor(z),
    u = smooth(x - i),
    v = smooth(z - j);
  return T.MathUtils.lerp(
    T.MathUtils.lerp(hash(i, j), hash(i + 1, j), u),
    T.MathUtils.lerp(hash(i, j + 1), hash(i + 1, j + 1), u),
    v,
  );
};
const fbm = (x, z) =>
  noise(x, z) * 0.58 +
  noise(x * 2.07, z * 2.07) * 0.28 +
  noise(x * 4.31, z * 4.31) * 0.14;
const terrainFrames = new WeakMap();
const mountainProfiles = new WeakMap();
// The distant massif has its own drainage and tectonic grain. In particular it
// never samples the local launch ramps, receiving shelves or inversion profile.
function mountainHeight(track, x, z) {
  let profile = mountainProfiles.get(track);
  if (!profile) {
    const start = track.sample(0).position,
      end = track.sample(track.length).position;
    profile = {
      start: start.y,
      end: end.y,
      length: track.spineZAt ? track.spineZAt(track.sourceLength) : 11050,
    };
    mountainProfiles.set(track, profile);
  }
  const progress = T.MathUtils.clamp(z / profile.length, 0, 1);
  const grade = T.MathUtils.lerp(
    profile.start - 330,
    profile.end - 390,
    Math.pow(progress, 1.08),
  );
  const warp = (fbm(x * 0.00023 + 7, z * 0.00026) - 0.5) * 1250;
  const across = x + (z - profile.length * 0.5) * 0.15 + warp;
  const spine = (centre, width, phase, height) => {
    const centreline =
      centre +
      Math.sin(z * 0.00041 + phase) * 650 +
      Math.sin(z * 0.00097 + phase) * 170;
    const ridge = Math.max(0, 1 - Math.abs(across - centreline) / width);
    // Unequal triangular peaks and deep transverse drainage cut the crest.
    const station = z * 0.00047 + phase,
      cell = Math.floor(station),
      t = station - cell;
    const crest = T.MathUtils.lerp(
      0.38 + hash(cell, phase) * 0.82,
      0.38 + hash(cell + 1, phase) * 0.82,
      t,
    );
    const gully = Math.pow(
      Math.max(
        0,
        1 - Math.abs(Math.sin(z * 0.00112 + across * 0.00036 + phase)) * 2.7,
      ),
      2,
    );
    return height * Math.pow(ridge, 1.35) * (crest - gully * 0.38);
  };
  const ranges =
    spine(2800, 2650, 0.9, 1440) +
    spine(-4900, 3000, 3.2, 1150) +
    spine(8400, 3900, 7.1, 1760);
  const fractures =
    (Math.abs(noise(x * 0.00105 + z * 0.00029, z * 0.00134) * 2 - 1) - 0.45) *
    170;
  const channels = Math.pow(
    Math.max(
      0,
      1 -
        Math.abs(
          Math.sin(
            z * 0.0017 +
              x * 0.00051 +
              (noise(x * 0.0004, z * 0.0004) - 0.5) * 1.7,
          ),
        ) *
          3.1,
    ),
    2,
  );
  const rearRise =
    z > profile.length ? Math.min(1, (z - profile.length) / 2200) : 0;
  return (
    grade +
    ranges +
    (fbm(x * 0.00051, z * 0.00062) - 0.5) * 270 +
    fractures -
    channels * 155 +
    rearRise * 380
  );
}
function worldFrame(track, z) {
  let cache = terrainFrames.get(track);
  if (!cache) {
    cache = new Map();
    terrainFrames.set(track, cache);
  }
  const key = Math.round(z * 2) / 2;
  if (!cache.has(key)) {
    const source = track.sourceAtSpineZ
        ? track.sourceAtSpineZ(key)
        : T.MathUtils.clamp(key, 0, track.sourceLength ?? 11050),
      distance = track.distanceAt(source);
    cache.set(key, { source, distance, frame: track.sample(distance) });
  }
  return cache.get(key);
}
/** Continuous authored bedrock height used by visible terrain and foundation roots. */
export function shatterlineGroundHeight(track, x, z) {
  const { source, distance, frame: f } = worldFrame(track, z),
    worldEnd = track.spineZAt ? track.spineZAt(track.sourceLength) : 11050;
  const lateral = x - f.position.x,
    ax = Math.abs(lateral),
    side = Math.sign(lateral);
  const broad = fbm(x * 0.00065, z * 0.00075),
    detail = fbm(x * 0.0041, z * 0.0041);
  if (z < 0)
    return T.MathUtils.lerp(
      f.position.y - 190 - 0.18 * z + (broad - 0.5) * 310,
      mountainHeight(track, x, z),
      T.MathUtils.smoothstep(-z, 0, 1800),
    );
  if (z > worldEnd) {
    const descent =
      track.sample(track.length).position.y - 210 - (z - worldEnd) * 0.024;
    const near =
      descent +
      (broad - 0.5) * 430 +
      (detail - 0.5) * 34 +
      Math.min(450, Math.abs(x) * 0.035);
    // A glacial lake in the lee of the last switchback. Raise the banks
    // before reaching the boundary of the clipped water triangles.
    const outlet = track.sample(track.length).position;
    const dz = z - worldEnd;
    const ridge = T.MathUtils.lerp(
      near,
      mountainHeight(track, x, z),
      T.MathUtils.smoothstep(dz, 0, 2050),
    );
    const valley = Math.hypot((x - outlet.x + 620) / 3300, (dz - 2960) / 2770);
    const bed =
      -220 + (broad - 0.5) * 260 + (detail - 0.5) * 29 + valley * valley * 126;
    const shore = Math.max(
      1 - T.MathUtils.smoothstep(dz, 300, 1000),
      T.MathUtils.smoothstep(valley, 0.84, 1.21),
    );
    return T.MathUtils.lerp(bed, Math.max(ridge, -45), shore);
  }
  let y = f.position.y - 210;
  if (ax > 62) {
    const blend = T.MathUtils.smoothstep(ax, 62, 600);
    // The reachable ravine is fixed. The independent massif takes over only
    // beyond600m, so earlier corridor/contact verification remains applicable.
    const mountain =
      f.position.y -
      90 +
      (side > 0 ? Math.min(720, ax * 0.13) : -Math.min(800, ax * 0.17));
    y = T.MathUtils.lerp(
      f.position.y - 200,
      mountain - 150 + (broad - 0.5) * 245 + (detail - 0.5) * 32,
      blend,
    );
  }
  const severance =
    Math.exp(-(((source - 1990) / 370) ** 4)) * Math.exp(-((ax / 1200) ** 2));
  const crown =
    Math.exp(-(((source - 4645) / 650) ** 4)) * Math.exp(-((ax / 1700) ** 2));
  y -= severance * 590 + crown * 390;
  for (const section of track.descents ?? []) {
    if (distance < section.start - 100 || distance > section.end + 100)
      continue;
    const enter = T.MathUtils.smoothstep(
        distance,
        section.start - 100,
        section.start + 120,
      ),
      leave =
        1 -
        T.MathUtils.smoothstep(distance, section.end - 120, section.end + 100);
    y -=
      enter *
      leave *
      (section.kind === 'inversion'
        ? 450
        : section.kind === 'corkscrew'
          ? 260
          : 150) *
      Math.exp(-((ax / 850) ** 2));
  }
  if (source > 8700) {
    const blend = T.MathUtils.smoothstep(source, 8700, 9630),
      finishY = track.sample(track.finishDistance).position.y;
    const basin =
      finishY -
      160 +
      (10420 - source) * 0.13 +
      (broad - 0.5) * 100 +
      (detail - 0.5) * 16;
    y = T.MathUtils.lerp(
      y,
      ax < 62 ? Math.min(basin, f.position.y - 200) : basin,
      blend,
    );
  }
  if (ax > 620)
    y = T.MathUtils.lerp(
      y,
      mountainHeight(track, x, z),
      T.MathUtils.smoothstep(ax, 620, 2600),
    );
  // Across the transverse switchbacks one physical ravine supports three
  // different road elevations. Keep the geological dip in world metres,
  // independent of the compressed address spine through those switchbacks.
  const fold =
    T.MathUtils.smoothstep(z, 14200, 16000) *
    (1 - T.MathUtils.smoothstep(z, 17800, 19000)) *
    (1 - T.MathUtils.smoothstep(Math.abs(x - 3100), 2200, 4100));
  if (fold > 0) {
    const valley =
      2260 -
      0.61 * (z - 16500) +
      0.17 * (x - 3000) +
      (broad - 0.5) * 815 +
      (detail - 0.5) * 88;
    y = T.MathUtils.lerp(y, valley, fold);
  }
  return shatterlineRouteSpace(track).excavate(
    x,
    z,
    ax < 62 ? Math.min(y, f.position.y - 195) : y,
  );
}
const terrainLayouts = new WeakMap();
function terrainLayout(track, collision) {
  let layouts = terrainLayouts.get(track);
  if (!layouts) {
    layouts = new Map();
    terrainLayouts.set(track, layouts);
  }
  if (layouts.has(collision)) return layouts.get(collision);
  const offsets = [
    -7200, -5600, -4400, -3350, -2540, -1860, -1280, -850, -550, -330, -180,
    -100, -62, -28, 0, 28, 62, 100, 180, 330, 550, 850, 1280, 1860, 2540, 3350,
    4400, 5600, 7200,
  ];
  if (!collision) {
    // Similar physical cell sizes retain transverse gullies instead of turning
    // the entire far valley into a few kilometer-wide ruled strips.
    const outer = [];
    for (let x = 850; x < 18000; x += x < 6500 ? 180 : 310) outer.push(x);
    outer.push(18000);
    offsets.splice(
      0,
      offsets.length,
      ...outer.toReversed().map((x) => -x),
      ...offsets.filter((x) => Math.abs(x) < 850),
      ...outer,
    );
  }
  const rows = [];
  const count = Math.ceil(track.length / 36);
  if (!collision)
    for (let z = -4000; z < 0; z += 160)
      rows.push({ position: new T.Vector3(track.sample(0).position.x, 0, z) });
  for (let i = 0; i <= count; i++) {
    const distance = (i / count) * track.length,
      frame = track.sample(distance);
    frame.position.z = track.spineZAt(track.sourceAt(distance));
    rows.push(frame);
  }
  const worldEnd = track.spineZAt ? track.spineZAt(track.sourceLength) : 11050;
  if (!collision)
    for (let z = worldEnd + 160; z <= worldEnd + 15000; z += 160)
      rows.push({
        position: new T.Vector3(track.sample(track.length).position.x, 0, z),
      });
  const layout = { rows, offsets, vertices: new Map() };
  layouts.set(collision, layout);
  return layout;
}

// Debris attaches to the same finite triangles that are rendered, including
// their Float32 packing. The analytic mountain alone can differ on broad cells.
export function shatterlineTerrainSurface(track, x, z) {
  const { rows, offsets, vertices } = terrainLayout(track, false);
  const cellAt = (array, value, read = (v) => v) => {
    let low = 0,
      high = array.length - 1;
    while (low + 1 < high) {
      const mid = (low + high) >> 1;
      if (read(array[mid]) <= value) low = mid;
      else high = mid;
    }
    return low;
  };
  const row = cellAt(rows, z, (f) => f.position.z);
  const before = rows[row].position,
    after = rows[row + 1].position;
  const mix = T.MathUtils.clamp((z - before.z) / (after.z - before.z), 0, 1);
  const column = cellAt(offsets, x - T.MathUtils.lerp(before.x, after.x, mix));
  const vertex = (r, c) => {
    const key = r * offsets.length + c;
    if (!vertices.has(key)) {
      const f = rows[r],
        px = f.position.x + offsets[c],
        pz = f.position.z;
      vertices.set(
        key,
        new T.Vector3(
          Math.fround(px),
          Math.fround(shatterlineGroundHeight(track, px, pz)),
          Math.fround(pz),
        ),
      );
    }
    return vertices.get(key);
  };
  const a = vertex(row, column),
    b = vertex(row, column + 1),
    c = vertex(row + 1, column),
    d = vertex(row + 1, column + 1);
  for (const [p, q, r] of [
    [a, c, b],
    [b, c, d],
  ]) {
    const divisor = (q.z - r.z) * (p.x - r.x) + (r.x - q.x) * (p.z - r.z);
    const u = ((q.z - r.z) * (x - r.x) + (r.x - q.x) * (z - r.z)) / divisor;
    const v = ((r.z - p.z) * (x - r.x) + (p.x - r.x) * (z - r.z)) / divisor;
    const w = 1 - u - v;
    if (Math.min(u, v, w) < -1e-5) continue;
    return {
      position: new T.Vector3(x, u * p.y + v * q.y + w * r.y, z),
      normal: new T.Triangle(p, q, r).getNormal(new T.Vector3()),
    };
  }
  throw new RangeError('Shatterline terrain attachment lies outside its mesh');
}

/** Continuous lower geology with broad eroded relief and three independently cut valleys. */
export function createShatterlineTerrainGeometry(
  track,
  { collision = false, water } = {},
) {
  const positions = [],
    colors = [],
    indices = [],
    basin = [];
  const { rows, offsets } = terrainLayout(track, collision);
  for (const f of rows) {
    for (const lateral of offsets) {
      const x = f.position.x + lateral,
        z = f.position.z,
        y = shatterlineGroundHeight(track, x, z),
        broad = fbm(x * 0.00065, z * 0.00075);
      positions.push(x, y, z);
      const t = 0.88 + (broad - 0.5) * 0.19,
        far = T.MathUtils.smoothstep(Math.abs(lateral), 850, 7000);
      colors.push(
        t * (1 - far * 0.12),
        t * (0.99 - far * 0.07),
        t * (0.96 - far * 0.01),
      );
    }
  }
  const outlet = track.sample(track.length).position;
  for (let i = 0; i < rows.length - 1; i++)
    for (let k = 0; k < offsets.length - 1; k++) {
      const a = i * offsets.length + k,
        b = a + 1,
        c = a + offsets.length,
        d = c + 1;
      // Only the lowland beyond the supported runout drains into this lake.
      // Bound this drainage by the high ground on both sides of the saddle.
      const target =
        water &&
        positions[3 * a + 2] >= outlet.z + 100 &&
        positions[3 * c + 2] < outlet.z + 7200 &&
        positions[3 * a] > outlet.x - 5600 &&
        positions[3 * b] < outlet.x + 4500
          ? basin
          : indices;
      target.push(a, c, b, b, c, d);
    }
  if (water) {
    const dry = cutReservoir(
      { positions, colors, indices: basin },
      water,
      -116,
    );
    for (const index of dry) indices.push(index);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  // The steep walls of the folded cut expose tilted ledges. A lower,
  // shallower set breaks into spits across the mouth of the reservoir.
  // Both the render and collision builds root in the same packed triangles.
  const pieces = [geometry];
  for (const [i, [east, north, w, h, d, angle]] of [
    [5260, 16949, 690, 730, 390, -1.41],
    [5150, 16520, 680, 870, 380, -1.22],
    [5380, 17440, 410, 530, 238, -0.98],
    [4815, 18002, 355, 360, 240, -2.2],
    [4400, 18408, 282, 208, 159, -2.22],
    [3420, 18250, 412, 309, 233, -0.52],
    [2740, 18235, 349, 485, 176, -0.29],
    [2630, 15920, 466, 498, 282, 0.09],
    [2150, 16180, 350, 539, 306, 0.28],
    [1630, 16220, 370, 426, 345, 0.48],
    [1180, 16685, 448, 650, 295, 1.77],
    [2290, 17240, 495, 440, 283, -2.81],
    [2870, 17385, 462, 650, 282, -3.2],
    [3760, 16475, 397, 378, 242, -0.86],
    [-1750, 8710, 1340, 1215, 710, 1.53],
    [650, 10490, 875, 1230, 640, -1.16],
    [-324, 12120, 670, 980, 505, 1.51],
    [-104, 12500, 625, 1160, 493, 1.12],
    [2150, 12780, 650, 1460, 520, -1.38],
    [2550, 13100, 1010, 1630, 460, -1.31],
    [1120, -2490, 780, 192, 559, -1.4],
    [-1240, -2810, 645, 105, 775, 1.12],
    [1150, -3680, 1030, 119, 1250, -1.26],
    [-1430, -4110, 1010, 153, 895, 1.28],
    [-230, -4770, 670, 180, 550, 0.5],
    [440, -5150, 1140, 200, 670, -1.2],
  ].entries()) {
    const shore = north < 0;
    const x = shore ? outlet.x + east : east,
      z = shore ? outlet.z - north : north;
    const { position } = shatterlineTerrainSurface(track, x, z);
    const spur = shore
      ? createFoldedRange({ seed: 43 + i, segments: 68, slopes: 14 })
      : createLimestoneSpur({ seed: 43 + i, dip: i % 2 ? 0.32 : -0.27 });
    if (shore) spur.scale(w * 1.8, h, d * 1.26).rotateY(angle + Math.PI * 0.5);
    else spur.scale(w, h, d * 0.78).rotateY(angle);
    spur.translate(x, position.y, z);
    pieces.push(spur);
  }
  const rock = mergeGeometries(pieces, false);
  for (const piece of pieces) piece.dispose();
  return rock;
}
export function createShatterlineTerrainTriangles(track) {
  const geometry = createShatterlineTerrainGeometry(track, { collision: true }),
    p = geometry.attributes.position,
    ix = geometry.index.array,
    triangles = [];
  for (let i = 0; i < ix.length; i += 3)
    triangles.push({
      id: `shatterline-ridge-${Math.floor((p.getX(ix[i]) + p.getX(ix[i + 1]) + p.getX(ix[i + 2])) / 3000)}-${Math.floor((p.getZ(ix[i]) + p.getZ(ix[i + 1]) + p.getZ(ix[i + 2])) / 1800)}`,
      kind: 'terrain',
      points: [ix[i], ix[i + 1], ix[i + 2]].map((n) => [
        p.getX(n),
        p.getY(n),
        p.getZ(n),
      ]),
    });
  geometry.dispose();
  return triangles;
}
