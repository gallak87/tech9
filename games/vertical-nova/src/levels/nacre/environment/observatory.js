import * as T from 'three';

export function createObservatoryPier() {
  const shape = new T.Shape();
  const outer = [
    [0.78, 0],
    [1, 0],
    [0.96, 0.13],
    [0.64, 0.57],
    [0.4, 1],
    [0.2, 1],
    [0.33, 0.57],
    [0.75, 0.12],
  ];
  outer.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  shape.closePath();
  const port = new T.Path();
  [
    [0.72, 0.19],
    [0.82, 0.19],
    [0.5, 0.67],
    [0.41, 0.67],
  ].forEach(([x, y], i) => (i ? port.lineTo(x, y) : port.moveTo(x, y)));
  port.closePath();
  shape.holes.push(port);
  const upperPort = new T.Path();
  [
    [0.34, 0.74],
    [0.46, 0.74],
    [0.35, 0.94],
    [0.26, 0.94],
  ].forEach(([x, y], i) =>
    i ? upperPort.lineTo(x, y) : upperPort.moveTo(x, y),
  );
  upperPort.closePath();
  shape.holes.push(upperPort);
  return new T.ExtrudeGeometry(shape, {
    depth: 1,
    steps: 1,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: 0.008,
    bevelThickness: 0.018,
    curveSegments: 1,
  }).translate(0, 0, -0.5);
}

