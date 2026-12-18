import * as T from 'three';
import { address, assembly } from './assembly.js';

const steel = 0x486383,
  ink = 0x151930,
  white = 0xf5f6ff,
  red = 0xee2039,
  mint = 0x13ffd3;

function car(cab) {
  const { box, build } = assembly();
  box(0, 2.61, 0, 4.32, 3.68, 17.48, white, 0.39);
  box(0, 0.88, 0, 3.58, 1.1, 17.96, ink, 0.18);
  box(0, 4.62, 0, 3.68, 0.51, 17.28, steel, 0.47);
  box(0, 4.94, 0, 2.7, 0.38, 9.15, ink, 0.47);
  for (let i = 0; i < 12; i++)
    box(0, 5.18, i * 0.71 - 3.91, 2.4, 0.17, 0.34, steel, 0.38);
  for (const side of [-1, 1]) {
    box(0, 0.38, side * 5.9, 3.57, 0.73, 3.6, ink, 0.11);
    box(side * 2.18, 2.88, 0, 0.17, 2.07, 17.52, ink, 0.08);
    box(side * 2.18, 1.52, 0, 0.12, 0.42, 17.47, red, 0.84);
    box(side * 2.18, 4.21, 0, 0.17, 0.14, 17.46, mint, 2.54);
    for (let j = 0; j < 8; j++) {
      const z = (j - 3.5) * 2.08,
        door = j === 1 || j === 6;
      if (door) box(side * 2.28, 2.46, z, 0.15, 2.98, 2, red, 0.85);
      box(side * 2.33, 2.92, z, 0.12, 1.37, 1.7, white, 1.1);
      if (door) box(side * 2.41, 2.42, z, 0.12, 3.11, 0.18, ink, 0.13);
      else box(side * 2.39, 2.51, z + 0.24, 0.06, 0.65, 0.58, steel, 0.34);
    }
    if (!cab || side === -1) box(0, 2.61, side * 8.97, 2.86, 3.22, 0.57, ink);
  }
  if (cab) {
    box(0, 2.43, 8.74, 4.2, 3.35, 0.47, red, 0.94);
    box(0, 3, 9.05, 4, 1.8, 0.47, ink, 0.17);
    box(0, 3.71, 9.28, 1.73, 0.22, 0.2, 0xff7722, 2.5);
    box(0, 2.78, 9.27, 3.4, 1.1, 0.26, 0x396783, 0.37);
    for (const side of [-1, 1])
      box(side * 1.62, 1.77, 9.02, 0.78, 0.48, 0.33, white, 5.5);
  }
  return build();
}

export function createTrain(track, group, material, cars) {
  const { train, viaduct } = track.landmarks,
    nodes = [];
  const spans = Math.ceil((viaduct + 275 - train + 80) / 7);
  for (let i = 0; i <= spans; i++) {
    const s = T.MathUtils.lerp(train - 80, viaduct + 275, i / spans);
    nodes.push(
      new T.Vector3().setFromMatrixPosition(address(track, s, 33, 3.9)),
    );
  }
  const curve = new T.CatmullRomCurve3(nodes);
  curve.arcLengthDivisions = 900;
  const length = curve.getLength(),
    up = new T.Vector3(0, 1, 0);
  const orientation = new T.Quaternion(),
    rotation = new T.Matrix4();
  const origin = new T.Vector3();
  const { box, fit, build } = assembly();
  const cube = new T.BoxGeometry();
  function segment(t) {
    const p = curve.getPointAt(t);
    const d = curve.getTangentAt(t);
    rotation.lookAt(d, origin, up);
    orientation.setFromRotationMatrix(rotation);
    rotation.setPosition(p);
    return p;
  }
  for (let i = 0; i < spans; i++) {
    const p = segment((i + 0.5) / spans);
    function bar(x, y, w, h, depth, c, l) {
      const m = new T.Matrix4()
        .makeScale(w, h, depth)
        .setPosition(x, y, 0)
        .premultiply(rotation);
      fit(cube, c, l, m);
    }
    const depth = length / spans + 0.26;
    bar(0, -1.7, 6, 2.84, depth, steel, 0.21);
    for (let side of [-1, 1]) {
      bar(1.24 * side, -0.14, 0.3, 0.32, depth, steel, 0.34);
      bar(2.96 * side, -0.48, 0.45, 0.97, depth, ink, 0.47);
      bar(3.21 * side, -0.59, 0.16, 0.2, depth, mint, 0.92);
    }
    if (i % 6 === 1) {
      box(p.x, p.y / 2 - 1, p.z, 2.76, p.y - 2, 2.76, steel, 0.24);
      bar(0, -3, 6.2, 1.72, 2.94, ink, 0.23);
    }
    if (i < 6 || i >= spans - 6) {
      for (let side of [-1, 1])
        bar(side * 4.19, 4, 2.1, 10.39, depth, ink, 0.58);
      bar(0, 8, 11.3, 2.7, depth, steel, 0.59);
      if (i === 5 || i === spans - 6)
        bar(0, 8, 11.75, 0.46, depth + 0.2, red, 1.61);
      if (!i || i === spans - 1) bar(0, 4, 10, 10, 0.26, ink);
    }
  }
  cube.dispose();
  group.add(new T.Mesh(build(), material));
  const body = car(false),
    front = car(true);
  const fleet = [];
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 8; i++) {
      const mesh = new T.Mesh(i === 0 ? front : body, material);
      group.add(mesh);
      fleet.push({ mesh, offset: length * (0.028 + 0.5 * j) - 18.5 * i });
      cars.push(mesh.position);
    }
  }
  return (seconds) => {
    for (const { mesh, offset } of fleet) {
      const s = T.MathUtils.euclideanModulo(48 * seconds + offset, length);
      mesh.visible = s > 11 && s < length - 11;
      mesh.position.copy(segment(s / length));
      mesh.quaternion.copy(orientation);
    }
  };
}
