import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Register to broken-halo's five runs of voussoirs. Their XY centres, 0.5°
// joints, 8.5 m half depth and alternating bronze spurs are the anchor datums.
const runs = [
  [8, 53],
  [69, 125],
  [144, 192],
  [208, 249],
  [266, 333],
];
const bronze = '#ba7644',
  gold = '#ecc480',
  light = '#ffe5a5',
  patina = '#7a9280';
const up = new T.Vector3(0, 1, 0);

function batch(group, name, metalness, roughness) {
  const parts = [];
  return {
    add(g, angle, tint) {
      const c = new T.Color(tint);
      const rgb = new Float32Array(g.attributes.position.count * 3);
      // Dark sheltered metal at the roots, lighter worn rims. Vary the
      // oxidation with each casting rather than repeating an identical tile.
      const { position } = g.attributes;
      const wear = new T.Color();
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i),
          y = position.getY(i),
          z = position.getZ(i);
        const stain =
          0.13 * Math.sin(43 * angle + x * 0.97 + y * 0.48) +
          0.14 * Math.sin(7 * angle + y * 1.4 - z);
        const rim = T.MathUtils.smoothstep(-z, 8.9, 12.7);
        wear
          .copy(c)
          .multiplyScalar(0.83 + stain + 0.34 * rim)
          .toArray(rgb, i * 3);
      }
      g.setAttribute('color', new T.BufferAttribute(rgb, 3));
      parts.push(g.rotateZ(angle));
    },
    finish() {
      const mesh = new T.Mesh(
        mergeGeometries(parts),
        new T.MeshStandardMaterial({
          name,
          vertexColors: true,
          metalness,
          roughness,
        }),
      );
      parts.forEach((part) => part.dispose());
      mesh.name = name;
      mesh.receiveShadow = true;
      group.add(mesh);
    },
  };
}

/** Raised metalwork and broken masonry for the existing ring, in local metres.
 * Within each block use radial distance, tangential offset, then axial depth. */
export function createHaloDetails() {
  const group = new T.Group();
  group.name = 'Halo / broken coronet';
  const metal = batch(group, 'Halo / chased bronze and gilt ribs', 0.36, 0.29);
  const stone = batch(group, 'Halo / fractured limestone', 0.04, 0.88);
  const rod = (angle, start, end, radius, tip, tint, target = metal) => {
    const a = new T.Vector3(...start),
      b = new T.Vector3(...end);
    const line = b.clone().sub(a);
    const g = new T.CylinderGeometry(tip, radius, line.length(), 6);
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(up, line.normalize()),
    );
    g.translate(...a.lerp(b, 0.5).toArray());
    target.add(g, angle, tint);
  };
  const arc = (angle, points, radius, tint) => {
    const curve = new T.CatmullRomCurve3(
      points.map((p) => new T.Vector3(...p)),
    );
    metal.add(new T.TubeGeometry(curve, 8, radius, 5), angle, tint);
  };

  for (const [start, end] of runs) {
    const count = Math.round((end - start) / 7);
    const step = (end - start) / count;
    for (let i = 0; i < count; i++) {
      const angle = T.MathUtils.degToRad(start + (i + 0.5) * step);
      const half = Math.tan(T.MathUtils.degToRad(step * 0.5 - 0.31));
      const moulding = (r, z, w, d, tint) => {
        const g = new T.BoxGeometry(w, 2 * (r - w * 0.5) * half, d);
        metal.add(g.translate(r, 0, z), angle, tint);
      };
      // Tie the original pale coping and both forward bronze courses to
      // the backing stone. Stop each return short of the daylight joint.
      moulding(109, 0, 1.55, 20, bronze);
      moulding(118.4, -9.52, 1.32, 2.8, bronze);
      moulding(118.4, -13.04, 0.76, 0.54, gold);
      moulding(106.72, -4.1, 1.25, 2.2, bronze);
      moulding(106.04, -4.1, 0.42, 0.89, gold);
      moulding(113.88, -8.65, 7.27, 0.82, patina);
      // A pair of opposed lancets rises from the patinated backing plate.
      const toe = 112 * half - 0.73;
      for (const sign of [-1, 1]) {
        const root = 114 + sign * 3.38;
        arc(
          angle,
          [
            [114, -toe, -9],
            [root, -2, -10.1],
            [root, 2, -10.1],
            [114, toe, -9],
          ],
          0.46,
          gold,
        );
      }
      rod(angle, [114, 0, -8.8], [114, 0, -11.62], 2.07, 1.55, bronze);
      rod(angle, [114, 0, -11.45], [114, 0, -12.46], 1.39, 0.87, gold);
      rod(
        angle,
        [114, 0, -12.33],
        [114, 0, i % 2 === 0 ? -13.49 : -12.93],
        0.8,
        0.58,
        light,
      );
      if (i % 2 !== 0) continue;
      // The gilded face strap clamps around the existing stone spur. Two
      // open ribs return through the air to individual feet on the crown.
      rod(angle, [118.4, 0, -11.88], [118.4, 0, -14.5], 2.4, 1.5, gold);
      rod(angle, [118.4, 0, -14.36], [118.4, 0, -15.05], 1.14, 0.85, patina);
      rod(angle, [118.4, 0, -14.96], [118.4, 0, -15.43], 0.63, 0.32, light);
      rod(angle, [124, 0, -12], [124, 0, 0], 1.06, 1.65, bronze);
      rod(
        angle,
        [130, 0, 0],
        [i % 4 === 0 ? 138 : 134, 0, 0],
        1.85,
        0.25,
        gold,
      );
      for (const sign of [-1, 1]) {
        const foot = sign * (121 * half - 1.2);
        arc(
          angle,
          [
            [121, foot, -3.4],
            [125, foot * 0.77, -3.8],
            [128.5, sign * 1.7, -3.1],
            [131, 0, -0.48],
          ],
          0.72,
          gold,
        );
      }
    }

    // Fractures grow out of the cut planes, leaving the centre of every gap
    // clear. Stagger the torn reinforcement and expose a different edge at
    // each break. The three original tethers still cross open sky.
    for (const [deg, sign] of [
      [start, -1],
      [end, 1],
    ]) {
      const a = T.MathUtils.degToRad(deg);
      for (let i = 0; i < 3; i++) {
        const r = 109.4 + 4.88 * i;
        const reach = 2.75 + ((deg + 3 * i) % 5);
        rod(
          a,
          [r, -sign * 2.1, 0],
          [r + sign * 0.81, sign * reach, -4.7 + i * 2.35],
          3.5,
          0.44,
          ['#cfb997', '#a4896e', '#ddc7ac'][i],
          stone,
        );
        rod(
          a,
          [r, -sign * 1.65, 5],
          [r - 0.46, sign * (9 - reach), 4.72],
          2.77,
          0.72,
          '#8c7560',
          stone,
        );
      }
      rod(a, [124, 0, -10], [124, 0, -1], 1.46, 1.86, bronze);
      rod(a, [124, 0, -3], [120, -sign * 2.7, -2], 1.91, 2.53, bronze);
      arc(
        a,
        [
          [111, -sign * 2, -7],
          [110, sign * 1.6, -8.8],
          [110.6, sign * 4, -8.1],
          [113, sign * 6.9, -7],
        ],
        0.59,
        bronze,
      );
    }
  }
  metal.finish();
  stone.finish();
  return group;
}
