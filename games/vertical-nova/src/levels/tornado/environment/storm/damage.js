import { damageStation } from '../signals.js';
import { highlineLean } from './funnel.js';
import * as T from 'three';

const tau = Math.PI * 2;
const { lerp, smoothstep } = T.MathUtils;

// Build each articulated assembly in local coordinates; the detached roof
// keeps its purlins and steel seams when the wind breaks the ridge.
function joinery(group, cube, material) {
  const o = new T.Object3D(),
    color = new T.Color();
  return (label, build) => {
    const pieces = [];
    build((shade, x, y, z, w, h, d, pitch = 0) => {
      o.position.set(x, y, z);
      o.scale.set(w, h, d);
      o.rotation.set(pitch, 0, 0);
      o.updateMatrix();
      pieces.push({ matrix: o.matrix.clone(), shade });
    });
    const batch = new T.InstancedMesh(cube, material, pieces.length);
    pieces.forEach(({ matrix, shade }, i) => {
      batch.setMatrixAt(i, matrix);
      batch.setColorAt(i, color.set(shade));
    });
    batch.name = 'Tornado Alley / ' + label;
    batch.receiveShadow = true;
    group.add(batch);
    return batch;
  };
}

function homestead(assemble, heightAt) {
  const timber = '#715340',
    trim = '#ecd4a8',
    rust = '#903d2b';
  const pitch = Math.atan(8 / 16);
  function cap(beam, side) {
    const angle = pitch * side;
    beam(rust, 0, -4, side * 8, 55, 0.46, 19, angle);
    for (let i = -26; i <= 26; i += 2) {
      beam(
        i % 4 ? '#b35f40' : '#cb7753',
        i,
        -3.71,
        side * 8.15,
        0.32,
        0.2,
        19,
        angle,
      );
    }
    for (let i = -24; i <= 24; i += 8) {
      beam(timber, i, -4.45, side * 8, 1, 0.65, 19, angle);
    }
    beam(trim, 0, -8, 16.3 * side, 55, 1, 0.57);
    for (const i of [-27, 27])
      beam(trim, i, -4, side * 8, 0.68, 1.05, 19, angle);
  }
  const barn = assemble('west hayloft and braced gables', (beam) => {
    beam('#675542', 0, -2.5, 0, 53.1, 8.3, 32.5);
    beam('#983a2b', 0, 8, 0, 52, 14, 31);
    for (const side of [1, -1]) {
      for (let x = -25; x <= 25; x += 2) {
        beam(x % 3 ? '#963827' : '#823023', x, 8, side * 15.58, 0.24, 14, 0.26);
      }
      for (let x = -26; x <= 26; x += 13) {
        beam('#cdaf8a', x, 8, side * 15.66, 0.8, 14.1, 0.54);
      }
      beam('#513321', side * 26.12, 6, 0, 0.34, 12, 14);
      for (const s of [-7, 0, 7]) {
        beam(trim, side * 26.39, 6, s, 0.47, 12, 0.54);
      }
      beam(trim, side * 26.39, 12, 0, 0.5, 1.04, 15);
      for (let k = 0; k < 8; k++) {
        beam(
          k % 3 ? '#992e1e' : '#8a3223',
          side * 25.9,
          15.45 + k,
          0,
          0.66,
          1.03,
          30 - 4 * k,
        );
      }
      beam('#241d19', side * 26.33, 17, 0, 0.35, 5, 7);
      for (let z = -4; z <= 4; z += 8)
        beam(trim, side * 26.33, 17, z, 0.46, 5, 0.6);
      beam(trim, side * 26.33, 19.7, 0, 0.4, 0.55, 8);
      beam(trim, side * 26.33, 14.7, 0, 0.4, 0.55, 8);
    }
    for (let x = -25; x <= 25; x += 5) {
      beam(timber, x, 18.8, 7, 0.69, 0.78, 16, pitch);
      beam('#412e24', x, 15.2, 0, 0.94, 0.68, 31);
    }
    beam(timber, 0, 23, 0, 53, 0.8, 0.8);
    // Back plane remains fixed to the broken trusses.
    cap(
      (shade, x, y, z, w, h, d, p) => beam(shade, x, y + 23, z, w, h, d, p),
      -1,
    );
  });
  const roof = assemble('red standing seam roof pulled from hayloft', (beam) =>
    cap(beam, 1),
  );
  const origin = new T.Vector3(1580, heightAt(1580, 790), 790);
  barn.position.copy(origin);
  barn.rotation.y = 0.2;
  return (center, moment) => {
    // First lever against the ridge, then tumble, exposing timber underneath.
    const tear = smoothstep(moment, 0, 148);
    const fall = smoothstep(moment, 95, 443);
    roof.visible = fall < 1;
    roof.position.set(
      lerp(origin.x - 86 * tear, center.x + 58, fall),
      origin.y + 23 + 74 * tear + 95 * fall,
      lerp(origin.z + 38 * tear, center.z + 15, fall),
    );
    roof.rotation.set(
      -1.72 * tear - fall * 4.4,
      0.2 + 0.29 * tear + fall * 1.74,
      -0.21 * tear + fall * 2.2,
    );
  };
}

