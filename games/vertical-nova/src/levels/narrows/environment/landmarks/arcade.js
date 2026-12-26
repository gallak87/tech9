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
  const { box, fit, build } = assembly();
  const pane = new T.PlaneGeometry();
  const coat = new T.LatheGeometry(
    [
      [0.2, 0],
      [0.29, 0.79],
      [0.35, 1.26],
      [0.12, 1.35],
    ].map(([x, y]) => new T.Vector2(x, y)),
    4,
  );
  const head = new T.LatheGeometry(
    [
      [0.04, 0],
      [0.18, 0.15],
      [0.17, 0.34],
      [0, 0.43],
    ].map(([x, y]) => new T.Vector2(x, y)),
    5,
  );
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

      const middle = (s + next) / 2;
      const drive = track.sample(middle);
      const sightLine = drive.position.y + side * 29 * Math.tan(drive.roll);
      const front = address(track, middle, 0);
      const yaw = Math.atan2(front.elements[8], front.elements[10]);
      const pose = new T.Matrix4();
      const origin = new T.Vector3();
      const facing = new T.Matrix4().makeRotationY((-side * Math.PI) / 2);
      const scale = new T.Vector3();

      // Shop coordinates are depth from the road centre, height above the
      // street and distance along this bay. Keep cabinets square to the floor.
      function at(x, y, z) {
        origin.set(side * x, 0, z).applyMatrix4(front);
        origin.y = y;
        return pose.copy(front).setPosition(origin);
      }
      function cabinet(x, y, z, w, height, d, tint, light = 0, angle = 0) {
        at(x, y, z);
        box(origin.x, y, origin.z, w, height, d, tint, light, 0, yaw + angle);
      }
      function panel(x, y, z, w, height, tint, light) {
        fit(
          pane,
          tint,
          light,
          at(x, y, z)
            .multiply(facing)
            .scale(scale.set(w, height, 1)),
        );
      }

      for (let j = 0; j < levels; j++) {
        const h = j * storey;
        const key = 13 * i + 7 * j + side + 1;
        const window = [
          ivory,
          0x6fa1ad,
          0xffc67c,
          0xd36a7c,
          0xff9463,
          0x72bcb2,
        ][key % 6];
        const light = 0.48 + 0.22 * Math.cos(i * 8 + j * 2);
        const near = Math.abs(h - sightLine) < 16;
        bay(32.4 * side, h, 13.6, 1, 0x3f2935, 0.27, -0.4);
        bay(25.72 * side, h, 0.42, 0.8, pearl, 0.66);
        bay(
          25.52 * side,
          h - 0.35,
          0.22,
          0.21,
          j % 3 === 0 ? pink : gold,
          1.81,
        );
        bay(25.8 * side, h + 0.94, 0.24, 0.92, ink, 0.73);
        bay(25.75 * side, h + 1.47, 0.36, 0.16, ivory, 1.07);

        // Light the back of the display case behind the transom. Keep the
        // detailed lower cabinets and menus close to the banked sight line.
        const width = side > 0 ? 16.9 : 12.6;
        const trim = key % 3 === 0 ? 0x194953 : 0x512937;
        panel(35.7, h + 3.94, 0, width, 6.84, window, light);
        cabinet(33.8, h + 6.4, 0, 4.5, 1.84, width, trim, 0.39);
        panel(31.52, h + 6.91, 0, width - 0.5, 0.19, window, 1.82);
        cabinet(32.7, h + 3.09, 0, 0.35, 5.26, 0.26, ink, 0.25);
        if (!near) continue;
        for (const z of [-0.31, 0.31]) {
          cabinet(32.7, h + 3.09, z * width, 0.29, 5.26, 0.23, ink, 0.23);
          cabinet(
            33.64,
            h + 1.04,
            z * width,
            2.4,
            1.16,
            width * 0.29,
            bronze,
            0.26,
          );
          panel(32.38, h + 1.39, z * width, width * 0.28, 0.16, window, 1.17);
        }
        cabinet(32.7, h + 4.43, 0, 0.32, 0.19, width, trim, 0.29);
        panel(
          31.52,
          h + 5.85,
          0,
          width - 0.4,
          0.22,
          key % 2 === 0 ? pink : ivory,
          1.15,
        );
        if (key % 3 !== 0) {
          const z = key % 2 === 0 ? 3.85 : -3.85;
          cabinet(28.66, h + 6.85, z, 0.13, 1.16, 0.12, bronze, 0.32);
          cabinet(28.66, h + 4.56, z, 1.41, 3.77, 0.32, ink, 0.36, side * 0.33);
          sign(
            key % 8,
            1.19,
            at(28.66, h + 4.56, z)
              .multiply(new T.Matrix4().makeRotationY(Math.PI + 0.33 * side))
              .multiply(new T.Matrix4().makeTranslation(0, 0, 0.2)),
          );
        }

        // Spectators gather in twos and threes along the warm shop windows.
        if (key % 4 === 0) continue;
        const count = 2 + (key % 2);
        for (let n = 0; n < count; n++) {
          const a = key * 1.37 + n * 2.7;
          const size = 1 + 0.113 * Math.sin(2.35 * a);
          const x = 27.28 + 0.49 * Math.cos(a);
          const z = (n - 1) * 0.92 + 2.51 * Math.sin(key);
          const tint = [ink, 0x812b52, 0x244d63, 0x913b28, 0x2a1f35][
            (key + n) % 5
          ];
          fit(
            coat,
            tint,
            0.19,
            at(x, h + 0.5, z).scale(scale.set(0.81, size, 1)),
          );
          fit(
            head,
            0x37202b,
            0.19,
            at(x - 0.06, h + 0.5 + 1.32 * size, z).scale(scale.set(1, size, 1)),
          );
        }
      }

      // Carry bay 13's two lightboxes one column past the skybridge braces.
      if ([1, 4, 7, 10, 14, 16].includes(i)) {
        const shop = i === 14 ? 13 : i;
        const height = 35 + 1.45 * shop + side * 6;
        cross(27.89 * side, height, 6.1, 1.23, 0.56, bronze, 0.3);
        const blade = address(track, s, 23.63 * side);
        blade.elements[13] = height;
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
        sign(8 + ((shop + 1 + side) % 8), 6.1, blade);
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
  pane.dispose();
  coat.dispose();
  head.dispose();
  group.add(new T.Mesh(build(), material));
}
