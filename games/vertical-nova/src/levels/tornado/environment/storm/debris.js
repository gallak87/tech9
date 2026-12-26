import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createLifetime } from '../../../../core/lifecycle.js';
import { framePoint } from '../../../../track/frames.js';
import { seededRandom } from '../../../../track/geometry.js';
import { hazardZones } from '../../hazards.js';
import { DEBRIS_RULES, sampleDebris } from '../../debris-motion.js';

const tau = Math.PI * 2;

function paint(geometry, shade, vary) {
  const p = geometry.attributes.position,
    colors = new T.BufferAttribute(new Float32Array(p.count * 3), 3),
    c = new T.Color();
  for (let i = 0; i < p.count; i++) {
    c.set(shade);
    vary?.(c, p.getX(i), p.getY(i), p.getZ(i), i, p);
    colors.setXYZ(i, c.r, c.g, c.b);
  }
  return geometry.setAttribute('color', colors);
}

function beam(color, x, y, z, w, h, d, roll = 0) {
  return paint(
    new T.BoxGeometry(w, h, d).rotateZ(roll).translate(x, y, z),
    color,
  );
}

// Local X and Z span [-1, 1]. Size each load from its actual contact bounds.
function hay(low) {
  const random = seededRandom(33872);
  const sides = low ? 16 : 24;
  const fibers = low ? 36 : 88;
  const body = new T.CylinderGeometry(1, 1, 2, sides, low ? 6 : 10, true);
  paint(body, '#ca8930', (c, x, y, z, i, p) => {
    const a = Math.atan2(x, z),
      r = 1 + 0.018 * Math.sin(a * 13 + y * 3) - 0.04 * y ** 6;
    p.setXYZ(i, x * r, y, z * r);
    c.multiplyScalar(
      0.51 + random() + 0.18 * Math.sin(y * 52 + 0.8 * Math.cos(5 * a)),
    );
  });
  const parts = [body.rotateX(Math.PI / 2)];
  for (const side of [-1, 1]) {
    // Compressed layers spiral out from the centre of the roll.
    const end = new T.RingGeometry(0, 0.985, low ? 18 : 32, low ? 7 : 10);
    paint(end, '#d69839', (c, x, y, z, i, p) => {
      const r = Math.hypot(x, y),
        spiral = Math.sin(32 * r - Math.atan2(y, x) + 0.64 * Math.cos(13 * x));
      c.multiplyScalar(0.39 + random() + 0.25 * spiral);
      p.setZ(i, 0.14 * r * (1 - r) * spiral);
    });
    // Exposed straw sticks out at the ragged edge of each cut end.
    const straw = new T.RingGeometry(0.89, 1, fibers, 1);
    paint(straw, '#f3ba64', (c, x, y, z, i, p) => {
      const r = i <= fibers ? 1 : 0.94 + 0.11 * random();
      p.setXYZ(i, x * r, y * r, random() * 0.065);
      c.multiplyScalar(0.36 + random());
    });
    for (const cut of [end, straw]) {
      if (side < 0) cut.rotateY(Math.PI);
      parts.push(cut.translate(0, 0, side));
    }
    const twine = new T.CylinderGeometry(1.02, 1.02, 0.08, sides, 1, true);
    parts.push(
      paint(twine.rotateX(Math.PI / 2).translate(0, 0, side * 0.6), '#714530'),
    );
  }
  return mergeGeometries(parts);
}

function roof() {
  // A torn red sheet folds along its ribs, lifting one corner in the wind.
  const metal = new T.PlaneGeometry(2, 2, 40, 8).rotateX(-Math.PI / 2);
  const random = seededRandom(546);
  paint(metal, '#a03521', (c, x, y, z, i, p) => {
    const ridge = (i % 41) % 4 === 2;
    if (ridge) c.set('#bd5331');
    if (x < -0.96 || z < -0.94) c.set('#8c7464');
    c.multiplyScalar(0.55 + random() * 0.86);
    const curl = 0.56 * Math.max(0, x + z - 1, x - z - 1.25) ** 2;
    p.setY(i, z * 0.55 + curl + (ridge ? 0.16 : 0) + 0.025 * random());
    if (z > 0.99) p.setZ(i, z - 0.11 * (1 + Math.sin(41 * x)));
  });
  metal.computeVertexNormals();
  const parts = [
    metal,
    beam('#613522', 0, -0.46, -0.66, 2, 0.13, 0.12),
    beam('#a47349', -0.15, 0.1, 0.34, 1.66, 0.16, 0.15),
  ];
  for (let i = 0; i < 10; i++)
    parts.push(
      beam('#5b4439', i * 0.2 - 0.9, -0.21, -0.66, 0.038, 0.13, 0.057),
    );
  return mergeGeometries(parts);
}

