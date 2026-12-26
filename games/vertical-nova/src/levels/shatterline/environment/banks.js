import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { coilPower, inductionBanks } from '../driver.js';
import { finishShatterlineMaterial } from './materials.js';

// The road carries the two cantilevered halves. Keep the inner edge outside
// both the physical containment rail and the full-width landing trajectory.
// Only the housings carry load. The smaller vanes and lamps seat against them.
function buildBank(track, bank, emit) {
  const frame = track.sample(bank.station);
  for (const side of [-1, 1]) {
    const joint = frame.position
      .clone()
      .addScaledVector(frame.right, side * 49)
      .addScaledVector(frame.up, -7);
    const point = (x, y, z) =>
      joint
        .clone()
        .addScaledVector(frame.right, side * x)
        .addScaledVector(frame.up, y)
        .addScaledVector(frame.tangent, z);
    const base = (key, x, y, z, w, h, d, solid = false) =>
      emit(key, point(x, y, z), frame.quaternion, w, h, d, solid);
    base('gunmetal', -13, 0, 0, 37, 4, 18, true);
    base('iron', -11, 2, 0, 32, 1.8, 16, true);
    for (const z of [-6, 6]) base('chalk', -13, 0.3, z, 36, 5, 2);
    const height = 18 + bank.index * 5;
    const angle = side * (0.26 + bank.index * 0.055);
    const rotation = frame.quaternion
      .clone()
      .multiply(
        new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), angle),
      );
    const fin = (key, x, y, z, w, h, d, solid = false) =>
      emit(
        key,
        new T.Vector3(side * x, y, z).applyQuaternion(rotation).add(joint),
        rotation,
        w,
        h,
        d,
        solid,
      );
    fin('gunmetal', 0, height / 2, 0, 9, height, 15, true);
    fin('chalk', 2, height * 0.52, -0.5, 6.4, height, 18, true);
    fin('iron', -0.8, height * 0.55, -8.3, 3.5, height * 0.88, 1.6);
    fin('oxide', 2, height * 0.73, -0.5, 6.6, 3.4, 18.2);
    for (const z of [-5, 5])
      fin('steel', -4.85, height * 0.6, z, 1.45, height * 0.74, 2.6);
    for (let i = 0; i < 9; i++) {
      const y = height * (0.28 + 0.074 * i);
      fin('copper', -4.68, y, 0, 1.5, height * 0.043, 12);
      fin('hot', -5.47, y, 0, 0.27, height * 0.039, 9.8);
      fin('steel', 3.1, y, -9.7, 2.5, 0.48, 0.65);
    }
    fin('gunmetal', 0.45, height + 0.04, 0, 10, 1.8, 17, true);
    fin('hot', -2.9, height * 0.6, -9.25, 1, height * 0.7, 1);
    fin('chalk', -1, height + 1.4, 0, 8.8, 1.46, 15);
    for (const z of [-4, 0, 4]) fin('iron', -0.2, height + 2, z, 8, 1.5, 2.3);
  }
}

const finishes = {
  gunmetal: 0x293239,
  iron: 0x454744,
  steel: 0x9eabaf,
  chalk: 0xe1d3b8,
  oxide: 0xb34929,
  copper: 0x9c6748,
};
export function createIgnitionBanks(track, materials) {
  const group = new T.Group();
  group.name = 'Shatterline / phased induction banks';
  const frame = new T.MeshStandardMaterial({
    name: 'Shatterline / ceramic induction jaws',
    vertexColors: true,
    roughness: 0.49,
    metalness: 0.36,
  });
  finishShatterlineMaterial(frame);
  materials.add(frame);
  const box = new T.BoxGeometry(),
    matrix = new T.Matrix4(),
    scale = new T.Vector3();
  const banks = inductionBanks(track).map((bank) => {
    const lamp = new T.MeshBasicMaterial({ color: 0x70cff0 });
    materials.add(lamp);
    const pieces = [],
      emitters = [];
    buildBank(track, bank, (key, p, q, w, h, d) => {
      const geometry = box
        .clone()
        .applyMatrix4(matrix.compose(p, q, scale.set(w, h, d)));
      if (key === 'hot') {
        emitters.push(geometry);
        return;
      }
      const tint = new T.Color(finishes[key]);
      const colors = new Float32Array(geometry.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
      geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
      pieces.push(geometry);
    });
    const mount = new T.Group();
    for (const [list, material] of [
      [pieces, frame],
      [emitters, lamp],
    ]) {
      const mesh = new T.Mesh(mergeGeometries(list), material);
      list.forEach((g) => g.dispose());
      mesh.castShadow = mesh.receiveShadow = material === frame;
      mount.add(mesh);
    }
    mount.name = bank.jumpId + ' / armature ' + bank.index;
    group.add(mount);
    return { bank, lamp, mount };
  });
  box.dispose();
  return {
    group,
    update(state, reduced) {
      for (const { bank, lamp, mount } of banks) {
        const power = coilPower(bank, state);
        mount.visible = Math.abs(state.distance - bank.station) < 4500;
        lamp.color.setRGB(
          0.14 + power * (reduced ? 0.35 : 1.2),
          0.54 + power * (reduced ? 0.46 : 2.45),
          0.8 + power * (reduced ? 0.55 : 3.2),
        );
      }
    },
  };
}

export function bankTriangles(track) {
  const result = [],
    box = new T.BoxGeometry(),
    matrix = new T.Matrix4(),
    scale = new T.Vector3();
  for (const bank of inductionBanks(track)) {
    buildBank(track, bank, (_, p, q, w, h, d, solid) => {
      if (!solid) return;
      matrix.compose(p, q, scale.set(w, h, d));
      const pos = box.attributes.position,
        ix = box.index.array;
      const verts = Array.from({ length: pos.count }, (_, i) =>
        new T.Vector3()
          .fromBufferAttribute(pos, i)
          .applyMatrix4(matrix)
          .toArray(),
      );
      for (let i = 0; i < ix.length; i += 3)
        result.push({
          id: 'shatterline-' + bank.jumpId + '-coil-' + bank.index,
          kind: 'structure',
          points: [verts[ix[i]], verts[ix[i + 1]], verts[ix[i + 2]]],
        });
    });
  }
  box.dispose();
  return result;
}
