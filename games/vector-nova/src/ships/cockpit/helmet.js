import * as T from 'three';
import { assembly, surface } from './pilot-geometry.js';
import { helmetMaterials } from './helmet-materials.js';

const { PI, abs, sin, cos, sqrt } = Math;
const { lerp, smoothstep } = T.MathUtils;

// Cross sections run from the collar to the crown, in jacket millimetres.
// Each ring specifies half width, front reach, and nape reach. Carbon is
// round at both ends. Solar has a chisel chin and recessed temples.
const shapes = {
  carbon: [
    [80, 112, 73],
    [98, 139, 89],
    [112, 154, 106],
    [120, 158, 121],
    [123, 156, 126],
    [118, 142, 122],
    [103, 120, 108],
    [74, 84, 83],
    [39, 43, 48],
    [0, -4, 4],
  ],
  blaze: [
    [89, 154, 70],
    [98, 168, 86],
    [109, 163, 106],
    [115, 156, 122],
    [118, 152, 131],
    [115, 146, 128],
    [100, 127, 112],
    [73, 94, 90],
    [38, 48, 56],
    [0, -4, 4],
  ],
  flux: [
    [90, 131, 72],
    [101, 151, 92],
    [112, 155, 114],
    [119, 158, 125],
    [121, 154, 130],
    [116, 142, 124],
    [98, 118, 105],
    [70, 83, 80],
    [37, 44, 46],
    [0, -2, 2],
  ],
  solar: [
    [91, 164, 83],
    [101, 176, 105],
    [111, 168, 121],
    [115, 157, 134],
    [120, 151, 138],
    [119, 148, 132],
    [101, 129, 119],
    [72, 90, 98],
    [37, 39, 64],
    [0, -13, 13],
  ],
};
const levels = [126, 142, 179, 222, 262, 304, 338, 362, 375, 380];

// Height and width of the opening are independent of the shell. Profile the
// wrap at the temples and move the bottom edge up over each cheek.
function aperture(id, u, v) {
  const curve = (v - 0.5) * PI;
  const t = sin(curve);
  const round = (power) => 1 - sqrt(Math.max(0, 1 - t ** power));
  let a, bottom, top;
  if (id === 'carbon') {
    a = u * (1.26 + 0.11 * t - 0.32 * round(4));
    bottom = 141 + 79 * smoothstep(abs(a), 0.02, 1.57);
    top = 305 - 25 * (a / 1.38) ** 2;
  } else if (id === 'flux') {
    a = u * (1.43 + 0.06 * t - 0.7 * round(2));
    bottom = 165 + 44 * (a / 1.43) ** 2;
    top = 303 - 26 * (a / 1.43) ** 2;
  } else if (id === 'blaze') {
    a = u * (1.36 + 0.071 * t - 0.18 * round(6));
    bottom = 188 + 35 * (a / 1.38) ** 2;
    top = 296 - 7 * (a / 1.38) ** 4;
  } else {
    a = u * (1.32 - 0.16 * abs(t + 0.07));
    bottom = 177 + 36 * (abs(a) / 1.32) ** 1.5;
    top = 293 + 6 * abs(a) - 7 * (a / 1.32) ** 4;
  }
  return [a, lerp(bottom, top, (t + 1) * 0.5)];
}