function timber() {
  const parts = [
    beam('#77442a', 0, -0.28, 0, 2, 0.52, 1.96),
    beam('#c68749', -0.03, 0.26, 0.06, 1.89, 0.55, 1.74),
    beam('#e0a05f', -0.03, 0.49, -0.82, 1.89, 0.09, 0.08),
    beam('#4c3120', 0.14, -0.36, -0.99, 1.28, 0.04, 0.03, -0.04),
    beam('#8b532b', -0.35, 0.21, -0.84, 1.16, 0.035, 0.03, 0.065),
  ];
  for (const x of [-0.68, 0.58]) {
    parts.push(beam('#49352a', x, 0, 0, 0.08, 1.18, 2));
    parts.push(beam('#d8b482', x, 0, -1.01, 0.035, 1.19, 0.04));
  }
  return mergeGeometries(parts);
}

// Project the bent sheet onto road-up after its end-over-end rotation. The
// lowest corner changes as it tumbles, but must stay at the sampled height.
function roofLift(p, h, points) {
  const x = Math.sin(p.roll) * p.halfWidth;
  const y = Math.cos(p.roll) * Math.cos(p.pitch) * h;
  const z = -Math.cos(p.roll) * Math.sin(p.pitch) * p.halfLength;
  let bottom = 0;
  for (let i = 0; i < points.length; i += 3)
    bottom = Math.min(
      bottom,
      x * points[i] + y * points[i + 1] + z * points[i + 2],
    );
  return -bottom;
}

// Both verges carry the same tornado warning. The gap changes each lap.
function warning(halfWidth) {
  const dark = '#251e18';
  const sign = mergeGeometries([
    beam('#766b60', 0, 2.64, 0.2, 0.35, 5.5, 0.4),
    beam(dark, 0, 5, 0, 4.9, 4.9, 0.23, Math.PI / 4),
    beam('#ffae29', 0, 5, -0.14, 4.52, 4.52, 0.08, Math.PI / 4),
    beam(dark, 0, 6.02, -0.22, 3.05, 0.47, 0.12, 0.12),
    beam(dark, -0.04, 5.32, -0.22, 2.45, 0.48, 0.12, 0.16),
    beam(dark, 0.14, 4.62, -0.22, 1.52, 0.46, 0.12, 0.23),
    beam(dark, 0.03, 3.98, -0.22, 0.95, 0.41, 0.12, 0.34),
    beam(dark, -0.25, 3.43, -0.22, 0.52, 0.4, 0.12, 0.48),
  ]);
  const pair = [];
  for (const side of [-1, 1]) {
    const bracket = beam('#574639', -1.65 * side, 0.49, 0.2, 3.64, 0.52, 0.66);
    const board = mergeGeometries([sign, bracket]);
    pair.push(
      board.rotateY(0.16 * side).translate(side * (halfWidth + 3.84), 0, 0),
    );
  }
  return mergeGeometries(pair);
}

function chaff(track, zone, group, life) {
  const count = 224,
    span = zone.halfLength * 0.86,
    random = seededRandom(9177),
    geometry = life.own(new T.PlaneGeometry()),
    material = life.own(new T.MeshBasicMaterial({ side: T.DoubleSide })),
    scraps = life.own(new T.InstancedMesh(geometry, material, count)),
    o = new T.Object3D();
  scraps.name = 'Tornado Alley / windblown straw and splinters';
  scraps.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scraps.boundingSphere = new T.Sphere(
    track.sample(zone.distance).position,
    span + 40,
  );
  group.add(scraps);
  const flakes = Array.from({ length: count }, (_, i) => {
    scraps.setColorAt(
      i,
      new T.Color(['#ffa633', '#ffe0a1', '#723d22', '#c28b4a'][i % 4]),
    );
    return {
      f: track.sample(zone.distance + (2 * random() - 1) * span),
      phase: random(),
      reach: 4 + 9 * random(),
      speed: 0.42 + 0.34 * random(),
    };
  });
  return (time, low, reduced, lap) => {
    scraps.visible = !reduced;
    if (reduced) return;
    scraps.count = low ? 84 : count;
    for (let i = 0; i < scraps.count; i++) {
      const { f, phase, reach, speed } = flakes[i];
      const t = (time * speed + phase) % 1,
        a = tau * (t + 2 * phase),
        size = Math.sin(t * Math.PI) * speed;
      o.position
        .copy(f.position)
        .addScaledVector(f.right, (lap > 1 ? -1 : 1) * (60 * t - 30))
        .addScaledVector(f.up, 0.62 + (1 + Math.cos(a)) * reach * 0.53)
        .addScaledVector(f.tangent, 6 * Math.sin(a));
      o.rotation.set(a, a * 1.6, a * 3 + i);
      o.scale.set(size * 1.62, size * 0.28, 1);
      o.updateMatrix();
      scraps.setMatrixAt(i, o.matrix);
    }
    scraps.instanceMatrix.needsUpdate = true;
  };
}

