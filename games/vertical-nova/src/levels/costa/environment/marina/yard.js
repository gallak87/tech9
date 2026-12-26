import * as T from 'three';

// Local X points towards the bow. A new lot places an entire craft or jetty
// in the harbour. Bake its paint, glazing and plank coordinates in one batch.
export const pearl = 0xfff9ef,
  ivory = 0xe9ebe4,
  silver = 0xc1d2d6;
export const navy = 0x18324e,
  ink = 0x152339,
  red = 0xe64524;
export const amber = 0xffae24,
  aqua = 0x58d9d9;
export const glass = [0x12375a, 1],
  ports = [0xf3eee5, 2];
export const teak = [0xdb975b, 3],
  suites = [0x1a3650, 4];
export const turn = 2 * Math.PI;

export function yard() {
  const positions = [],
    normals = [],
    finishes = [],
    uvs = [],
    indices = [];
  const rgb = new T.Color(),
    ab = new T.Vector3(),
    ac = new T.Vector3();
  let cx = 0,
    cy = 0,
    cz = 0,
    c = 1,
    s = 0,
    scale = 1;
  function lot(x, y, z, direction = 0, size = 1) {
    cx = x;
    cy = y;
    cz = z;
    c = Math.cos(direction);
    s = Math.sin(direction);
    scale = size;
  }

  function vertex([x, y, z], n, kind, u, v) {
    positions.push(
      cx + scale * (x * c - z * s),
      cy + y * scale,
      cz + scale * (x * s + z * c),
    );
    normals.push(n.x * c - n.z * s, n.y, n.x * s + n.z * c);
    finishes.push(rgb.r, rgb.g, rgb.b, kind);
    uvs.push(u, v);
  }
  function face(paint, a, b, d, e, start = 0, end = 1) {
    const base = positions.length / 3;
    const normal = ab.fromArray(b).sub(ac.fromArray(a));
    ac.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    normal.cross(ac).normalize();
    const kind = Array.isArray(paint) ? paint[1] : 0;
    rgb.setHex(kind ? paint[0] : paint);
    vertex(a, normal, kind, start, 0);
    vertex(b, normal, kind, end, 0);
    vertex(d, normal, kind, end, 1);
    indices.push(base, base + 1, base + 2);
    if (e) {
      vertex(e, normal, kind, start, 1);
      indices.push(base, base + 2, base + 3);
    }
  }

  function box(paint, x, y, z, length, height, width) {
    const l = x - length / 2,
      r = x + length / 2,
      b = y - height / 2,
      t = y + height / 2;
    const f = z - width / 2,
      n = z + width / 2;
    face(paint, [l, t, n], [r, t, n], [r, t, f], [l, t, f], l, r);
    face(paint, [l, b, f], [r, b, f], [r, b, n], [l, b, n]);
    for (const side of [f, n])
      face(paint, [l, b, side], [r, b, side], [r, t, side], [l, t, side], l, r);
    for (const side of [l, r])
      face(paint, [side, b, f], [side, b, n], [side, t, n], [side, t, f], f, n);
  }

  // Each paired section runs from the keel line [x, height, half beam]
  // to its flared gunwale. Deck slopes and bow rake follow the hull itself.
  function shell(paint, bottom, top, deck, sole, z = 0) {
    function point([x, y, w], sign) {
      return [x, y, z + w * sign];
    }
    for (let i = 1; i < bottom.length; i++) {
      const a = bottom[i - 1],
        b = bottom[i],
        u = top[i - 1],
        v = top[i];
      for (const sign of [-1, 1])
        face(
          paint,
          point(a, sign),
          point(b, sign),
          point(v, sign),
          point(u, sign),
          a[0],
          b[0],
        );
      if (deck)
        face(
          deck,
          point(u, 1),
          point(v, 1),
          point(v, -1),
          point(u, -1),
          u[0],
          v[0],
        );
      if (sole)
        face(
          sole,
          point(a, -1),
          point(b, -1),
          point(b, 1),
          point(a, 1),
          a[0],
          b[0],
        );
    }
    for (const j of [0, bottom.length - 1]) {
      const a = bottom[j],
        b = top[j];
      face(
        paint,
        point(a, -1),
        point(a, 1),
        point(b, 1),
        point(b, -1),
        -a[2],
        a[2],
      );
    }
  }

  // Eased corners on the observation decks and swept rear terraces.
  function deck(paint, stern, bow, y, h, beam, rake = 0, roof = pearl, z = 0) {
    const cut = Math.min(beam * 0.8, (bow - stern) * 0.21);
    const foot = [
      [stern, y, beam * 0.64],
      [stern + cut * 0.32, y, beam * 0.92],
      [stern + cut, y, beam],
      [bow - cut, y, beam],
      [bow - cut * 0.33, y, beam * 0.87],
      [bow, y, beam * 0.51],
    ];
    const rim = foot.map(([x, , w], i) => [
      x + (i < 3 ? rake : -rake),
      y + h,
      w,
    ]);
    shell(paint, foot, rim, roof, ivory, z);
  }

  // Tapered masts, flagpoles, pylons and antennas.
  function pole(paint, x, y, z, h, r, t = r, sides = 6, shift = 0) {
    const at = (i, up) => {
      const a = (i * turn) / sides,
        radius = up ? t : r;
      return [
        x + shift * up + Math.cos(a) * radius,
        y + h * up,
        z + Math.sin(a) * radius,
      ];
    };
    for (let i = 0; i < sides; i++) {
      face(paint, at(i, 0), at(i + 1, 0), at(i + 1, 1), at(i, 1));
      if (t > 0.32) face(paint, at(i, 1), at(i + 1, 1), [x + shift, y + h, z]);
    }
  }

  function mesh(material, name) {
    const g = new T.BufferGeometry();
    for (const [id, values, count] of [
      ['position', positions, 3],
      ['normal', normals, 3],
      ['finish', finishes, 4],
      ['uv', uvs, 2],
    ])
      g.setAttribute(id, new T.Float32BufferAttribute(values, count));
    g.setIndex(indices);
    g.computeBoundingSphere();
    const obj = new T.Mesh(g, material);
    obj.name = 'Costa Aurea / ' + name;
    return obj;
  }
  return { lot, face, box, shell, deck, pole, mesh };
}
