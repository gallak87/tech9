import { freightPositions } from './signals.js';
import { createAmbientClock } from '../../../presentation/ambient-clock.js';
import { bridgeFinish, pierProfile } from './pier.js';
import * as T from 'three';
import {
  loadPrairieKit,
  windRotorMount,
  trainLengths,
} from '@worldkit/environment/prairie';

const { smoothstep } = T.MathUtils;
const V = T.Vector3;
const up = new V(0, 1, 0);
const spin = new V(0, 0, 1);
const railStart = -2700,
  railEnd = 6050;
const gauge = 1.53;
const plain = new T.Color(1, 1, 1);

export function railwayZ(x) {
  return 1810 - 470 * smoothstep(x, 115, 485);
}
export function railwayY(x) {
  return 98 - 16 * smoothstep(x, 435, 840) - 27 * smoothstep(x, 1170, 2360);
}

// Traverse the curved west trestle at constant speed and coupler spacing.
// Arc length, tangent and elevation also drive each girder's collision proxy.
function freightLine() {
  const lengthAt = new Float64Array(railEnd - railStart + 1);
  const point = (x) => new V(x, railwayY(x), railwayZ(x));
  let last = point(railStart);
  for (let i = 1; i < lengthAt.length; i++) {
    const next = point(railStart + i);
    lengthAt[i] = lengthAt[i - 1] + next.distanceTo(last);
    last = next;
  }
  function xAt(s) {
    let a = 0,
      b = lengthAt.length - 1;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (lengthAt[m] < s) a = m;
      else b = m;
    }
    return railStart + a + (s - lengthAt[a]) / (lengthAt[b] - lengthAt[a]);
  }
  const angles = new T.Euler(0, 0, 0, 'YXZ');
  function pose(s, p, q) {
    const x = xAt(s),
      dz = railwayZ(x + 1) - railwayZ(x - 1),
      dy = railwayY(x + 1) - railwayY(x - 1);
    p.set(x, railwayY(x), railwayZ(x));
    angles.y = -Math.atan2(dz, 2);
    angles.z = Math.atan2(dy, Math.hypot(2, dz));
    q.setFromEuler(angles);
  }
  return { pose, length: lengthAt.at(-1), atGrid: lengthAt[840 - railStart] };
}

function holdings(add) {
  // Service buildings sit inside the spiral’s 108 m inner radius.
  add('Elevator', 2312, 722, 1.64, 0.4);
  add('Barn', 2292, 770, 1.14, 1.98);
  add('Bin', 2270, 706, 1.35, 0.4);
  add('Bin', 2289, 697, 1.34, 0.4);
  add('Bin', 2309, 688, 1.42, 0.4);
  add('House', 2362, 744, 1.19, 0.4);
  // Northern bank seen from the grid beyond the passing freight.
  add('Elevator', 1574, 1212, 1.52, -0.55);
  add('Barn', 1647, 1265, 1.72, -1.04);
  add('House', 1693, 1270, 1.54, -0.25);
  add('Bin', 1527, 1251, 1.7);
  add('Bin', 1553, 1265, 1.51);
  add('Bin', 1507, 1231, 1.47);

  for (const [x, z, angle, scale] of [
    [1000, 1166, 0.44, 1.29],
    [1878, 1471, 2.48, 1.59],
    [2656, 1509, -0.65, 1.32],
    [2918, 523, 0.91, 1.52],
    [3580, 707, -1.04, 1.62],
    [2787, -18, 1.21, 1.27],
    [2042, 521, -0.4, 1.81],
    [2040, -224, 1.9, 1.5],
    [1088, -270, -0.8, 1.45],
    [-95, 639, -1.32, 1.87],
    [542, 572, -2.55, 1.36],
    [412, 1104, -0.96, 1.59],
    [872, 1612, 0.98, 1.61],
    [1160, 1852, 0.41, 1.81],
    [1911, 2137, -0.54, 1.45],
    [2409, 1842, 2.22, 1.7],
    [1504, 2594, 2.71, 1.5],
    [843, 2522, -1.6, 1.47],
    [363, 2085, -1.41, 1.54],
    [578, 1613, -1.38, 1.51],
    [-211, 1293, 0.16, 1.31],
  ]) {
    const c = Math.cos(angle),
      s = Math.sin(angle);
    add('Barn', x, z, scale, angle);
    if (x % 3 !== 0)
      add(
        'House',
        x - 42 * c - 18 * s,
        z + 42 * s - 18 * c,
        scale * 0.84,
        angle + 0.32,
      );
    if (x % 5 !== 0) add('Bin', x + 30 * c, z - 30 * s, scale * 0.87);
    if (x % 4 === 0)
      add('Bin', x + 30 * c - 24 * s, z - 30 * s - 24 * c, scale * 0.92);
  }
  for (const [x, z, k, yaw] of [
    [2506, 1796, 1.46, 1.05],
    [2002, 253, 1.43, -1.1],
    [124, 2174, 1.32, -0.55],
    [1338, 2010, 1.24, 1.82],
  ])
    add('Elevator', x, z, k, yaw);

  // The first rotor faces the sweeping right roll, its whole swept disc
  // clear of the bank. More distant turbines follow the ridges in rows.
  add('Turbine', 2360, 1090, 1.23, -2.5);
  for (const [x, z, dx, dz, count, scale] of [
    [2540, 1113, 213, -106, 3, 0.83],
    [3483, 1024, 247, -95, 6, 1.17],
    [3614, 45, 269, 121, 3, 1.03],
    [2878, -294, -261, 41, 5, 1.17],
    [1924, -397, -296, 29, 6, 0.96],
    [-162, 323, -217, 211, 4, 1.18],
    [746, 907, 237, 5, 2, 0.94],
    [3124, 1835, -213, 135, 5, 1.05],
    [2471, 2417, -213, 145, 4, 1.24],
    [1004, 2696, -270, -25, 5, 1.06],
    [268, 2328, -251, -35, 4, 0.93],
  ]) {
    for (let i = 0; i < count; i++)
      add(
        'Turbine',
        x + dx * i,
        z + dz * i,
        scale,
        -2.34 + 0.14 * Math.sin(x + i),
      );
  }
}