function serviceLine(group, assemble, heightAt) {
  const supports = Array.from({ length: 6 }, (_, i) => {
    const pole = assemble('farm feeder pole ' + i, (beam) => {
      beam('#523824', 0, 9.5, 0, 0.72, 22, 0.72);
      beam('#715241', 0, 18.4, 0, 7, 0.59, 0.56);
      for (const x of [-3, 0, 3]) beam('#aab4b8', x, 19, 0, 0.56, 0.9, 0.56);
    });
    const x = 1600 + 39 * i,
      z = 728 - 19 * i;
    pole.position.set(x, heightAt(x, z), z);
    return pole;
  });
  const geometry = new T.BufferGeometry();
  const spans = supports.length - 1;
  const wire = new T.BufferAttribute(
    new Float32Array(spans * 3 * 8 * 2 * 3),
    3,
  );
  wire.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position', wire);
  const wires = new T.LineSegments(
    geometry,
    new T.LineBasicMaterial({
      color: '#312c24',
      transparent: true,
      opacity: 0.67,
      depthWrite: false,
    }),
  );
  wires.name = 'Tornado Alley / sagging farm service lines';
  group.add(wires);
  const a = new T.Vector3(),
    b = new T.Vector3();
  let previous;
  return (moment) => {
    const phase = T.MathUtils.clamp(moment, 0, 330);
    if (previous === phase) return;
    previous = phase;
    for (let i = 0; i < supports.length; i++) {
      const fall = i < 5 ? smoothstep(phase, 44 * i, 44 * i + 154) : 0;
      supports[i].rotation.z = fall * (1.48 - 0.06 * (i % 2));
    }
    let index = 0;
    for (let i = 0; i < spans; i++)
      for (const offset of [-3, 0, 3]) {
        a.set(offset, 19.4, 0)
          .applyQuaternion(supports[i].quaternion)
          .add(supports[i].position);
        b.set(offset, 19.4, 0)
          .applyQuaternion(supports[i + 1].quaternion)
          .add(supports[i + 1].position);
        for (let j = 0; j < 8; j++)
          for (let k = j; k <= j + 1; k++) {
            const t = k / 8;
            wire.setXYZ(
              index++,
              lerp(a.x, b.x, t),
              lerp(a.y, b.y, t) - 5 * t * (1 - t),
              lerp(a.z, b.z, t),
            );
          }
      }
    wire.needsUpdate = true;
    geometry.computeBoundingSphere();
  };
}

function scatteredDebris(group, cube, material, rand) {
  const object = new T.Object3D();
  const count = 280;
  const shards = new T.InstancedMesh(cube, material, count);
  shards.name = 'Tornado Alley / orbiting fence boards and lifted sheet metal';
  shards.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const pieces = Array.from({ length: count }, (_, i) => {
    const broad = i % 13 === 0;
    const size = (broad ? 4 : 1) + rand() * (broad ? 4 : 2.6);
    shards.setColorAt(
      i,
      new T.Color(['#a57c46', '#86452c', '#a8967c', '#4b3026'][i % 4]),
    );
    return {
      phase: rand() * tau,
      radius: 117 + rand() * 95,
      height: 10 + rand() ** 2 * 170,
      velocity: 0.36 + rand() * 0.38,
      size: new T.Vector3(size, 0.16, broad ? size * 0.5 : 0.53),
    };
  });
  shards.boundingSphere = new T.Sphere(new T.Vector3(0, 100, 0), 300);
  group.add(shards);
  let previous;
  return (center, seconds, low) => {
    shards.position.copy(center);
    const n = low ? 134 : count;
    if (previous === seconds && shards.count === n) return;
    previous = seconds;
    shards.count = n;
    for (let i = 0; i < n; i++) {
      const p = pieces[i];
      const a = p.phase + seconds * p.velocity;
      const y = p.height + 7 * Math.sin(a * 2.2);
      object.position.set(
        p.radius * Math.cos(a) + highlineLean.x * y,
        y,
        p.radius * Math.sin(a) + highlineLean.y * y,
      );
      object.rotation.set(a * 3, p.phase + a, a * 1.73);
      object.scale.copy(p.size);
      object.updateMatrix();
      shards.setMatrixAt(i, object.matrix);
    }
    shards.instanceMatrix.needsUpdate = true;
  };
}

export function createDamage(group, track, heightAt, rand) {
  const cube = new T.BoxGeometry(1, 1, 1);
  const material = new T.MeshStandardMaterial({
    name: 'Tornado Alley / weathered farm structures',
    roughness: 0.84,
  });
  const assemble = joinery(group, cube, material);
  const hayloft = homestead(assemble, heightAt);
  const feeder = serviceLine(group, assemble, heightAt);
  const debris = scatteredDebris(group, cube, material, rand);

  return (center, run, seconds, low, reducedMotion) => {
    // Absolute station controls destruction. Keep damage across laps, but
    // reconstruct the intact farm on restart or when seeking an earlier pass.
    const event = run - damageStation(track);
    hayloft(center, reducedMotion ? (event > 0 ? 500 : 0) : event);
    const collapse = event - track.length;
    feeder(reducedMotion ? (collapse > 0 ? 400 : 0) : collapse);
    debris(center, seconds, low);
  };
}