export function createDebris({ track, settings = {} }) {
  const zone = hazardZones(track).find((z) => z.kind === 'debris'),
    center = track.sample(zone.distance).position,
    life = createLifetime(),
    group = new T.Group(),
    o = new T.Object3D();
  group.name = 'Tornado Alley / spillway debris storm';
  function batch(name, geometry, count, options = {}) {
    const material = life.own(
      new T.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.83,
        ...options,
      }),
    );
    const mesh = life.own(
      new T.InstancedMesh(life.own(geometry), material, count),
    );
    mesh.name = 'Tornado Alley / ' + name;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  const signs = batch('spillway storm warnings', warning(track.width / 2), 2);
  for (let i = 0; i < signs.count; i++) {
    const f = track.sample(zone.distance - zone.halfLength + 5 + 42 * i);
    o.position.copy(f.position);
    o.quaternion.copy(f.quaternion);
    o.updateMatrix();
    signs.setMatrixAt(i, o.matrix);
  }
  const capacity = (kind) =>
    DEBRIS_RULES.loads.filter(([key]) => key === kind).length;
  // Switch only the bale detail. All three batches keep every moving load.
  const highHay = hay(false);
  const lowHay = life.own(hay(true));
  const loads = {
    hay: batch('loose round bales', highHay, capacity('hay')),
    timber: batch('bundled timbers', timber(), capacity('timber')),
    roof: batch('torn corrugated roofing', roof(), capacity('roof'), {
      roughness: 0.48,
      metalness: 0.3,
      side: T.DoubleSide,
    }),
  };
  const batches = Object.values(loads);
  for (const mesh of batches) {
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.boundingSphere = new T.Sphere(center, zone.halfLength + 15);
  }
  const flutter = chaff(track, zone, group, life);
  function update(frame = {}) {
    const {
      time = 0,
      lap = 1,
      camera,
      quality = frame.settings?.quality ?? settings.quality,
      reducedMotion = frame.settings?.reducedMotion ?? settings.reducedMotion,
    } = frame;
    group.visible =
      !camera?.position ||
      center.distanceToSquared(camera.position) < (zone.halfLength + 650) ** 2;
    if (!group.visible) return;
    const low = quality === 'low';
    loads.hay.geometry = low ? lowHay : highHay;
    flutter(time, low, reducedMotion, lap);
    for (const mesh of batches) mesh.count = 0;
    for (const p of sampleDebris(zone, time, lap)) {
      const mesh = loads[p.kind];
      const f = track.sample(p.distance);
      const h =
        p.kind === 'hay' ? p.halfWidth : p.kind === 'roof' ? 1.81 : 1.22;
      const lift =
        p.kind === 'hay'
          ? 1.035 * h
          : p.kind === 'roof'
            ? roofLift(p, h, mesh.geometry.attributes.position.array)
            : 0.6 * h + Math.abs(Math.sin(p.roll)) * p.halfWidth;
      o.position.copy(framePoint(f, p.lateral, p.height + lift));
      o.quaternion.copy(f.quaternion);
      // Align the ground contact to this lane as the road rolls under it.
      const rise = p.lateral * track.sample(p.distance + 1).right.dot(f.up);
      o.rotateX(-Math.atan2(rise, 1 - p.lateral * f.curvature));
      o.rotateY(p.yaw);
      o.rotateZ(p.roll);
      o.rotateX(p.pitch);
      o.scale.set(p.halfWidth, h, p.halfLength);
      o.updateMatrix();
      mesh.setMatrixAt(mesh.count++, o.matrix);
    }
    for (const mesh of batches) {
      mesh.castShadow = !low;
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
    }
  }
  update();
  return {
    group,
    update,
    dispose() {
      life.dispose();
      group.clear();
    },
  };
}
