import * as T from 'three';

// Cabin stations are [horizontal, vertical, distance in metres]. The first
// two coordinates are measured in half-heights at that station. Unproject
// once at build time, retaining real depths for head movement and lighting.
export const slope = 0.62;
export const designAspect = 16 / 9;

function surfaceMap(pattern) {
  const n = 128;
  const pixels = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const warp = (Math.floor(i / 8) + Math.floor(j / 8)) & 2;
      const thread = warp ? i : j;
      const sheen = Math.abs(Math.sin(((thread + 0.5) * Math.PI) / 8));
      const noise = Math.sin(i * 17.34 + j * 113.85) * 7485.932;
      const rand = noise - Math.floor(noise);
      const val =
        pattern === 'weave'
          ? (warp ? 92 : 154) + sheen * 47 + (thread & 1) * 17 + rand * 21
          : pattern === 'alloy'
            ? 155 + Math.sin(i * 182.42) * 44 + rand * 54
            : 112 + rand * 127;
      pixels.set([val, val, val, 255], (j * n + i) * 4);
    }
  const map = new T.DataTexture(pixels, n, n);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

export function finishes(accent, lifetime) {
  const weave = lifetime.own(surfaceMap('weave'));
  const brushed = lifetime.own(surfaceMap('alloy'));
  const grain = lifetime.own(surfaceMap('rubber'));
  const paint = (color, metalness, roughness, opts = {}) =>
    lifetime.own(
      new T.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        vertexColors: true,
        side: T.DoubleSide,
        ...opts,
      }),
    );
  const lit = (color) =>
    lifetime.own(
      new T.MeshBasicMaterial({
        color,
        side: T.DoubleSide,
        toneMapped: false,
        vertexColors: true,
      }),
    );
  return {
    seal: paint(0x14161a, 0.08, 0.66),
    rubber: paint(0x303236, 0.08, 0.85, { map: grain, roughnessMap: grain }),
    carbon: paint(0x393e41, 0.27, 0.52, { map: weave, roughnessMap: weave }),
    graphite: paint(0x353a40, 0.63, 0.49, { roughnessMap: grain }),
    steel: paint(0x929da4, 0.81, 0.4, { roughnessMap: brushed }),
    silver: paint(0xdde0de, 0.83, 0.32, { roughnessMap: brushed }),
    ceramic: paint(0xc4c4c1, 0.32, 0.2),
    enamel: paint(new T.Color(accent).multiplyScalar(0.59), 0.48, 0.182),
    lacquer: lifetime.own(
      new T.MeshPhysicalMaterial({
        color: 0xb00812,
        metalness: 0.44,
        roughness: 0.219,
        clearcoat: 0.87,
        clearcoatRoughness: 0.101,
        side: T.DoubleSide,
        vertexColors: true,
      }),
    ),
    bronze: paint(0xae8560, 0.84, 0.33),
    lamps: lit(0xffffff),
    accent: lit(accent),
    white: lit(0xdaeeff),
    ice: lit(0x71efff),
    amber: lit(0xffb144),
  };
}

// A rolled skin, deeper rounded grip, and narrow parting seam share the
// same sections. The last coordinate bakes occlusion into each return.
const rib = [
  [-1, -0.35, 0.22],
  [-1, 0.04, 0.48],
  [-0.94, 0.25, 0.92],
  [-0.72, 0.34, 1],
  [0, 0.38, 1],
  [0.72, 0.34, 1],
  [0.94, 0.25, 0.92],
  [1, 0.04, 0.48],
  [1, -0.35, 0.22],
];
const round = Array.from({ length: 18 }, (_, i) => {
  const t = (i * Math.PI) / 9;
  return [Math.cos(t), Math.sin(t), 0.67 + 0.33 * Math.sin(t)];
});

