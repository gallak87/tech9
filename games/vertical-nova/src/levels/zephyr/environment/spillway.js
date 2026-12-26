import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { indexedTriangles } from '../../../physics/collision-world.js';
import { SPILLWAY as S, spillOpening } from '../spillway.js';
import { crossingFrame } from './crossing-frame.js';
import { finishZephyrMaterial } from './materials.js';
import { createCurtain } from './curtain.js';

const stone = 0,
  bronze = 1,
  gilt = 2,
  river = 3,
  patina = 4;
function gateFrame(track, i) {
  const f = crossingFrame(track, i);
  return new T.Matrix4()
    .makeRotationY(f.yaw)
    .setPosition(f.point(0, 0, track.curtains[i].offset));
}

// Everything here is in the crossing frame. Reuse the actual solid abutments,
// springers and vaults in the sweep world. No hidden post divides the lines.
function gateGeometry(i) {
  const parts = i ? [[], [], [], [], []] : [[], [], [], []];
  const place = (g, m, x, y, z) => parts[m].push(g.translate(x, y, z));
  const block = (m, x, y, z, w, h, d) =>
    place(new T.BoxGeometry(w, h, d), m, x, y, z);
  const ring = (m, x, y, z, r, w) =>
    place(new T.TorusGeometry(r, w, 6, 20), m, x, y, z);
  const radius = S.veilWidth / 2;
  if (!i) {
    // The reservoir is inset into the broken façade directly above the rose.
    block(stone, 0, S.veilHeight - 2, 10, S.veilWidth + 4, 4, 20);
    block(river, 0, S.veilHeight + 0.15, 9.95, S.veilWidth, 0.4, 20);
    block(bronze, 0, S.veilHeight - 3.6, 10, S.veilWidth + 6, 0.65, 21);
    for (const side of [-1, 1]) {
      block(stone, side * (radius + 1.5), S.veilHeight + 2, 10, 3, 7, 22);
      block(
        bronze,
        side * (radius + 1.5),
        S.veilHeight + 5.5,
        10,
        3.8,
        0.65,
        23,
      );
      for (let n = 0; n < 4; n++)
        ring(
          gilt,
          side * (radius - 5 - n * 7),
          S.veilHeight - 2,
          -0.55,
          1.35,
          0.16,
        );
    }
  } else {
    block(stone, -57, 50.5, 15, 130, 5, 30);
    block(river, -57, 55.15, 15, 126, 4.6, 29.8);
    block(stone, -57, 56, 29, 130, 7, 3);
    block(stone, -74, 56, 1.5, 96, 7, 3);
    block(stone, 7.5, 56, 15, 3, 7, 30);
    for (const y of [48, 52, 59.5]) {
      block(bronze, -74, y, 1, 97, 0.85, 4);
      block(bronze, -57, y, 29, 131, 0.85, 4);
    }
    // A pointed flying buttress carries the long feeder from its cistern.
    for (const z of [4, 23]) {
      for (const side of [-1, 1]) {
        const points = [];
        for (let j = 0; j <= 12; j++) {
          const t = j / 12;
          points.push(
            new T.Vector3(-76 + side * 35 * (1 - t * t), 8 + 38 * t, z),
          );
        }
        const rib = new T.CatmullRomCurve3(points);
        place(new T.TubeGeometry(rib, 16, 3.3, 7), stone, 0, 0, 0);
        place(new T.TubeGeometry(rib, 16, 0.72, 6), bronze, 0, -2, -2);
        for (const [dx, y, r] of [
          [26, 39, 7.4],
          [16, 44, 2.7],
        ]) {
          ring(stone, -76 + side * dx, y, z, r, 1.3);
          ring(bronze, -76 + side * dx, y, z - 1.15, r, 0.56);
        }
      }
    }
    // The feeder is a pipe organ. Its dark ranks close the false third
    // opening on the right, leaving daylight only on the two race lines.
    for (let k = -5; k <= 5; k++) {
      const x = -76 + k * 5.85,
        stop = -83 + Math.abs(k) * 9;
      place(
        new T.CylinderGeometry(3, 3, 49 - stop, 10),
        patina,
        x,
        (49 + stop) * 0.5,
        13,
      );
      place(new T.CylinderGeometry(3, 0.8, 14, 10), bronze, x, stop - 7, 13);
      for (const y of [stop + 1, stop + 8, stop + 15, 16, 45])
        place(new T.CylinderGeometry(3.24, 3.24, 1.05, 10), bronze, x, y, 13);
      block(bronze, x, -12, 10.05, 0.88, 54, 0.45);
    }
    for (const y of [-36, 15]) {
      block(stone, -76, y, 14, 71, 3, 12);
      block(bronze, -76, y + 1.5, 7.9, 71, 0.65, 1.5);
    }
    // A hanging keystone and a high spring point keep the outer aisle open
    // across its entire width. The keystone never drops into the flight line.
    for (const x of [-38, 38]) {
      const foot = S.bottom - 1;
      block(stone, x, (49 + foot) / 2, 12, 12, 49 - foot, 24);
      for (const dx of [-4, 0, 4])
        block(stone, x + dx, (44 + foot) / 2, -1, 2.8, 44 - foot, 5);
      for (const y of [-115, -59, 9, 25, 44, 52]) {
        block(stone, x, y, 12, 16, 4, 28);
        block(bronze, x, y + 2, 12, 17, 1.2, 29);
      }
      place(new T.CylinderGeometry(5, 7, 28, 8), stone, x, 69, 12);
      place(new T.ConeGeometry(6, 36, 8), bronze, x, 101, 12);
      for (const y of [59, 78, 83])
        place(new T.CylinderGeometry(6, 6, 1, 8), gilt, x, y, 12);
    }
    block(stone, 21, 49, 12, 31, 6, 26);
    // Gilded ribs frame the dry choir. Leave daylight between the stones,
    // gate indicators and background cathedral at both closing speeds.
    for (const x of [-38, 38]) {
      for (const dx of [-4, 4]) block(bronze, x + dx, -9, -3.2, 1.3, 60, 1.5);
      ring(bronze, x, 16, -4.3, 3.33, 0.7);
      ring(gilt, x, 16, -4.8, 2.52, 0.34);
      block(bronze, x, -11, -4, 2.3, 43, 1.6);
      block(gilt, x, -11, -5, 0.86, 42, 0.62);
    }
    block(bronze, 21, 52.5, 12, 32, 1.3, 27);
    block(stone, 7.5, 39, 12, 3, 16, 24);
    block(bronze, 7.5, 31, 12, 4, 2, 25);
    for (const z of [-1, 8, 16, 24]) {
      for (const side of [-1, 1]) {
        const points = [];
        for (let j = 0; j <= 10; j++) {
          const t = j / 10;
          points.push(
            new T.Vector3(20 + side * 12.5 * (1 - t * t), 31 + 15 * t, z),
          );
        }
        const arch = new T.CatmullRomCurve3(points);
        place(new T.TubeGeometry(arch, 12, 1.7, 6), stone, 0, 0, 0);
        place(new T.TubeGeometry(arch, 12, 0.68, 6), bronze, 0, 0, -1.25);
        if (z === -1)
          place(
            new T.TubeGeometry(arch, 12, 0.61, 5),
            gilt,
            -side * 0.7,
            0,
            -1.85,
          );
      }
      for (const x of [12, 28]) ring(bronze, x, 44, z, 2.25, 0.62);
    }
    for (const x of [S.inside, S.outside]) {
      block(bronze, x, 45, -1.6, 1.55, 22, 4);
      block(gilt, x, 45, -3.8, 0.55, 20, 0.6);
      ring(gilt, x, 51, -4, 2, 0.5);
    }
    block(bronze, -10, S.signalHeight + 16, -4, 35, 1.4, 2.4);
    block(gilt, -10, S.signalHeight + 16, -5.35, 34, 0.26, 0.45);
    for (let x = -46; x >= -101; x -= 11) {
      block(stone, x, 54, 0, 1.5, 13, 4);
      ring(bronze, x - 5, 55, -0.4, 2.65, 0.37);
    }
  }
  return parts.map((items) => {
    const merged = mergeGeometries(items);
    items.forEach((g) => g.dispose());
    return merged;
  });
}

