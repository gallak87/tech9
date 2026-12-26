import * as T from 'three';
import { LAMP, GOLD, TILE, SLATE } from './village-material.js';

const paint = new Map();
function pigment(code) {
  if (!paint.has(code)) paint.set(code, new T.Color(code));
  return paint.get(code);
}

// Bake one opaque mesh per hillside. Local +Z faces the water or the road,
// and the plaza surface is y=0. The shader uses meters except on paper panels.
export function createWard() {
  const positions = [],
    normals = [],
    colors = [],
    finish = [],
    shell = [],
    trim = [];
  let indices = shell;
  // Keep the silhouette and lit rooms resident. Append small fittings so
  // distant districts can skip them without swapping geometry or materials.
  function closeUp(append) {
    indices = trim;
    append();
    indices = shell;
  }
  const ab = new T.Vector3(),
    ac = new T.Vector3();
  let lot, cs, sn;
  function place(site, turn = 0) {
    lot = site;
    cs = Math.cos(lot.yaw + turn);
    sn = Math.sin(lot.yaw + turn);
  }
  function face(a, b, c, d, code, type, uv) {
    const start = positions.length / 3;
    ab.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    ac.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    ab.cross(ac).normalize();
    const nx = Math.round(127 * (ab.x * cs + ab.z * sn)),
      ny = Math.round(127 * ab.y),
      nz = Math.round(127 * (ab.z * cs - ab.x * sn));
    const p = pigment(code);
    const vertex = ([x, y, z], i) => {
      positions.push(
        lot.x + x * cs + z * sn,
        lot.y + y,
        lot.z + z * cs - x * sn,
      );
      normals.push(nx, ny, nz);
      colors.push(
        Math.round(255 * p.r),
        Math.round(255 * p.g),
        Math.round(255 * p.b),
      );
      finish.push(uv[2 * i], uv[2 * i + 1], type);
    };
    vertex(a, 0);
    vertex(b, 1);
    vertex(c, 2);
    vertex(d, 3);
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }

  // Width and depth are full spans. Heights start at the underside.
  function box(x, y, z, width, h, depth, code, type = 0, columns = 0) {
    const l = x - width / 2,
      r = x + width / 2,
      f = z + depth / 2,
      k = z - depth / 2,
      t = y + h;
    const uv = (w, d) => [0, 0, w, 0, w, d, 0, d];
    const windows = (count, offset) => {
      const first = Math.floor(lot.x * 0.71 + lot.z * 0.37) + offset;
      const row = Math.floor(y);
      return [
        first,
        row,
        first + count,
        row,
        first + count,
        row + 1,
        first,
        row + 1,
      ];
    };
    const wrap = type === LAMP ? 1 : h;
    const u = columns ? windows(columns, 0) : uv(width, wrap);
    const v = columns
      ? windows(Math.round((columns * depth) / width), columns)
      : uv(depth, wrap);
    const top = uv(width, depth);
    face([l, y, f], [r, y, f], [r, t, f], [l, t, f], code, type, u);
    face([r, y, k], [l, y, k], [l, t, k], [r, t, k], code, type, u);
    face([r, y, f], [r, y, k], [r, t, k], [r, t, f], code, type, v);
    face([l, y, k], [l, y, f], [l, t, f], [l, t, k], code, type, v);
    face(
      [l, t, f],
      [r, t, f],
      [r, t, k],
      [l, t, k],
      code,
      columns || type === LAMP ? 0 : type,
      top,
    );
    face([l, y, k], [r, y, k], [r, y, f], [l, y, f], code, 0, top);
  }

  // Ring entries are height, radius. Omit internal endcaps at joints.
  function lathe(x, y, z, rings, n, code, type = 0) {
    const full = Math.PI * 2;
    function point(i, [h, r]) {
      const a = (i * full) / n;
      return [x + Math.sin(a) * r, y + h, z + Math.cos(a) * r];
    }
    const last = rings.at(-1)[0];
    for (let i = 0; i < n; i++) {
      const span = (full * rings[0][1]) / n;
      for (let j = 1; j < rings.length; j++) {
        const a = rings[j - 1],
          b = rings[j];
        const s = type === LAMP ? 1 / last : 1;
        face(
          point(i, a),
          point(i + 1, a),
          point(i + 1, b),
          point(i, b),
          code,
          type,
          [
            span * i,
            a[0] * s,
            span * (i + 1),
            a[0] * s,
            span * (i + 1),
            b[0] * s,
            span * i,
            b[0] * s,
          ],
        );
      }
    }
  }

  function lantern(x, y, z, r) {
    const band = 0x301f1a;
    lathe(
      x,
      y,
      z,
      [
        [0, 0.62 * r],
        [r * 0.44, r],
        [r * 2, r],
        [r * 2.44, 0.62 * r],
      ],
      8,
      0xf39231,
      LAMP,
    );
    lathe(
      x,
      y - 0.24 * r,
      z,
      [
        [0, r * 0.02],
        [0, r * 0.62],
        [0.24 * r, r * 0.62],
      ],
      8,
      band,
    );
    lathe(
      x,
      y + 2.44 * r,
      z,
      [
        [0, r * 0.62],
        [0.24 * r, r * 0.62],
        [0.24 * r, r * 0.02],
      ],
      8,
      band,
    );
  }

  // Four concave tiled slopes, flared at the corners. Carry the raised hip
  // from the ridge down to each tip. The fascia curves with the tile courses.
  function roof(y, width, depth, rise, curl, trim, detail, center = 0) {
    const half = Math.min(width, depth) * 0.5 - 0.23;
    const rows = detail ? (width > 40 ? 4 : 3) : 2,
      cols = 2 * rows;
    for (let i = 0; i < 4; i++) {
      const side = i < 2 ? 1 : -1;
      const a = (i % 2 ? depth : width) / 2,
        b = (i % 2 ? width : depth) / 2;
      function point(u, t, offset = 0) {
        const x = side * u * (a - t * half),
          z = side * (b - t * half);
        const h =
          y +
          rise * t * (0.4 + 0.6 * t) +
          curl * u ** 4 * (1 - t) ** 2 +
          offset;
        return i % 2 ? [z + center, h, -x] : [x + center, h, z];
      }
      for (let j = 0; j < cols; j++) {
        const l = (2 * j) / cols - 1,
          r = (2 * (j + 1)) / cols - 1;
        for (let k = 0; k < rows; k++) {
          const s = k / rows,
            t = (k + 1) / rows;
          const d = a - s * half,
            e = a - t * half;
          face(
            point(l, s),
            point(r, s),
            point(r, t),
            point(l, t),
            SLATE,
            TILE,
            [
              l * d,
              s * half,
              r * d,
              s * half,
              r * e,
              t * half,
              l * e,
              t * half,
            ],
          );
        }
        const lip = detail ? 0.52 : 0.32;
        face(
          point(l, 0, -lip),
          point(r, 0, -lip),
          point(r, 0),
          point(l, 0),
          trim,
          0,
          [l * a, 0, r * a, 0, r * a, lip, l * a, lip],
        );
        face(
          point(l, 0.58, -lip),
          point(r, 0.58, -lip),
          point(r, 0, -lip),
          point(l, 0, -lip),
          0x52251a,
          0,
          [l * a, half, r * a, half, r * a, 0, l * a, 0],
        );
        if (detail)
          face(
            point(l, 0),
            point(r, 0),
            point(r, 0, 0.13),
            point(l, 0, 0.13),
            0xd99842,
            GOLD,
            [l * a, 0, r * a, 0, r * a, 0.13, l * a, 0.13],
          );
      }
      if (detail)
        for (let k = 0; k < rows; k++) {
          const s = k / rows,
            t = (k + 1) / rows;
          const u = 1 - 0.36 / (a - s * half),
            v = 1 - 0.36 / (a - t * half);
          face(
            point(u, s),
            point(1, s, 0.45),
            point(1, t, 0.45),
            point(v, t),
            0x544849,
            0,
            [0, 0, 0.4, 0, 0.4, 4, 0, 4],
          );
        }
    }
    box(
      center,
      y + rise - 0.06,
      0,
      width - 2 * half + 0.33,
      detail ? 0.54 : 0.36,
      depth - 2 * half + 0.33,
      0x393036,
    );
  }
  function lintel(half, y, h, depth, lift, code, type) {
    const v = depth / 2;
    const uv = [0, 0, half / 6, 0, half / 6, h, 0, h];
    for (let j = -6; j < 6; j++) {
      const a = (half * j) / 6,
        b = (half * (j + 1)) / 6;
      const l = y + lift * (j / 6) ** 4,
        r = y + lift * ((j + 1) / 6) ** 4;
      face([a, l, v], [b, r, v], [b, r + h, v], [a, l + h, v], code, type, uv);
      face(
        [b, r, -v],
        [a, l, -v],
        [a, l + h, -v],
        [b, r + h, -v],
        code,
        type,
        uv,
      );
      face(
        [a, l + h, v],
        [b, r + h, v],
        [b, r + h, -v],
        [a, l + h, -v],
        code,
        type,
        uv,
      );
      face([a, l, -v], [b, r, -v], [b, r, v], [a, l, v], code, type, uv);
      if (j === -6)
        face(
          [a, l, -v],
          [a, l, v],
          [a, l + h, v],
          [a, l + h, -v],
          code,
          type,
          uv,
        );
      if (j === 5)
        face(
          [b, r, v],
          [b, r, -v],
          [b, r + h, -v],
          [b, r + h, v],
          code,
          type,
          uv,
        );
    }
  }
  function mesh(material, name) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute(
      'position',
      new T.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute(
      'normal',
      new T.Int8BufferAttribute(normals, 3, true),
    );
    geometry.setAttribute('color', new T.Uint8BufferAttribute(colors, 3, true));
    geometry.setAttribute('finish', new T.Float32BufferAttribute(finish, 3));
    geometry.setIndex(shell.concat(trim));
    geometry.computeBoundingBox();
    const object = new T.Mesh(geometry, material);
    object.userData.shellCount = shell.length;
    object.name = name;
    object.castShadow = object.receiveShadow = true;
    object.matrixAutoUpdate = false;
    return object;
  }
  return { place, box, lathe, roof, lantern, lintel, mesh, closeUp };
}
