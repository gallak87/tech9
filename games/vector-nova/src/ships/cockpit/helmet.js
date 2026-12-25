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
    [84, 146, 72],
    [97, 163, 94],
    [112, 162, 115],
    [118, 157, 132],
    [119, 151, 139],
    [115, 142, 133],
    [102, 111, 115],
    [77, 69, 91],
    [41, 27, 58],
    [0, -17, 17],
  ],
  solar: [
    [89, 148, 80],
    [101, 164, 101],
    [111, 162, 121],
    [116, 157, 134],
    [120, 151, 138],
    [119, 148, 132],
    [101, 129, 119],
    [72, 90, 98],
    [37, 39, 64],
    [0, -13, 13],
  ],
  crown: [
    [85, 143, 76],
    [99, 165, 94],
    [112, 161, 112],
    [118, 155, 129],
    [120, 151, 137],
    [116, 143, 135],
    [103, 118, 119],
    [76, 81, 96],
    [39, 35, 62],
    [0, -15, 15],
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
    a = u * (1.38 + 0.104 * t - 0.31 * round(4));
    bottom = 174 + 56 * (a / 1.4) ** 2;
    top = 301 - 17 * (a / 1.4) ** 2;
  } else if (id === 'blaze') {
    a = u * (1.36 + 0.071 * t - 0.18 * round(6));
    bottom = 188 + 35 * (a / 1.38) ** 2;
    top = 296 - 7 * (a / 1.38) ** 4;
  } else if (id === 'crown') {
    a = u * (1.31 + 0.13 * t - 0.14 * round(6));
    bottom = 172 + 54 * smoothstep(abs(a), 0.04, 1.39);
    top = 288 + 13 * sin(a) ** 2 - 14 * (a / 1.4) ** 6;
  } else {
    a = u * (1.32 - 0.135 * abs(t + 0.07));
    bottom = 182 + 30 * (abs(a) / 1.32) ** 1.5;
    top = 297 + 4 * abs(a) - 9 * (a / 1.32) ** 4;
  }
  return [a, lerp(bottom, top, (t + 1) * 0.5)];
}

