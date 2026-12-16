import * as T from 'three';
import {
  beveledBoxGeometry,
  buildMeridianGallery,
  buildMeridianBearing,
} from '@worldkit/environment/industrial';
import { finishUmbraMaterial } from './materials.js';

// Keep plumb landmarks away from the inverted road. The wide quay at the
// first landing faces west. A smaller, much taller tower marks the second.
export function meridianParts(layout) {
  const parts = [];
  function place(name, root) {
    return (finish, center, size, rotation = [0, 0, 0]) => {
      const matrix = new T.Matrix4()
        .compose(
          new T.Vector3(...center),
          new T.Quaternion().setFromEuler(new T.Euler(...rotation)),
          new T.Vector3(...size),
        )
        .premultiply(root);
      parts.push({ name, finish, matrix });
    };
  }
  function gallery(name, at, yaw, scale, heights) {
    const frame = new T.Matrix4()
      .makeRotationY(yaw)
      .scale(new T.Vector3().setScalar(scale))
      .setPosition(...at);
    buildMeridianGallery(place(name, frame), heights);
  }
  gallery(
    'Lensward retaining quay',
    [728, 154, 175],
    -Math.PI / 2,
    1.15,
    [61, 88, 135, 154, 84, 54],
  );
  gallery('Knot counterweight', [249, 331, 100], -0.82, 0.73, [72, 162]);
  gallery(
    'Meridian gatehouse',
    [23, 71, 296],
    Math.PI,
    0.88,
    [67, 125, 90, 50],
  );
  const lens = layout.find((s) => s.role === 'tilted-lens');
  buildMeridianBearing(place('Meridian lens carrier', lens.matrix));
  const seat = lens.matrix
    .clone()
    .multiply(new T.Matrix4().makeTranslation(0, -135, -10));
  buildMeridianGallery(place('Lens mounting pier', seat), [45, 32, 42]);
  return parts;
}

export function createMeridianWorks(layout, atlas) {
  const group = new T.Group();
  group.name = 'Umbra / meridian galleries and optical bearing';
  const parts = meridianParts(layout);
  const stone = beveledBoxGeometry(1, 1, 1, 0.056);
  const box = new T.BoxGeometry(1, 1, 1);
  const finish = (kind, color, roughness, metalness) =>
    finishUmbraMaterial(
      new T.MeshStandardMaterial({ color, roughness, metalness }),
      kind,
      atlas,
    );
  const materials = {
    stone: finish('stone', 0xc5bbab, 0.86, 0.05),
    iron: finish('graphite', 0x394756, 0.62, 0.43),
    alloy: finish('metal', 0x96a4ad, 0.39, 0.7),
    warm: new T.MeshStandardMaterial({
      color: 0xf4a854,
      emissive: 0xff8b32,
      emissiveIntensity: 3.3,
    }),
  };
  for (const [kind, material] of Object.entries(materials)) {
    const members = parts.filter((p) => p.finish === kind);
    const mesh = new T.InstancedMesh(
      kind === 'stone' ? stone : box,
      material,
      members.length,
    );
    mesh.name = 'Meridian / ' + kind;
    members.forEach(({ matrix }, i) => mesh.setMatrixAt(i, matrix));
    mesh.castShadow = mesh.receiveShadow = kind !== 'warm';
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  return {
    group,
    dispose() {
      for (const material of Object.values(materials)) material.dispose();
      stone.dispose();
      box.dispose();
    },
  };
}