export function assembly(group, finish, lifetime) {
  const batches = new Map();
  const lamps = [];
  function lamp(threshold, path, width) {
    const start = (batches.get('lamps')?.vertices.length ?? 0) / 3;
    rail('lamps', path, width, { steps: 1 });
    lamps.push({
      threshold,
      start,
      end: batches.get('lamps').vertices.length / 3,
    });
  }
  function loft(key, rows, loop = false) {
    if (!batches.has(key))
      batches.set(key, { vertices: [], colors: [], uv: [], indices: [] });
    const { vertices, colors, uv, indices } = batches.get(key);
    const base = vertices.length / 3,
      stride = rows[0].length;
    for (const row of rows)
      for (const [x, y, d, ao = 1] of row) {
        vertices.push(x * slope * d, y * slope * d, -d);
        colors.push(ao, ao, ao);
        if (['steel', 'silver', 'bronze'].includes(key))
          uv.push((y + 0.04 * x) * 3, x * 1.1);
        else
          uv.push((x + 0.67 * y + 0.5 * d) * 5, (y - 0.67 * x + 0.32 * d) * 5);
      }
    for (let j = 0; j < rows.length - (loop ? 0 : 1); j++) {
      const i = base + j * stride,
        next = base + ((j + 1) % rows.length) * stride;
      for (let k = 0; k < stride; k++) {
        const m = (k + 1) % stride;
        indices.push(i + k, next + k, i + m, i + m, next + k, next + m);
      }
    }
    if (!loop) {
      const last = base + (rows.length - 1) * stride;
      for (let k = 1; k < stride - 1; k++)
        indices.push(
          base,
          base + k,
          base + k + 1,
          last,
          last + k + 1,
          last + k,
        );
    }
  }
  function rail(
    key,
    path,
    radius,
    { profile = rib, shift = 0, lift = 0, steps = 5 } = {},
  ) {
    const axis = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)));
    const count = (path.length - 1) * steps;
    const rows = [];
    for (let i = 0; i <= count; i++) {
      const t = i / count,
        { x, y, z } = axis.getPoint(t),
        v = axis.getTangent(t);
      const scale = 1 / Math.hypot(v.x, v.y);
      const r = typeof radius === 'function' ? radius(t) : radius;
      rows.push(
        profile.map(([u, h, c]) => {
          const across = (shift + r * u) * scale;
          return [
            x - v.y * across,
            y + v.x * across,
            z - lift - r * h * z * slope,
            c,
          ];
        }),
      );
    }
    loft(key, rows);
  }
  // Profile a closed polygon at several depths. A flat inset face keeps
  // reflected light on the bevels instead of warping across the centre.
  function panel(key, outline, d, bevel = 0.012, depth = 0.028) {
    const pts = outline.map(([x, y]) => new T.Vector2(x, y));
    const edge = pts.map((p, i) =>
      pts[(i + 1) % pts.length].clone().sub(p).normalize(),
    );
    const sign = Math.sign(T.ShapeUtils.area(pts));
    const miters = edge.map((e, i) => {
      const prev = edge[(i + edge.length - 1) % edge.length];
      const a = e
        .clone()
        .add(prev)
        .multiplyScalar(sign / Math.max(0.34, 1 + prev.dot(e)));
      return new T.Vector2(-a.y, a.x);
    });
    const row = (inset, dz, shade) =>
      pts.map((p, i) => [
        p.x + miters[i].x * inset,
        p.y + miters[i].y * inset,
        d + dz,
        shade,
      ]);
    const h = bevel * d * slope;
    loft(key, [
      row(0, depth, 0.27),
      row(0, h, 0.62),
      row(0.26 * bevel, h * 0.3, 1),
      row(bevel, 0, 1),
      row(bevel * 1.12, 0, 1),
    ]);
  }
  function plate(key, x, y, w, h, d, cut = 0.02, taper = 0, bevel = 0.007) {
    const a = w / 2,
      b = h / 2,
      c = Math.min(cut, b * 0.82, a * 0.72);
    panel(
      key,
      [
        [-a + c, b],
        [a - c, b],
        [a, b - c],
        [a - taper, -b + c],
        [a - c - taper, -b],
        [-a + c + taper, -b],
        [-a + taper, -b + c],
        [-a, b - c],
      ].map(([u, v]) => [u + x, v + y]),
      d,
      bevel,
    );
  }
  function dial(key, x, y, r, d, n = 24) {
    panel(
      key,
      Array.from({ length: n }, (_, i) => [
        x + r * Math.cos((i * 2 * Math.PI) / n),
        y + r * Math.sin((i * 2 * Math.PI) / n),
      ]),
      d,
      r * 0.16,
    );
  }
  // Turned fittings use concentric cylindrical sections, with the forward
  // face recessed in the rim. The bore ends in a real hexagonal socket.
  function turn(key, x, y, d, r, path, count = 24, knurl = 0) {
    loft(
      key,
      path.map(([size, z, ao = 1]) =>
        Array.from({ length: count }, (_, i) => {
          const a = (i * 2 * Math.PI) / count;
          const span = r * (size - (i % 2 ? knurl : 0));
          return [
            x + Math.cos(a) * span,
            y + Math.sin(a) * span,
            d - r * z * d * slope,
            ao,
          ];
        }),
      ),
      true,
    );
  }
  function bolt(x, y, d, r = 0.014) {
    dial('seal', x, y, r * 1.32, d, 12);
    turn(
      'silver',
      x,
      y,
      d,
      r,
      [
        [1, 0.02, 0.3],
        [1, 0.16],
        [0.86, 0.32],
        [0.55, 0.39],
        [0.47, 0.32],
        [0.42, -0.2, 0.25],
      ],
      12,
    );
    dial('seal', x, y, r * 0.5, d - r * 0.155 * d, 6);
  }
  function rotary(x, y, d, r) {
    dial('seal', x, y, r * 1.27, d, 24);
    turn('steel', x, y, d, r, [
      [1, 0.05, 0.14],
      [1.02, 0.24],
      [0.78, 0.34],
      [0.76, 0.04, 0.24],
    ]);
    turn(
      'graphite',
      x,
      y,
      d,
      r,
      [
        [0.78, 0.29, 0.3],
        [0.83, 0.39],
        [0.83, 0.93],
        [0.68, 0.95],
      ],
      48,
      0.075,
    );
    turn('silver', x, y, d, r, [
      [0.8, 0.88],
      [0.81, 0.95],
      [0.7, 1.05],
      [0.63, 1.05],
      [0.6, 0.87],
    ]);
    const face = d - r * d * slope;
    dial('steel', x, y, r * 0.63, face);
    rail(
      'seal',
      [
        [x - r * 0.49, y + r * 0.41, face - 0.001],
        [x - r * 0.14, y + r * 0.11, face - 0.001],
      ],
      0.003,
      { steps: 1 },
    );
  }
  function toggle(x, y, d) {
    plate('seal', x, y, 0.095, 0.165, d, 0.009);
    plate('graphite', x, y, 0.076, 0.139, d - 0.005, 0.009);
    plate('enamel', x, y - 0.006, 0.047, 0.076, d - 0.032, 0.01, 0.004);
    rail(
      'silver',
      [
        [x - 0.042, y - 0.055, d - 0.013],
        [x - 0.039, y + 0.056, d - 0.033],
        [x - 0.031, y + 0.073, d - 0.044],
        [x + 0.031, y + 0.073, d - 0.044],
        [x + 0.039, y + 0.056, d - 0.033],
        [x + 0.042, y - 0.055, d - 0.013],
      ],
      0.009,
    );
    plate('seal', x, y - 0.026, 0.036, 0.008, d - 0.033, 0.001, 0, 0.001);
  }
  function finishAssembly() {
    for (const [key, { vertices, colors, uv, indices }] of batches) {
      const geometry = lifetime.own(new T.BufferGeometry());
      geometry.setAttribute(
        'position',
        new T.Float32BufferAttribute(vertices, 3),
      );
      geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
      geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      const mesh = new T.Mesh(geometry, finish[key]);
      mesh.name = group.name + ' / ' + key;
      group.add(mesh);
    }
    batches.clear();
    if (!lamps.length) return null;
    const colors = group.children.find((o) => o.material === finish.lamps)
      .geometry.attributes.color;
    const off = new T.Color(0x273340),
      cold = new T.Color(0x86efff);
    let last = -1;
    return (amount) => {
      const lit = Math.floor(T.MathUtils.clamp(amount, 0, 1) * 100);
      if (lit === last) return;
      last = lit;
      for (const { start, end, threshold } of lamps) {
        const c =
          threshold * 100 > lit
            ? off
            : threshold > 0.72
              ? finish.accent.color
              : cold;
        for (let i = start; i < end; i++) colors.setXYZ(i, c.r, c.g, c.b);
      }
      colors.needsUpdate = true;
    };
  }
  return {
    rail,
    lamp,
    loft,
    grip: (key, path, r) => rail(key, path, r, { profile: round }),
    panel,
    plate,
    bolt,
    dial,
    turn,
    rotary,
    toggle,
    finish: finishAssembly,
  };
}