function buildShell(body, life, style, materials, compact = false) {
  const { id } = style;
  const { rubber, satin, chrome, grille, stripe } = materials;
  const paint = materials.lacquer(style);
  const { add, tube, finish } = assembly(body, life);
  const rows = shapes[id];
  const solar = id === 'solar';
  const flux = id === 'flux';
  const blaze = id === 'blaze';
  const crown = id === 'crown';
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
    if (solar && y > 312) {
      // Form the shoulders of both ducts in the shell so the reflection
      // stays continuous across their edges and the intakes follow the rise.
      const center = 0.6 + 0.005 * (y - 338);
      const shoulder = 1 - smoothstep(abs(abs(a) - center), 0.04, 0.46);
      lift += 4 * shoulder * (1 - smoothstep(abs(y - 338), 0, 26));
    }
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
  patch(paint, compact ? 28 : 112, compact ? 18 : 54, (u, v) =>
    shell((u - 0.5) * 2 * PI, height(v * 9)),
  );
  patch(rubber, compact ? 28 : 96, compact ? 2 : 6, (u, v) =>
    shell((u - 0.5) * 2 * PI, 126 + v * 8, 1.4 + 1.3 * sin(PI * v)),
  );
  patch(rubber, compact ? 28 : 80, compact ? 1 : 2, (u, v) => {
    const [x, y, z] = shell((u - 0.5) * 2 * PI, 126, 1.5);
    return [x * v, y - 5 * (1 - v), z * v];
  });

  // A continuous optical surface, including the reflection normals. Keep
  // the lens curvature independent of seams in the injection-moulded shell.
  const curvature = flux ? 23 : blaze ? 19 : solar ? 20 : 26;
  const depth = flux ? 166 : solar ? 163 : 165;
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
  const lensCols = compact ? 20 : 100;
  const lensRows = compact ? 11 : 44;
  const lens = surface(lensCols, lensRows, glass);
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
      const seal = id === 'carbon' || flux ? chrome : rubber;
      patch(
        id === 'carbon' || flux ? satin : rubber,
        vertical ? lensRows : lensCols,
        compact ? 1 : 6,
        rail,
      );
      if (!compact) edge(seal, path, flux ? 1.3 : 2.3, vertical ? 20 : 48);
    }
  }

  // An inset honeycomb under a turned return, with a lip that follows
  // the outer shell. Rounded rectangular and trapezoidal ducts share it.
  function intake(point, width, depth, rim = paint) {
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
      patch(rim, 14, 8, line);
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
      [r * 0.91, 3, 3, crown ? paint : chrome],
      [r * 0.8, 5, 2, satin],
      [r * 0.74, 6.3, 1, crown ? rubber : chrome],
      [r * 0.18, 7.1, 1, crown ? paint : satin],
    ]) {
      const disk = new T.CylinderGeometry(radius * 0.95, radius, length, 40);
      const p = origin.clone().addScaledVector(axis, distance);
      add(disk.applyQuaternion(orient).translate(...p.toArray()), mat);
    }
  }
  if (id === 'carbon' && !compact) {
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

  if (solar) {
    // A short graphite brow turns down to meet the visor seal at each temple.
    const brow = (u, v) => {
      const a = (u - 0.5) * 3.56;
      const sweep = smoothstep(abs(a), 0.64, 1.68);
      const end = smoothstep(abs(a), 1.34, 1.78);
      const y = 300 + 4 * sin(a) ** 2 - 13 * sweep;
      const lip = 28 * (1 - sweep) * (1 - v) ** 2;
      return shell(
        a,
        y + v * (23 - 10 * sweep) * (1 - end),
        lip + 0.8 - 4 * end,
      );
    };
    patch(satin, compact ? 20 : 84, compact ? 3 : 10, brow);
    if (!compact) edge(rubber, (t) => brow(t, 0), 1.7, 48);
    patch(rubber, compact ? 20 : 84, compact ? 1 : 3, (u, v) => {
      const p = brow(u, 0);
      const q = shell((u - 0.5) * 3.56, p[1] - 6, -1);
      return p.map((x, i) => lerp(x, q[i], v));
    });
  }

  if (crown) {
    // A single black enamel sweep across the brow. Three polished gold
    // blades rise from the same point, one for each specialist discipline.
    patch(satin, compact ? 24 : 96, compact ? 3 : 12, (u, v) => {
      const a = (u - 0.5) * 5.5;
      const span = 1 - smoothstep(abs(a), 1.04, 2.75);
      const base = 287 + 11 * sin(a) ** 2 + 19 * smoothstep(abs(a), 1, 2.75);
      const width = 14 + 31 * (1 - smoothstep(abs(a), 0, 0.78));
      return shell(a, base + span * width * v, 0.7 + span * sin(PI * v));
    });
    for (const blade of [-1, 0, 1])
      patch(paint, compact ? 2 : 8, compact ? 4 : 12, (u, v) => {
        const spread = blade * (0.052 + 0.145 * v);
        const width = 0.017 + 0.035 * sin(PI * v);
        const y = 296 + v * (31 - 8 * abs(blade));
        return shell(spread + (2 * u - 1) * width, y, 2.4 + sin(PI * u));
      });
  }

  // Through closed glazing the broad brow and visor silhouette carry the
  // finish. Leave the hinges, intakes and trim for the close-up model.
  if (compact) return finish();
  for (const side of [-1, 1]) {
    if (crown) {
      hinge(side, 1.53, 261, 17);
      // The dark cheek insert passes below the visor and tapers at the nape.
      const cheek = (u, v, lift) => {
        const y = 139 + 84 * smoothstep(u, 0, 0.9);
        return shell(side * (0.17 + 2.81 * u), y + v * 41 * sin(PI * u), lift);
      };
      patch(satin, 72, 10, (u, v) => cheek(u, v, 1.3));
      for (let i = 0; i < 3; i++)
        patch(paint, 10, 8, (u, v) =>
          cheek(0.35 + i * 0.055 + 0.033 * u + 0.05 * v, 0.16 + 0.68 * v, 2.2),
        );
      intake(
        (u, v, d) =>
          shell(
            side * (0.19 + 0.5 * u + 0.12 * v),
            144 + 13 * v + 15 * u,
            d + 1.3,
          ),
        53,
        2,
        satin,
      );
    }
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
    if (flux) {
      // Two swept metal inlays taper into the shell behind the pivot.
      hinge(side, 1.55, 254, 12);
      for (const upper of [false, true]) {
        function blade(u, v, lift) {
          const a = side * (0.31 + 2.59 * u);
          const y = upper
            ? 300 + 16 * sin(PI * u) - 53 * smoothstep(u, 0.57, 1)
            : 148 + 85 * smoothstep(u, 0, 0.96);
          const span = sin(PI * u) ** 0.75;
          return shell(a, y + v * span * (upper ? 19 : 26), lift * span + 0.4);
        }
        patch(satin, 58, 6, (u, v) => blade(u, v, 1.1 + 0.8 * sin(v * PI)));
        patch(chrome, 58, 4, (u, v) => blade(u, 0.12 + v * 0.26, 2.1));
      }
    }
    if (solar) {
      // The scarlet stripe follows the raked cheek over the dark chin bar.
      patch(satin, 60, 9, (u, v) => {
        const a = side * PI * u;
        const top = 173 + 42 * smoothstep(u, 0.13, 0.8);
        return shell(a, lerp(132, top, v), 1.3);
      });
      patch(stripe, 52, 4, (u, v) => {
        const a = side * (0.43 + 2.34 * u);
        const y = 173 + 42 * smoothstep((a * side) / PI, 0.13, 0.8);
        return shell(a, y + 3 + 9 * sin(PI * u) ** 0.6 * v, 1.2);
      });
      hinge(side, 1.45, 258, 11);
      intake(
        (u, v, d) =>
          shell(
            side * (0.17 + 0.49 * u + 0.095 * v),
            145 + 16 * v + 9 * u,
            d + 1.2,
          ),
        57,
        3,
      );
      intake(
        (u, v, d) =>
          shell(side * (0.39 + 0.33 * u + 0.13 * v), 338 + 10 * v - 9 * u, d),
        29,
        2,
        satin,
      );
    }
  }
  finish();
}