function layout({ track, heightAt, reserve }) {
  const line = freightLine(),
    buildings = [],
    rotors = [],
    solids = [],
    piers = [];
  const axis = [];
  for (let s = 0; s < track.length; s += 9) axis.push(track.sample(s).position);
  const solid = (center, size, quaternion) =>
    solids.push({ center, size, quaternion });
  const local = (p, q, x, y, z) => new V(x, y, z).applyQuaternion(q).add(p);
  function place(name, x, z, scale, yaw = 0) {
    const width =
      { Elevator: 40, Barn: 15, Bin: 7, House: 11, Turbine: 8 }[name] * scale;
    // Test the swept disc in the rotor plane. Towers facing a bank
    // may stand much closer than a tip-radius sphere would allow.
    const nx = Math.sin(yaw),
      nz = Math.cos(yaw);
    if (
      axis.some((a) => {
        const dx = a.x - x,
          dz = a.z - z;
        if (dx * dx + dz * dz < (width + 37) ** 2) return true;
        if (name !== 'Turbine') return false;
        return (
          Math.abs(dx * nx + dz * nz - 6 * scale) < 39 &&
          Math.abs(dx * nz - dz * nx) < 69 * scale + 37
        );
      })
    )
      return;
    if (Math.abs(railwayZ(x) - z) < width + 8) return;
    const q = new T.Quaternion().setFromAxisAngle(up, yaw);
    const p = new V(x, heightAt(x, z) - 0.22, z);
    reserve?.(x, z, width + 5);
    const matrix = new T.Matrix4().compose(p, q, new V().setScalar(scale));
    buildings.push({ name, matrix });
    function block(u, h, v, w, r, d) {
      solid(
        local(p, q, u * scale, h * scale, v * scale),
        new V(w * scale, r * scale, d * scale),
        q,
      );
    }
    switch (name) {
      case 'Turbine': {
        block(0, 52, 0, 5.43, 112, 5.43);
        block(0, 110, -2, 4.66, 5.44, 14.18);
        const hub = new V(...windRotorMount).applyMatrix4(matrix);
        rotors.push({
          hub,
          q,
          scale: new V().setScalar(scale),
          phase: Math.cos(x * 5 + z) * Math.PI,
          rate: 0.73 + 0.18 * Math.cos(x * 7 - z),
        });
        break;
      }
      case 'Elevator':
        block(-6.68, 23, 0, 46.8, 53, 23.7);
        block(24.5, 34, 0, 15.2, 76, 20.1);
        block(-4.6, 54, 0, 44.5, 3.7, 12);
        break;
      case 'House':
        block(0, 3.3, 0, 14.1, 11.7, 10.1);
        break;
      case 'Bin':
        block(0, 5, 0, 12.9, 15.4, 12.9);
        break;
      case 'Barn':
        block(0, 3, 0, 13, 13.6, 23.1);
        break;
    }
  }
  holdings(place);
  const one = new V(1, 1, 1);
  for (let s = 4; s < line.length; s += 8) {
    const p = new V(),
      q = new T.Quaternion();
    line.pose(s, p, q);
    buildings.push({
      name: 'Rail',
      matrix: new T.Matrix4().compose(p, q, one),
    });
    // Deep paired trusses bridge the two longer clear spans over the
    // approach to the grid. Leave both overtaking shoulders open.
    if (p.x > 167 && p.x < 448) {
      for (const side of [-2.52, 2.52]) {
        const lower = local(p, q, 0, -7.17, side);
        const beam = new V(8.32, 0.42, 0.5);
        piers.push({
          center: lower,
          size: beam,
          quaternion: q,
          shade: 0x483c34,
        });
        solid(lower, beam, q);
        for (const sense of [-1, 1]) {
          const r = q
            .clone()
            .multiply(new T.Quaternion().setFromAxisAngle(spin, -sense * 0.78));
          const center = local(p, q, 2 * sense, -5.19, side);
          piers.push({
            center,
            size: new V(5.78, 0.33, 0.4),
            quaternion: r,
            shade: 0x745749,
          });
        }
      }
    }
    if (p.x < -800 || p.x > 4520) continue;
    if (s % 16 === 4) reserve?.(p.x, p.z, 13);
    if (p.x < -60 || p.x > 3400) continue;
    if (s % 16 === 4) {
      const mid = new V(),
        orientation = new T.Quaternion();
      line.pose(s + 4, mid, orientation);
      solid(
        local(mid, orientation, 0, -1.68, 0),
        new V(16.36, 3.38, 6.2),
        orientation,
      );
    }
  }
  for (let s = 0; s < line.length; s += 32) {
    const p = new V(),
      q = new T.Quaternion();
    line.pose(s, p, q);
    if (
      p.x < -840 ||
      p.x > 4540 ||
      axis.some((a) => Math.hypot(a.x - p.x, a.z - p.z) < 35)
    )
      continue;
    const bottom = heightAt(p.x, p.z) - 2,
      top = p.y - 3.12;
    if (top <= bottom) continue;
    const yaw = new T.Quaternion().setFromAxisAngle(
      up,
      Math.atan2(railwayZ(p.x - 1) - railwayZ(p.x + 1), 2),
    );
    const pier = (h, w, r, d, shade) => {
      const center = new V(p.x, h, p.z),
        size = new V(w, r, d);
      piers.push({ center, size, quaternion: yaw, shade, pier: true });
      if (p.x > 0 && p.x < 3300) solid(center, size, yaw);
    };
    pier((top + bottom) / 2, 2.68, top - bottom, 4.81, 0x928675);
    pier(top - 0.91, 4.32, 2.06, 7.12, 0x807566);
    if (top - bottom > 7) pier(bottom + 1.71, 4.88, 3.64, 6.73, 0x8f8374);
    for (let y = top - 3; y > bottom + 4; y -= 14) {
      piers.push({
        center: new V(p.x, y, p.z),
        size: new V(2.91, 0.44, 5.02),
        quaternion: yaw,
        shade: 0x663e2a,
      });
      piers.push({
        center: new V(p.x, y + 0.17, p.z),
        size: new V(3, 0.12, 5.09),
        quaternion: yaw,
        shade: 0xe7a651,
      });
    }
  }
  return { buildings, rotors, piers, solids, line };
}

