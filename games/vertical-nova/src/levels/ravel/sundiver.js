import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createAmbientClock } from '../../presentation/ambient-clock.js';

function lathe(profile) {
  const points = profile.map(([r, z]) => new T.Vector2(r, z));
  points.push(points[0].clone());
  return new T.LatheGeometry(points, 132).rotateX(Math.PI / 2);
}

// The stationary bearing liners are the first reachable metal below the
// catch. Give a missed ship exactly those faces, never deck support.
export function createSundiverBore(track) {
  const group = new T.Group();
  const landing = track.jumps.find((j) => j.id === 'sundiver').landingStart;
  const f = track.sample(landing + 770);
  group.position.copy(f.position).addScaledVector(f.up, 170);
  group.quaternion.copy(f.quaternion);

  const profiles = [
    [
      [306, -93],
      [310, -93],
      [310, -72],
      [306, -72],
    ],
    [
      [306, 66],
      [310, 66],
      [310, 86],
      [306, 86],
    ],
    ...Array.from({ length: 9 }, (_, i) => {
      const z = (i - 4) * 17;
      return [
        [304, z - 4],
        [310, z - 4],
        [310, z + 4],
        [304, z + 4],
      ];
    }),
    [
      [309, -93],
      [314, -98],
      [330, -98],
      [335, -89],
      [335, 83],
      [330, 88],
      [309, 88],
    ],
  ];
  const parts = profiles.map(lathe);
  const mesh = new T.Mesh(
    mergeGeometries(parts),
    new T.MeshStandardMaterial({
      color: '#bc875f',
      metalness: 0.82,
      roughness: 0.34,
    }),
  );
  parts.forEach((g) => g.dispose());
  mesh.name = 'Ravel / Sundiver bearing liner';
  group.add(mesh);
  return {
    group,
    mesh,
    dispose() {
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
  };
}

/** The winding core turns inside the fixed thrust bearings. The receiver
 * occupies the lower part of the bore, leaving the sky visible above it. */
export function createSundiver({ track }) {
  const group = new T.Group();
  group.name = 'Ravel / Sundiver payout station';
  const bore = createSundiverBore(track);
  group.position.copy(bore.group.position);
  group.quaternion.copy(bore.group.quaternion);
  bore.group.position.set(0, 0, 0);
  bore.group.quaternion.identity();
  group.add(bore.group);
  const reel = new T.Group();
  group.add(reel);

  const steel = (color, metalness, roughness) =>
    new T.MeshStandardMaterial({ color, metalness, roughness });
  const bronze = steel('#d88b57', 0.81, 0.32);
  const iron = steel('#3e4b54', 0.68, 0.47);
  const ivory = steel('#efe2c1', 0.56, 0.39);
  const silver = steel('#b3c5c7', 0.88, 0.24);
  const hot = new T.MeshBasicMaterial({ color: new T.Color(3.6, 1.43, 0.48) });
  const signal = new T.MeshBasicMaterial({
    color: new T.Color(0.43, 2.5, 2.1),
  });
  const pieces = new Map();
  function add(material, geometry) {
    if (!pieces.has(material)) pieces.set(material, []);
    pieces.get(material).push(geometry);
  }
  function bake(parent, label) {
    for (const [material, parts] of pieces) {
      const mesh = new T.Mesh(mergeGeometries(parts), material);
      mesh.name = 'Ravel / Sundiver ' + label;
      parent.add(mesh);
      for (const part of parts) part.dispose();
    }
    pieces.clear();
  }
  const turn = 2 * Math.PI;
  const shell = (material, profile) => add(material, lathe(profile));
  function band(material, r, depth, near, far) {
    shell(material, [
      [r, near],
      [r + depth, near],
      [r + depth, far],
      [r, far],
    ]);
  }
  function arm(material, angle, r, z, w, h, d, skew = 0) {
    add(
      material,
      new T.BoxGeometry(w, h, d)
        .rotateZ(skew)
        .translate(0, -r, z)
        .rotateZ(angle),
    );
  }
  // Hollow drum. Covered races at each end, a deep open truss in
  // the face, and the exposed edges of the wound copper stock.

  shell(bronze, [
    [389, -107],
    [397, -114],
    [416, -114],
    [428, -99],
    [428, -89],
    [404, -84],
    [404, 81],
    [424, 81],
    [424, 95],
    [389, 95],
  ]);

  band(iron, 351, 10, -76, 75);
  band(hot, 320, 2, -99, -98);
  band(hot, 417, 2, -112, -107);
  for (let i = -4; i <= 4; i++) {
    const z = i * 17;
    shell(i % 3 === 0 ? silver : bronze, [
      [404, z - 8],
      [408, z - 8],
      [410, z - 6],
      [410, z + 6],
      [408, z + 8],
      [404, z + 8],
    ]);
  }
  for (let i = 0; i < 48; i++) {
    const a = (i * turn) / 48;
    for (const side of [-1, 1]) {
      arm(iron, a, 362, side * 64, 17, 83, 28, 0.3);
      arm(i % 4 === 0 ? bronze : ivory, a, 362, side * 84, 10, 78, 12, 0.3);
    }
    arm(iron, a, 310, 0, 13, 21, 106);
    arm(silver, a, 299, 0, 8, 3, 86);
    arm(i % 4 === 0 ? hot : silver, a, 296.5, -19, 5, 3, 34);
    arm(bronze, a, 316, -99, 17, 9, 5);
    arm(iron, a, 409, -114, 28, 18, 5);
    arm(i % 4 === 0 ? hot : ivory, a, 409, -118, 23, 11, 4);
  }
  bake(reel, 'rotary copper spool');

  // The open fairlead lifts the foil tangentially from the winding drum.
  // A widening three-dimensional sheet fans into a distant tension spar.
  function cloth(u, v) {
    const billow = Math.sin(Math.PI * u);
    return new T.Vector3(
      1310 * u,
      410 +
        u * u * 395 +
        v * 230 * billow +
        billow * (16 * Math.sin(v * 8 + u * 4) + 3 * Math.sin(v * 23 - u * 6)),
      -u * u * 420 + v * (72 + 360 * u),
    );
  }
  const foil = new T.PlaneGeometry(1, 1, 54, 64);
  const pos = foil.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const p = cloth(pos.getX(i) + 0.5, 2 * pos.getY(i));
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  foil.computeVertexNormals();
  const sheen = steel('#ffe0a4', 0.71, 0.36);
  sheen.side = T.DoubleSide;
  add(sheen, foil);
  for (let i = -4; i <= 4; i++) {
    const curve = new T.CatmullRomCurve3(
      Array.from({ length: 55 }, (_, j) => cloth(j / 54, i / 4)),
    );
    add(
      iron,
      new T.TubeGeometry(curve, 54, i === -4 || i === 4 ? 3.2 : 0.75, 5, false),
    );
  }
  function beam(material, a, b, width, depth) {
    const length = a.distanceTo(b);
    const center = a.clone().lerp(b, 0.5);
    const alignment = new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0, 0, 1),
      b.clone().sub(a).normalize(),
    );
    add(
      material,
      new T.BoxGeometry(width, depth, length)
        .applyQuaternion(alignment)
        .translate(...center.toArray()),
    );
  }
  beam(iron, cloth(1, -1), cloth(1, 1), 28, 42);
  for (let i = -4; i <= 4; i++) {
    const tip = cloth(1, i / 4);
    add(
      bronze,
      new T.CylinderGeometry(28, 28, 22, 16)
        .rotateX(Math.PI / 2)
        .translate(...tip.toArray()),
    );
    beam(silver, tip, new T.Vector3(506, 21, 128), 3, 3);
  }
  // Three bearing yokes. The lower saddle reaches under the apron, with
  // a clear span above the sill at every winding angle.
  for (const a of [0, Math.PI / 2, Math.PI * 1.44]) {
    arm(iron, a, 483, 0, 113, 73, 296);
    for (const sign of [-1, 1]) {
      arm(iron, a, 429, sign * 145, 125, 171, 48);
      arm(ivory, a, 431, sign * 167, 111, 146, 17);
      arm(iron, a, 435, sign * 177, 91, 86, 10);
      arm(bronze, a, 436, sign * 183, 74, 64, 8);
      for (let i = -2; i <= 2; i++)
        arm(iron, a, 436 + 10 * i, sign * 189, 60, 5, 6);
      arm(signal, a, 376, sign * 177, 67, 5, 4);
      arm(signal, a, 346, sign * 144, 76, 7, 36);
    }
    for (let i = -3; i <= 3; i++) arm(bronze, a, 520, 30 * i, 109, 14, 17);
  }
  bake(group, 'fixed payout head');
  const clock = createAmbientClock();
  return {
    group,
    update(frame = {}) {
      const time = clock(frame);
      reel.rotation.z = frame.settings?.reducedMotion ? 0 : -0.088 * time;
    },
    dispose() {
      const materials = new Set();
      group.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        materials.add(o.material);
      });
      for (const material of materials) material.dispose();
      reel.clear();
      group.clear();
    },
  };
}
