import * as T from 'three';
import { address, assembly } from './assembly.js';

const gold = 0xffb454,
  pink = 0xfb367c,
  mint = 0x38efde,
  ivory = 0xffe8b0;
const ink = 0x181832,
  bronze = 0x76504e,
  pearl = 0xd0957b;

export function createArcade(track, group, material, sign) {
  const { box, build } = assembly();
  const { arcade, train } = track.landmarks;
  const station = (i) => T.MathUtils.lerp(arcade, train - 120, i / 18);
  const levels = 10,
    storey = 7.9;
  const start = new T.Vector3(),
    end = new T.Vector3();
  // Keep all ten floors horizontal across the bank. Set out each shop front
  // from the actual chord between neighbouring columns of the curved atrium.
  for (let i = 0; i < 18; i++) {
    const s = station(i),
      next = station(i + 1);
    function bay(x, h, w, b, c, l = 0, trim = 0) {
      start.setFromMatrixPosition(address(track, s, x));
      end.setFromMatrixPosition(address(track, next, x));
      const dx = end.x - start.x,
        dz = end.z - start.z;
      box(
        start.x + dx / 2,
        h,
        start.z + dz / 2,
        w,
        b,
        Math.hypot(dx, dz) - trim,
        c,
        l,
        0,
        Math.atan2(dx, dz),
      );
    }
    function cross(x, h, w, b, d, c, l = 0, angle = 0) {
      const matrix = address(track, s, x);
      const p = start.setFromMatrixPosition(matrix);
      box(
        p.x,
        h,
        p.z,
        w,
        b,
        d,
        c,
        l,
        0,
        Math.atan2(matrix.elements[8], matrix.elements[10]),
        angle,
      );
    }
    for (let side of [-1, 1]) {
      if (i === 0) {
        cross(36.4 * side, 41, 22.6, 82.1, 2.52, ink, 0.55);
        cross(35.3 * side, 41, 18.3, 82.3, 3.01, bronze, 0.42);
        cross(26 * side, 41, 1.5, 82.6, 3.27, pink, 2.11);
        for (let j = 0; j < 6; j++)
          cross(
            (29 + j * 2.81) * side,
            41,
            0.57,
            80,
            3.24,
            j % 2 === 1 ? gold : pearl,
            1.21,
          );
      }
      bay(43 * side, 41, 8.4, 82, ink, 0.5, -0.8);
      cross(39 * side, 42, 2.5, 84, 2.3, bronze, 0.17);
      cross(37.8 * side, 42, 0.32, 84, 0.27, gold, 1.42);
      cross(29.9 * side, 40, 2, 80, 1.6, bronze, 0.28);
      cross(28.9 * side, 40, 0.25, 80, 1.37, pearl, 0.57);
      for (let j = 0; j < levels; j++) {
        const h = j * storey;
        const window = [
          ivory,
          0x698a91,
          0xffcd75,
          0xa45079,
          0xff936d,
          0x5ba7aa,
        ][(i + 3 * j + side + 1) % 6];
        const light = 0.43 + 0.22 * Math.cos(i * 8 + j * 2);
        bay(32.4 * side, h, 13.6, 1, bronze, 0.29, -0.4);
        bay(25.72 * side, h, 0.42, 0.8, pearl, 0.66);
        bay(
          25.52 * side,
          h - 0.35,
          0.22,
          0.21,
          j % 3 === 0 ? pink : gold,
          1.81,
        );
        bay(25.8 * side, h + 1.4, 0.24, 1.67, ink, 0.73);
        bay(25.75 * side, h + 2.27, 0.36, 0.16, ivory, 1.26);
        bay(38.5 * side, h + 3.8, 1.5, 6.3, window, light, 2.3);
        bay(37.48 * side, h + 6.8, 0.5, 0.32, window, 2.18, 2.8);
        // A darker mezzanine mullion, display plinth and silhouettes behind glass.
        const m = address(track, (s + next) / 2, 37.72 * side);
        const p = start.setFromMatrixPosition(m);
        const yaw = Math.atan2(m.elements[8], m.elements[10]);
        box(p.x, h + 3.8, p.z, 1, 6.4, 0.37, ink, 0.12, 0, yaw);
        box(p.x, h + 1.47, p.z, 3.67, 1.75, 11.2, bronze, 0.37, 0, yaw);
        for (let a of [-1, 1]) {
          box(
            p.x + a * 3.64 * Math.sin(yaw),
            h + 3.22,
            p.z + a * 3.64 * Math.cos(yaw),
            1.87,
            2.83,
            1.46,
            a === 1 ? ink : bronze,
            0.21,
            0,
            yaw,
          );
        }
      }
      if (i % 3 === 1) {
        cross(
          27.89 * side,
          35 + 1.45 * i + side * 6,
          6.1,
          1.23,
          0.56,
          bronze,
          0.3,
        );
        const blade = address(track, s, 23.63 * side);
        blade.elements[13] = 35 + 1.45 * i + side * 6;
        blade.multiply(new T.Matrix4().makeRotationY(Math.PI + 1.04 * side));
        const m = blade
          .clone()
          .multiply(new T.Matrix4().makeTranslation(0, 0, -0.55));
        // Position the backplate and sign in exactly the same frame.
        const centre = start.setFromMatrixPosition(m);
        box(
          centre.x,
          centre.y,
          centre.z,
          6.47,
          18.87,
          0.87,
          ink,
          0.5,
          0,
          Math.atan2(m.elements[8], m.elements[10]),
        );
        sign(8 + ((i + 1 + side) % 8), 6.1, blade);
      }
    }
    // Two skybridges with a lower illuminated soffit. Keep the road and
    // rolled chase camera clear through the inside and outside edges.
    if (i === 3 || i === 13) {
      const h = i === 3 ? 55.3 : 71.1;
      cross(0, h, 60, 2, 9.98, bronze, 0.43);
      cross(0, h + 4.25, 60, 6.57, 9, ivory, 0.46);
      cross(0, h + 7.91, 60, 1, 9.98, bronze, 0.52);
      for (let k = -26; k <= 26; k += 4)
        cross(k, h + 4.18, 0.41, 6.67, 9.7, ink);
      cross(0, h - 1.13, 60, 0.47, 1.46, mint, 1.95);
      cross(0, h + 0.2, 60, 0.59, 10.15, pink, 1.45);
      for (let a of [-1, 1]) {
        cross(23 * a, h - 4, 11, 0.74, 2.61, bronze, 0.38, -0.71 * a);
      }
    }
    bay(0, 82, 82, 1.96, ink, 0.63, -2.7);
    cross(0, 80, 81, 2.41, 2.1, pearl, 0.42);
    cross(0, 78.83, 51, 0.42, 0.62, ivory, 1.49);
  }
  group.add(new T.Mesh(build(), material));
}