export function createSpillwaySolids(track) {
  const result = [];
  for (const i of [0, 1]) {
    const matrix = gateFrame(track, i);
    gateGeometry(i).forEach((geometry, index) => {
      if (index !== river)
        result.push(
          ...indexedTriangles(
            geometry.attributes.position.array,
            geometry.index.array,
            { id: i ? 'choir-spillway' : 'rose-spillway', kind: 'structure' },
            matrix,
          ),
        );
      geometry.dispose();
    });
  }
  return result;
}

function bronzeVanes(group, metal, gold, dark) {
  const vaneCount = (S.outside - S.inside) / S.vanePitch;
  const gate = new T.InstancedMesh(
    new T.BoxGeometry(S.vanePitch - 0.08, 7.7, 1.25),
    metal,
    vaneCount,
  );
  const rim = new T.InstancedMesh(
    new T.BoxGeometry(S.vanePitch - 0.32, 0.62, 1.7),
    gold,
    vaneCount,
  );
  for (const mesh of [gate, rim]) {
    mesh.name = 'Zephyr / geared spill vanes';
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  const tell = new T.Group();
  tell.name = 'Zephyr / one second lead';
  tell.position.set(0, S.signalHeight + 6, -5.6);
  group.add(tell);
  const signal = new T.MeshBasicMaterial({
    name: 'Zephyr / moving slot inlay',
    color: new T.Color('#20ffc4').multiplyScalar(2.1),
  });
  for (const side of [-1, 1]) {
    const x = side * (S.opening / 2 + 1.25);
    const back = new T.Mesh(new T.CylinderGeometry(3.35, 1.05, 15, 5), metal);
    back.position.set(x, 3.8, 0);
    const stripe = new T.Mesh(
      new T.CylinderGeometry(1.63, 0.72, 12, 5),
      signal,
    );
    stripe.position.set(x, 3, -1.85);
    const bearing = new T.Mesh(new T.TorusGeometry(2.05, 0.77, 6, 18), gold);
    bearing.position.set(x, 9, -3.3);
    // A dark rim preserves both points against the white edge spray.
    const backing = new T.Mesh(new T.ConeGeometry(4.24, 9.4, 6), dark);
    backing.rotation.z = Math.PI;
    backing.position.set(x, -5.4, 0.25);
    const tip = new T.Mesh(new T.ConeGeometry(3, 6.5, 6), signal);
    tip.rotation.z = Math.PI;
    tip.position.set(x, -4.96, -2.4);
    tell.add(back, stripe, bearing, backing, tip);
  }
  const matrix = new T.Matrix4(),
    pivot = new T.Vector3();
  const mid = new T.Matrix4().makeTranslation(0, -3.85, 0),
    end = new T.Matrix4().makeTranslation(0, -7.5, 0);
  const joint = new T.Matrix4();
  return (time) => {
    const center = spillOpening(time, S.height);
    for (let i = 0; i < vaneCount; i++) {
      const x = S.inside + (i + 0.5) * S.vanePitch;
      const wet = T.MathUtils.clamp(
        (Math.abs(x - center) - S.opening / 2) / S.vanePitch + 0.5,
        0,
        1,
      );
      const angle = wet * Math.PI * 0.47;
      pivot.set(x, S.height + 7.5, -0.75);
      matrix.makeRotationX(angle).setPosition(pivot);
      gate.setMatrixAt(i, joint.multiplyMatrices(matrix, mid));
      rim.setMatrixAt(i, joint.multiplyMatrices(matrix, end));
    }
    gate.instanceMatrix.needsUpdate = rim.instanceMatrix.needsUpdate = true;
    // This parcel leaves the vanes before the ship takes off. At this height,
    // its lead is ~0.9s at cruise, ~0.75s when boosting, within 0.5m of centre.
    tell.position.x = spillOpening(time, S.signalHeight);
  };
}

export function createSpillway(track) {
  const group = new T.Group();
  group.name = 'Zephyr / air crossings';
  const stoneMaterial = new T.MeshStandardMaterial({
    name: 'Zephyr / spillway limestone',
    color: '#cdbfaa',
    roughness: 0.83,
  });
  const metal = new T.MeshStandardMaterial({
    name: 'Zephyr / spillway bronze',
    color: '#bb854c',
    roughness: 0.41,
    metalness: 0.62,
  });
  const gold = new T.MeshStandardMaterial({
    name: 'Zephyr / gilt bearings',
    color: '#ffd692',
    emissive: '#ffbe59',
    emissiveIntensity: 0.7,
    metalness: 0.41,
    roughness: 0.29,
  });
  const riverMaterial = new T.MeshStandardMaterial({
    name: 'Zephyr / feeder water',
    color: '#72999f',
    roughness: 0.15,
    metalness: 0.4,
  });
  const dark = new T.MeshStandardMaterial({
    name: 'Zephyr / aged organ pipes',
    color: '#3e4242',
    metalness: 0.5,
    roughness: 0.47,
  });
  finishZephyrMaterial(stoneMaterial);
  finishZephyrMaterial(metal);
  const updates = [];
  for (const i of [0, 1]) {
    const local = new T.Group();
    local.applyMatrix4(gateFrame(track, i));
    group.add(local);
    const materials = [stoneMaterial, metal, gold, riverMaterial, dark];
    gateGeometry(i).forEach((geometry, index) => {
      const mesh = new T.Mesh(geometry, materials[index]);
      mesh.name = materials[index].name;
      mesh.castShadow = index === stone;
      mesh.receiveShadow = true;
      local.add(mesh);
    });
    if (i) updates.push(bronzeVanes(local, metal, gold, dark));
    updates.push(createCurtain(local, Boolean(i)));
  }
  let disposed = false;
  function update({ time, settings }) {
    const clock = settings.reducedMotion ? 0 : time;
    for (const apply of updates) apply(time, clock);
  }
  update({ time: 0, settings: {} });
  return {
    group,
    update,
    dispose() {
      if (disposed) return;
      disposed = true;
      const resources = new Set();
      group.traverse((object) => {
        if (object.isInstancedMesh) resources.add(object);
        if (object.geometry) resources.add(object.geometry);
        if (object.material) resources.add(object.material);
      });
      resources.forEach((item) => item.dispose());
      group.clear();
    },
  };
}