export function farmSolids({ track, heightAt }) {
  return layout({ track, heightAt }).solids;
}

const stockColours = [
  0xf7ded0, 0xf4b995, 0xdbcfc6, 0xfff6f0, 0xefc48c, 0xb9aba1, 0xdbc0ab,
  0xf8eec9,
].map((c) => new T.Color(c));

// Each consist is offset in true rail metres. Wrapping takes place outside
// the terrain bounds. The grid and countdown hold simulation time at zero.
// Carry their elapsed phase into racing without changing any gameplay clocks.
export function createFreightTrain(kit, line, track) {
  const nearest = { engine: new V(), wagon: new V() };
  if (track) freightPositions.set(track, nearest);
  const clock = createAmbientClock();
  const engine = trainLengths.Engine * gauge,
    wagon = trainLengths.Wagon * gauge;
  const trainLength = engine + 81 * wagon,
    headway = trainLength + 394;
  const p = new V(),
    q = new T.Quaternion(),
    k = new V().setScalar(gauge),
    m = new T.Matrix4();
  return (frame, now) => {
    const listener = frame.ship?.group?.position;
    let engineSq = Infinity,
      wagonSq = Infinity;
    const phase = clock(frame, now);
    const time = frame.reducedMotion ? 0 : phase;
    const lead = T.MathUtils.euclideanModulo(
      line.atGrid + 1380 + time * 32,
      headway,
    );
    for (let head = lead; head < line.length + trainLength; head += headway) {
      for (let car = 0; car <= 81; car++) {
        const s = car ? head - engine / 2 - (car - 0.5) * wagon : head;
        if (s < 0) break;
        if (s > line.length) continue;
        line.pose(s, p, q);
        if (listener) {
          const distanceSq = p.distanceToSquared(listener);
          if (car && distanceSq < wagonSq) {
            wagonSq = distanceSq;
            nearest.wagon.copy(p);
          } else if (!car && distanceSq < engineSq) {
            engineSq = distanceSq;
            nearest.engine.copy(p);
          }
        }
        m.compose(p, q, k);
        kit.submit(
          car ? 'Wagon' : 'Engine',
          m,
          car ? stockColours[(car * 17 + Math.floor(car / 3) * 3) % 8] : plain,
        );
      }
    }
  };
}

