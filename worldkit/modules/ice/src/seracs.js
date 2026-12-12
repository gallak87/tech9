import * as T from 'three';

// Closed, wind-sheared blocks. Each level shares a fracture profile with the
// next, so the exposed corners line up across layers of compact ice and firn.
export function createSeracs(seed = 1) {
  const positions = [],
    colors = [],
    roles = [],
    roughness = [];
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  function triangle(a, b, c, color, role) {
    for (const p of [a, b, c]) {
      positions.push(...p);
      colors.push(color.r, color.g, color.b);
      roles.push(role);
      roughness.push([0.66, 0.41, 0.86, 0.27][role]);
    }
  }
  function block(x, y, z, rx, height, rz, lean = 0, style = 'ice') {
    if (
      !['mineral', 'pendant', 'ice'].includes(style) ||
      ![x, y, z, rx, height, rz, lean].every(Number.isFinite) ||
      rx <= 0 ||
      rz <= 0 ||
      (style === 'pendant' ? height >= 0 : height <= 0)
    )
      throw new RangeError(
        'Expected finite ice dimensions, positive radii and downward pendants',
      );
    const mineral = style === 'mineral',
      pendant = style === 'pendant';
    const rings = pendant
      ? [
          [0, 1],
          [0.31, 0.89],
          [0.78, 0.42],
          [1, 0.08],
        ]
      : mineral
        ? [
            [0, 0.87],
            [0.63, 1],
            [0.89, 0.76],
            [1, 0.35],
          ]
        : [
            [0, 1],
            [0.58, 0.91],
            [0.79, 0.93],
            [0.92, 1],
            [0.972, 0.96],
            [1, 0.86],
          ];
    const corners = pendant ? 6 : 11;
    const rotation = random() * 1.7;
    const profile = Array.from({ length: corners }, (_, i) => {
      const a = rotation + ((i + 0.42 * random()) * 2 * Math.PI) / corners;
      const r = 0.79 + 0.24 * random();
      return [
        r * Math.cos(a),
        (pendant ? -1 : 1) * r * Math.sin(a),
        random() - 0.5,
      ];
    });
    const tilt = 0.07 * random() - 0.035;
    const layers = rings.map(([v, width]) =>
      profile.map(([dx, dz, d]) => {
        const w = width * (0.93 + 0.12 * random());
        return [
          x + dx * rx * w + v * lean,
          y + height * (v + dx * tilt + 0.053 * d + 0.015 * random()),
          z + dz * rz * w + v * rz * 0.16,
        ];
      }),
    );
    const shade = random() * 0.38 + 0.72;
    // The last edge of the crown is a distinct wind-packed snow lip.
    const palette = mineral
      ? [0x0c1527, 0x19233b, 0x334057]
      : pendant
        ? [0x4079a3, 0x699ec0, 0xb9e6fa]
        : [0x173c61, 0x276492, 0x62a8c7, 0xa9d1e6, 0xe6f3ff];
    for (let j = 0; j < layers.length - 1; j++) {
      const a = layers[j],
        b = layers[j + 1];
      const role = mineral ? 0 : pendant ? 3 : j === 4 ? 2 : j === 2 ? 3 : 1;
      for (let i = 0; i < corners; i++) {
        const k = (i + 1) % corners;
        const tone = new T.Color(palette[j]).multiplyScalar(
          shade * (0.72 + 0.42 * random()),
        );
        triangle(a[i], b[i], a[k], tone, role);
        triangle(a[k], b[i], b[k], tone, role);
      }
    }
    for (let i = 2; i < corners; i++) {
      const bottom = layers[0],
        top = layers.at(-1);
      triangle(bottom[0], bottom[i - 1], bottom[i], new T.Color(0x17334e), 0);
      triangle(
        top[0],
        top[i],
        top[i - 1],
        new T.Color(palette.at(-1)),
        mineral ? 0 : pendant ? 3 : 2,
      );
    }
  }
  function geometry() {
    if (!positions.length)
      throw new Error('An ice formation needs at least one block');
    const geometry = new T.BufferGeometry();
    for (const [key, array, size] of [
      ['position', positions, 3],
      ['color', colors, 3],
      ['iceRole', roles, 1],
      ['iceRoughness', roughness, 1],
    ])
      geometry.setAttribute(key, new T.Float32BufferAttribute(array, size));
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    return geometry;
  }
  return { block, random, geometry };
}