function seatHelmet(parts, style) {
  for (const mesh of parts) {
    // The lower lip seats into the hood as the pilot looks down the
    // racing line. Bake the same pose into both resolutions.
    mesh.geometry
      .translate(0, -126, 0)
      .scale(0.91, 0.94, 0.93)
      .translate(0, -112, 0)
      .rotateX(0.192)
      .translate(0, 254, 21);
    mesh.name = style.name + ' / ' + (mesh.material.name || 'Fittings');
  }
}

// The closed canopy shares the hull's studio reflections. The caller owns
// one fitted shell at a time, including all three material batches.
export function fitClosedHelmet(head, life, style) {
  const coat = (name, color, roughness, metalness) =>
    life.own(
      new T.MeshStandardMaterial({
        name,
        color,
        roughness,
        metalness,
        side: T.DoubleSide,
      }),
    );
  const rim = coat('Visor seal', 0x18191e, 0.48, 0.28);
  buildShell(
    head,
    life,
    style,
    {
      rubber: rim,
      satin: rim,
      lacquer: () =>
        coat(
          'Helmet shell',
          style.shell,
          style.id === 'carbon' ? 0.35 : 0.22,
          style.id === 'solar' ? 0.32 : style.id === 'crown' ? 0.85 : 0.68,
        ),
      visor: () => coat('Mirrored visor', style.visor, 0.1, 0.94),
    },
    true,
  );
  seatHelmet(head.children, style);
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
      seatHelmet(parts, style);
      for (const mesh of parts) {
        mesh.castShadow = mesh.receiveShadow = true;
      }
      shells.set(style.id, parts);
      active = parts;
    } else {
      active = shells.get(style.id);
      body.add(...active);
    }
  };
}