export async function createFarms({
  track,
  settings,
  heightAt,
  shape,
  reserve,
}) {
  const group = new T.Group();
  group.name = 'Tornado Alley · grain line';
  if (shape) return { group, solids: [], update() {}, dispose() {} };
  const { buildings, rotors, piers, solids, line } = layout({
    track,
    heightAt,
    reserve,
  });
  const capacity = { Rotor: rotors.length, Engine: 6, Wagon: 355 };
  for (const { name } of buildings) capacity[name] = (capacity[name] ?? 0) + 1;
  const kit = await loadPrairieKit({ capacity });
  const train = createFreightTrain(kit, line, track);
  const pierMaterial = bridgeFinish();
  const matrix = new T.Matrix4(),
    q = new T.Quaternion();
  group.add(kit.group);
  function batch(geometry, cast) {
    const parts = piers.filter((p) => !!p.pier === cast);
    const kind = new Float32Array(parts.length).fill(cast ? 1 : 0);
    geometry.setAttribute(
      'surfaceClass',
      new T.InstancedBufferAttribute(kind, 1),
    );
    const mesh = new T.InstancedMesh(geometry, pierMaterial, parts.length);
    mesh.name = cast
      ? 'Freight trestle / pier and cap'
      : 'Freight trestle / truss and splice plates';
    mesh.receiveShadow = mesh.castShadow = true;
    for (const [i, p] of parts.entries()) {
      mesh.setMatrixAt(i, matrix.compose(p.center, p.quaternion, p.size));
      mesh.setColorAt(i, new T.Color(p.shade));
    }
    group.add(mesh);
    return mesh;
  }
  const trestles = [
    batch(pierProfile(true), true),
    batch(new T.BoxGeometry(), false),
  ];

  function update(frame = {}) {
    const {
      time = 0,
      camera,
      reducedMotion = false,
      settings: live = settings,
      quality = live?.quality,
    } = frame;
    kit.begin(camera, quality === 'low');
    for (const { name, matrix } of buildings) kit.submit(name, matrix);
    for (const rotor of rotors) {
      const angle = rotor.phase + (reducedMotion ? 0 : time * rotor.rate);
      q.setFromAxisAngle(spin, angle).premultiply(rotor.q);
      kit.submit('Rotor', matrix.compose(rotor.hub, q, rotor.scale));
    }
    train(frame);
    kit.end();
  }
  update();
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    freightPositions.delete(track);
    kit.dispose();
    for (const mesh of trestles) {
      mesh.dispose();
      mesh.geometry.dispose();
    }
    pierMaterial.dispose();
    group.clear();
  }
  return { group, solids, update, dispose };
}