export function createObservatoryRoof() {
  const positions = [];
  const radii = [0.16, 0.43, 0.72, 1],
    sides = 6;
  const point = (row, side, bottom = false) => {
    const r = radii[row],
      a = -Math.PI / 6 + 0.035 + (side / sides) * (Math.PI / 3 - 0.07);
    return [
      Math.cos(a) * r,
      0.94 * (1 - r ** 1.3) - (bottom ? 0.065 : 0),
      Math.sin(a) * r,
    ];
  };
  const tri = (a, b, c) => positions.push(...a, ...b, ...c);
  for (let row = 0; row < radii.length - 1; row++)
    for (let side = 0; side < sides; side++) {
      const a = point(row, side),
        b = point(row, side + 1),
        c = point(row + 1, side),
        d = point(row + 1, side + 1);
      tri(a, b, c);
      tri(b, d, c);
      const e = point(row, side, true),
        f = point(row, side + 1, true),
        g = point(row + 1, side, true),
        h = point(row + 1, side + 1, true);
      tri(e, g, f);
      tri(f, g, h);
    }
  for (let side = 0; side < sides; side++)
    for (const row of [0, radii.length - 1]) {
      const a = point(row, side),
        b = point(row, side + 1),
        c = point(row, side, true),
        d = point(row, side + 1, true);
      if (row === 0) {
        tri(a, c, b);
        tri(b, c, d);
      } else {
        tri(a, b, c);
        tri(b, d, c);
      }
    }
  for (let row = 0; row < radii.length - 1; row++)
    for (const side of [0, sides]) {
      const a = point(row, side),
        b = point(row + 1, side),
        c = point(row, side, true),
        d = point(row + 1, side, true);
      if (side === 0) {
        tri(a, b, c);
        tri(b, d, c);
      } else {
        tri(a, c, b);
        tri(b, c, d);
      }
    }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function addObservatory(batch, m, center, waterY, seabedY) {
  const p = (x, y, z) => [center.x + x, waterY + y, center.z + z];
  const depth = waterY - seabedY;
  batch.add('column', m.alloy, p(0, (126 - depth) / 2, 0), [
    35,
    126 + depth,
    35,
  ]);
  // A stepped breakwater supports the nacre apron. The lower drum passes
  // through the wave troughs, with a recessed joint below the pale lip.
  batch.add('tube', m.alloy, p(0, -9, 0), [68, 34, 68]);
  batch.add('tube', m.pearl, p(0, 5, 0), [74, 7, 74], undefined, '#50686e');
  batch.add('tube', m.pearl, p(0, 13, 0), [72, 9, 72], undefined, '#acbfc0');
  batch.add('tube', m.alloy, p(0, 18, 0), [66, 2, 66]);
  batch.add('tube', m.alloy, p(0, 108, 0), [56, 10, 56]);
  batch.add('tube', m.alloy, p(0, 116, 0), [84, 8, 84]);
  batch.add('tube', m.glass, p(0, 124, 0), [77, 11, 77]);
  for (let petal = 0; petal < 6; petal++)
    batch.add(
      'observatoryRoof',
      m.pearl,
      p(0, 126, 0),
      [92, 27, 92],
      [0, (-petal * Math.PI) / 3, 0],
    );
  batch.add('lens', m.glass, p(0, 169, 0), [48, 42, 48]);
  // Pressure seals flank the equator, and an annular socket carries the mast.
  for (const h of [149, 190])
    batch.add('ring', m.alloy, p(0, h, 0), [42, 42, 26], [Math.PI / 2, 0, 0]);
  batch.add('tube', m.alloy, p(0, 208, 0), [23, 9, 23]);
  batch.add('tube', m.pearl, p(0, 214, 0), [15, 5, 15], undefined, '#d9b98d');
  batch.add(
    'observatoryRim',
    m.pearl,
    p(0, 170, 0),
    [48.8, 48.8, 92],
    [Math.PI / 2, 0, 0],
  );
  batch.add(
    'observatoryRim',
    m.alloy,
    p(0, 119, 0),
    [85, 85, 30],
    [Math.PI / 2, 0, 0],
  );
  batch.add('ring', m.alloy, p(0, 169, 0), [54, 54, 54], [0, 0.4, 0]);
  batch.add(
    'ring',
    m.alloy,
    p(0, 169, 0),
    [54, 54, 54],
    [0, 0.4 + Math.PI / 2, 0],
  );
  batch.add('cone', m.pearl, p(0, 245, 0), [10, 94, 10]);
  batch.add('orb', m.amber, p(0, 295, 0), [4, 4, 4]);
  for (let i = 0; i < 6; i += 1) {
    const a = (i * Math.PI) / 3;
    const x = Math.cos(a),
      z = Math.sin(a);
    const plate = (r, y, size, tint, side = 0, slope = 0) =>
      batch.add(
        'box',
        m.pearl,
        p(x * r - z * side, y, z * r + x * side),
        size,
        [0, -a, slope],
        tint,
      );
    batch.add(
      'observatoryPier',
      m.pearl,
      p(0, -depth - 10, 0),
      [102, depth + 124, 17],
      [0, -a, 0],
      '#899ea2',
    );
    // The outer armour follows the actual rake of the top pier segment, even
    // when a different ocean floor changes the overall length of the leg.
    const rake = (102 * 0.24) / ((depth + 124) * 0.43);
    const edge = (y) => 40.8 + (114 - y) * rake;
    const angle = Math.atan(rake);
    plate(edge(61), 61, [5, 84, 16], '#364952', 0, angle);
    for (const y of [38, 79]) {
      plate(edge(y) + 2.3, y, [3.2, 35, 13], '#d9dcd1', 0, angle);
      for (const side of [-8.9, 8.9])
        plate(edge(y) - 3, y, [4.6, 34, 1.5], '#d0d6d4', side, angle);
    }
    plate(edge(58), 58, [7, 5, 19], '#c58347', 0, angle);
    plate(edge(23), 23, [9, 10, 21], '#4b6570', 0, angle);
    plate(38, 106, [25, 12, 23], '#536673');
    batch.beam(m.alloy, p(x * 22, 54, z * 22), p(x * 76, 115, z * 76), 2.3);
    plate(76, 113, [11, 7, 10], '#697984');
    plate(78, 126, [4.5, 16, 7], '#d5d2c7');
    plate(82, 121, [7, 9, 11], '#475e66');
    plate(85, 123, [2, 4, 8], '#cfa060');
    plate(63, 14, [14, 10, 26], '#90a2a3');
    batch.add('box', m.amber, p(x * 64, 19, z * 64), [3, 0.8, 4], [0, -a, 0]);
    batch.add('shell', m.pearl, p(x * 61, 11, z * 61), [14, 7, 11], [0, -a, 0]);
  }
  for (let y = -110; y < 100; y += 28) {
    batch.add(
      'observatoryRim',
      m.alloy,
      p(0, y, 0),
      [37, 37, 12],
      [Math.PI / 2, 0, 0],
    );
    batch.add(
      'ring',
      m.glow,
      p(0, y + 1.5, 0),
      [37.5, 37.5, 5],
      [Math.PI / 2, 0, 0],
    );
  }
}

// Nacre's working tide station. The narrow Workshop pier retains its own
// surveyed footprint. The four outer legs here stand on separate caissons.
export function addTideStation(batch, m, center, waterY, floorHeight) {
  const point = (y) => [center.x, waterY + y, center.z];
  for (let i = 0; i < 4; i++) {
    const yaw = 0.18 + (i * Math.PI) / 2;
    const reach = i % 2 ? 139 : 155;
    const base = i % 2 ? 22 : 13;
    const x = center.x + Math.cos(yaw) * reach * 0.89;
    const z = center.z + Math.sin(yaw) * reach * 0.89;
    const floor = floorHeight(x, z) - 11;
    const top = waterY + base;
    batch.add(
      'tube',
      m.alloy,
      [x, (floor + top) / 2, z],
      [19, top - floor, 19],
    );
    batch.add(
      'tube',
      m.pearl,
      [x, top - 9, z],
      [24, 16, 24],
      undefined,
      '#90afb4',
    );
    batch.add('tube', m.amber, [x, top - 4, z], [24.3, 2, 24.3]);
    batch.add(
      'observatoryPier',
      m.pearl,
      point(base - 4),
      [reach, 122 - base, 22],
      [0, -yaw, 0],
      '#c1d1d2',
    );
  }
  // An occupied instrument gallery beneath the main roof. Cluster lights
  // by room, leaving the load-bearing frame visible between them.
  batch.add('tube', m.alloy, point(94), [72, 5, 72]);
  batch.add('tube', m.glass, point(102), [67, 11, 67]);
  batch.add('tube', m.pearl, point(109), [74, 4, 74]);
  for (let bay = 0; bay < 10; bay++) {
    const a = ((bay + 0.5) * Math.PI) / 5;
    const radial = (r, y, offset = 0) => [
      center.x + Math.sin(a) * r + Math.cos(a) * offset,
      waterY + y,
      center.z + Math.cos(a) * r - Math.sin(a) * offset,
    ];
    for (const side of [-1, 1]) {
      batch.add(
        'box',
        m.pearl,
        radial(65, 101, side * 18),
        [2.6, 12, 6],
        [0, a, 0],
      );
      batch.add(
        'box',
        (bay + side) % 3 ? m.amber : m.glow,
        radial(64, 102, side * 8),
        [14.4, 4.3, 2.2],
        [0, a, 0],
      );
    }
    if (bay % 3 !== 1) continue;
    batch.add('tube', m.pearl, radial(66, 144), [10, 21, 10]);
    batch.add('orb', m.glow, radial(66, 154), [10.5, 9, 10.5]);
    batch.add('tube', m.alloy, radial(85, 157), [1.3, 66, 1.3]);
    batch.add('orb', m.amber, radial(85, 191), [2.2, 2.2, 2.2]);
  }
  // A pair of enamelled meridians suspend the pressure lens. A dark
  // separation between their races keeps the open sky visible at speed.
  for (const side of [-1, 1]) {
    batch.add(
      'observatoryRim',
      m.pearl,
      [center.x + side * 3, waterY + 177, center.z],
      [72, 72, 128],
      [0, -0.62, 0],
    );
  }
  batch.add('ring', m.glow, point(173), [48, 48, 33], [Math.PI / 2, 0, 0]);
  batch.add('tube', m.amber, point(117), [84.5, 2.3, 84.5]);
}