function buildShell(body, life, style, materials) {
  const { id } = style;
  const { rubber, satin, chrome, grille, copper } = materials;
  const paint = materials.lacquer(style);
  const { add, tube, finish } = assembly(body, life);
  const rows = shapes[id];
  const solar = id === 'solar';
  const flux = id === 'flux';
  const blaze = id === 'blaze';
  const mold = new T.CatmullRomCurve3(
    rows.map((r) => new T.Vector3(...r)),
    false,
    'catmullrom',
  );
  const section = new T.Vector3(),
    sample = new T.Vector2();
  const ordinate = new T.SplineCurve(levels.map((y, i) => new T.Vector2(i, y)));
  const height = (t) => ordinate.getPoint(t / 9, sample).y;
  // Invert the monotone height curve once at 0.25 mm resolution. This
  // keeps the tangents continuous across the crown and all fitted panels.
  const index = [];
  for (let y = 126; y <= 380; y += 0.25) {
    let low = 0,
      high = 1;
    for (let i = 0; i < 19; i++) {
      const mid = (low + high) / 2;
      if (height(mid * 9) < y) low = mid;
      else high = mid;
    }
    index.push((low + high) / 2);
  }
  function shell(a, y, lift = 0) {
    const row = T.MathUtils.clamp((y - 126) * 4, 0, index.length - 1);
    const t = lerp(index[Math.floor(row)], index[Math.ceil(row)], row % 1);
    const { x: w, y: nose, z: tail } = mold.getPoint(t, section);
    const s = sin(a),
      c = cos(a);
    const jaw = 1 - smoothstep(y, 142, 222);
    const slope = jaw * (1 - c) * (solar ? 24 : 16);
    const bevel = solar ? 0.105 * jaw : 0;
    return [
      (w + lift) * s * (1 + 0.095 * c * c - bevel),
      y + slope,
      (nose - tail) / 2 +
        ((nose + tail) * 0.5 + lift) * c * (1 + 0.075 * s * s) -
        slope * 0.24,
    ];
  }
  function patch(m, cols, rows, point, repeat = 1) {
    const g = surface(cols, rows, point);
    if (repeat !== 1) {
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++)
        uv.setXY(i, uv.getX(i) * repeat, (uv.getY(i) * repeat * rows) / cols);
    }
    add(g, m);
  }
  function edge(m, fn, r, n = 32) {
    tube(
      m,
      Array.from({ length: n + 1 }, (_, i) => fn(i / n)),
      r,
    );
  }
  patch(paint, 112, 54, (u, v) => shell((u - 0.5) * 2 * PI, height(v * 9)));
  patch(rubber, 96, 6, (u, v) =>
    shell((u - 0.5) * 2 * PI, 126 + v * 8, 1.4 + 1.3 * sin(PI * v)),
  );
  patch(rubber, 80, 2, (u, v) => {
    const [x, y, z] = shell((u - 0.5) * 2 * PI, 126, 1.5);
    return [x * v, y - 5 * (1 - v), z * v];
  });

  // A continuous optical surface, including the reflection normals. Keep
  // the lens curvature independent of seams in the injection-moulded shell.
  const curvature = flux ? 29 : blaze ? 19 : solar ? 22 : 26;
  const depth = flux ? 177 : solar ? 169 : 165;
  function glass(u, v, normal) {
    const [a, y] = aperture(id, 2 * u - 1, v);
    const dy = (y - 240) / 100;
    const dome = curvature * dy * dy;
    const w = 132 - dome * 0.87;
    const d = depth - dome;
    const x = sin(a),
      z = cos(a);
    if (normal) {
      // Differentiate the ruled cross-sections analytically. The gradient
      // of the specular reflection stays smooth even at the aperture corners.
      const slope = (2 * curvature * dy) / 100;
      normal
        .set(d * x, slope * (0.87 * d * x * x + w * z * z), w * z)
        .normalize();
    }
    return [w * x, y, 12 + d * z];
  }
  const lens = surface(100, 44, glass);
  const n = new T.Vector3();
  const { uv, normal } = lens.attributes;
  for (let i = 0; i < uv.count; i++) {
    glass(uv.getX(i), uv.getY(i), n);
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  add(lens, materials.visor(style));
  for (const end of [0, 1]) {
    for (const vertical of [false, true]) {
      const point = (t) => (vertical ? [end, t] : [t, end]);
      const path = (t) => glass(...point(t));
      const rail = (t, s) => {
        const [u, v] = point(t);
        const [a, y] = aperture(id, 2 * u - 1, v);
        const overlap = id === 'carbon' ? 0.075 : 0.043;
        const mount = shell(a * (1 + overlap), y + (y - 242) * overlap, 0);

        const p = glass(u, v);
        return p.map((n, i) => lerp(n, mount[i], s));
      };
      const seal = id === 'carbon' ? chrome : flux ? paint : rubber;
      patch(
        id === 'carbon' ? satin : flux ? satin : rubber,
        vertical ? 44 : 100,
        6,
        rail,
      );
      edge(seal, path, flux ? 1.3 : 2.3, vertical ? 20 : 48);
    }
  }

  // An inset honeycomb under a turned return, with a lip that follows
  // the outer shell. Rounded rectangular and trapezoidal ducts share it.
  function intake(point, width, depth) {
    patch(grille, 20, 10, (u, v) => point(u, v, 1.6), width / 10);
    const corners = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      [0, 0],
    ];
    for (let i = 0; i < 4; i++) {
      const line = (t, s) => {
        const [u, v] = corners[i].map((n, j) => lerp(n, corners[i + 1][j], t));
        return point(
          u + (u - 0.5) * s * 0.24,
          v + (v - 0.5) * s * 0.43,
          s <= 0.35
            ? 1.4 + (depth * s) / 0.35
            : (depth + 1.4) * (1 - ((s - 0.35) / 0.65) ** 2),
        );
      };
      patch(paint, 14, 8, line);
      edge(satin, (t) => line(t, 0.22), 0.95, 12);
    }
  }
  function hinge(side, a, y, r) {
    const origin = new T.Vector3(...shell(side * a, y, 4));
    const axis = new T.Vector3(side * sin(a), 0, cos(a) * 0.8).normalize();
    const orient = new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      axis,
    );
    for (const [radius, distance, length, mat] of [
      [r, -2, 10, rubber],
      [r * 0.91, 3, 3, chrome],
      [r * 0.8, 5, 2, satin],
      [r * 0.74, 6.3, 1, chrome],
      [r * 0.18, 7.1, 1, satin],
    ]) {
      const disk = new T.CylinderGeometry(radius * 0.95, radius, length, 40);
      const p = origin.clone().addScaledVector(axis, distance);
      add(disk.applyQuaternion(orient).translate(...p.toArray()), mat);
    }
  }
  if (id === 'carbon') {
    // One continuous band just above the visor and a pair of swept
    // cheek inlays. Unroll by angle and height so the weave keeps its
    // pitch through the tapered ends. Whole turns meet at the nape.
    const weave = materials.carbon();
    function inlay(cols, profile) {
      const coords = [];
      const g = surface(cols, 16, (u, v) => {
        const [a, y] = profile(u, v);
        coords.push((a * 60) / (2 * PI), y / 12.5);
        const bevel = 1 - abs(2 * v - 1) ** 8;
        return shell(a, y, 0.42 + 0.88 * bevel);
      });
      g.setAttribute('uv', new T.Float32BufferAttribute(coords, 2));
      add(g, weave);
    }
    inlay(144, (u, v) => {
      const a = (u - 0.5) * 2 * PI;
      const d = abs(a);
      const lower =
        305 - 18 * smoothstep(d, 0.1, 1.25) - 32 * smoothstep(d, 1.88, PI);
      const upper = 326 + 12 * sin(a) ** 2 - 59 * smoothstep(d, 1.05, PI);
      return [a, lerp(lower, upper, v)];
    });
    for (const side of [-1, 1])
      inlay(60, (u, v) => {
        const t = side > 0 ? u : 1 - u;
        const y = 145 + 63 * t + 6 * sin(PI * t);
        return [side * (0.42 + 2.14 * t), y + 36 * v * sin(PI * t) ** 0.8];
      });
  }

  if (flux) {
    // Flush copper ring across the brow, second spun band enclosing the chin.
    for (const upper of [false, true]) {
      patch(
        copper,
        112,
        14,
        (u, v) => {
          const a = (u - 0.5) * 2 * PI;
          const start = upper
            ? 303 + 22 * sin(a) ** 2 - 50 * smoothstep(abs(a), 1.7, 2.9)
            : 130;
          return shell(
            a,
            start + v * (upper ? 24 : 32),
            1.35 + sin(PI * v) * 0.6,
          );
        },
        2,
      );
    }
  }

  if (solar) {
    // A single swept peak with a continuous rolled lip. The outer ends
    // fold down over the faceted cheeks behind the glass.
    function peak(u, v) {
      const t = abs(2 * u - 1);
      const cheek = smoothstep(t, 0.47, 0.68);
      const high =
        296 +
        12 * smoothstep(t, 0, 0.45) -
        15 * cheek +
        17 * smoothstep(t, 0.76, 1);
      const lift = (42 - 31 * cheek - 8 * t) * (1 - v) ** 2;
      return shell(
        (2 * u - 1) * 1.86,
        lerp(high, 349 - 13 * t, v),
        lift + 4 * sin(PI * v),
      );
    }
    patch(paint, 128, 18, peak);
    edge(paint, (t) => peak(t, 0), 2.5, 64);
    patch(satin, 128, 6, (u, v) => {
      const p = peak(u, 0),
        q = shell((2 * u - 1) * 1.86, p[1] - 6);
      return p.map((x, i) => lerp(x, q[i], v));
    });
  }

  for (const side of [-1, 1]) {
    if (id === 'carbon') {
      // A single brushed bezel broadens into each visor latch.
      patch(chrome, 28, 22, (u, v) => {
        const [a, y] = aperture(id, side, v);
        const fall = sin(PI * v) ** 0.65;
        return shell(
          a + side * u * 0.29 * fall,
          y,
          1.1 + 4 * fall * sin(PI * u),
        );
      });
      hinge(side, 1.48, 250, 10);
    }
    if (blaze) {
      hinge(side, 1.49, 265, 18);
      hinge(side, 1.3, 211, 5);
      for (const high of [false, true]) {
        patch(chrome, 48, 6, (u, v) => {
          const a = side * (0.68 + u * 2.13 + v * 0.105);
          const y = high ? 294 + 28 * sin(PI * u * 0.9) : 151 + 42 * u;
          return shell(a, y + v * (11 + 4 * sin(PI * u)), 1.35);
        });
      }
      intake(
        (u, v, d) =>
          shell(side * (0.24 + 0.4 * u + 0.135 * v), 145 + 23 * v + 10 * u, d),
        57,
        4,
      );
      // Shallow rearward-flowing air channels scallop the crown.
      intake(
        (u, v, d) =>
          shell(side * (0.38 + 0.23 * u + 0.14 * v), 346 + 13 * v - 6 * u, d),
        21,
        4,
      );
      patch(paint, 24, 26, (u, v) =>
        shell(
          side * (0.17 + 0.25 * v + u * (0.06 + 0.32 * v)),
          305 + 32 * v - 3 * u,
          0.05 + 3.6 * sin(PI * v) * sin(PI * u) ** 0.6,
        ),
      );
      hinge(side, 1.25, 278, 4.6);
    }
    if (solar) {
      patch(paint, 28, 24, (u, v) => {
        const a = side * (1.31 + 0.65 * u + 0.06 * abs(2 * v - 1));
        return shell(
          a,
          201 + v * 102 + u * 19,
          13 * (1 - u) * sin(PI * v) ** 0.45,
        );
      });
      intake(
        (u, v, d) =>
          shell(
            side * (0.066 + 0.56 * u + v * 0.076),
            137 + 28 * v + 18 * u,
            d + 7,
          ),
        69,
        5,
      );
      intake(
        (u, v, d) =>
          shell(side * (1.35 + u * 0.67 + 0.3 * v), 167 + 46 * v + 10 * u, d),
        76,
        4,
      );
      hinge(side, 1.37, 249, 6);
      // Rolled lips around two separate high-mounted ram intakes.
      // The tunnel runs back from a broad grille into a rounded cowl.
      // All four lips and the grille follow one section of the crown.
      function scoop(u, v, t) {
        const a = side * (0.29 + u * 0.55 + v * 0.07);
        const y = 337 + 23 * v - 12 * u;
        const bulge = 0.75 + 0.25 * sin(PI * u);
        return shell(a, y, 7 + 13 * v + t * bulge);
      }
      patch(grille, 24, 12, (u, v) => scoop(u, v, 3), 5);
      for (const end of [0, 1]) {
        patch(paint, 24, 8, (u, v) => scoop(u, end, 4 + v * 5));
        patch(paint, 12, 10, (u, v) => scoop(end, u, 4 + v * 5));
        edge(paint, (t) => scoop(end, t, 9), 1.8);
        edge(paint, (t) => scoop(t, end, 9), 1.9);
      }
      function fairing(u, v) {
        const [x, y, z] = scoop(u, 1, 9);
        // Recover into the crown before the trailing edge. Bend both
        // sides under the lip into the dome so no open edge is visible.
        const h = 390 - 18 * u * u;
        return [
          x * (1 - 0.29 * v * v),
          lerp(y, 331, v) + sin(PI * v) * (h - y + 12),
          lerp(z, -48, v),
        ];
      }
      patch(paint, 24, 32, fairing);
      for (const end of [0, 1])
        patch(paint, 32, 12, (u, v) => {
          const [x, y, z] = fairing(end, u);
          return [
            x * (1 - 0.08 * v) + side * (2 * end - 1) * sin(v * 1.57) * 9,
            y - 51 * v,
            z * (1 - v * 0.29),
          ];
        });
      patch(paint, 24, 10, (u, v) => scoop(u, 0, lerp(5, -14, v)));
      for (const end of [0, 1])
        patch(paint, 10, 12, (u, v) => scoop(end, u, lerp(5, -30, v)));
    }
  }
  finish();
}

// Only the active shell is attached to the jacket. Swap the fitted surfaces
// in place so a change never moves the neck, arms, steering or camera.
export function fitHelmet(body, life, panorama) {
  const materials = helmetMaterials(life, panorama);
  const shells = new Map();
  let active;
  return (style) => {
    if (active && active === shells.get(style.id)) return;
    if (active) body.remove(...active);
    if (!shells.has(style.id)) {
      const start = body.children.length;
      buildShell(body, life, style, materials);
      const parts = body.children.slice(start);
      for (const mesh of parts) {
        // The lower lip seats into the hood as the pilot looks down the
        // racing line. This is baked into the panels, with no head pivot.
        mesh.geometry
          .translate(0, -126, 0)
          .scale(0.91, 0.94, 0.93)
          .translate(0, -112, 0)
          .rotateX(0.192)
          .translate(0, 254, 21);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.name = style.name + ' / ' + (mesh.material.name || 'Fittings');
      }
      shells.set(style.id, parts);
      active = parts;
    } else {
      active = shells.get(style.id);
      body.add(...active);
    }
  };
}
