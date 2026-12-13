import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Freestanding machinery in local metres. Foundations sit on Y=0 and the
 * service faces look down -Z. Parts borrow the industrial kit palette. */
export function createConvoyMachinery(materials) {
  for (const name of ['dark', 'steel', 'cast', 'shell', 'machined', 'amber'])
    if (!materials?.[name]?.isMaterial)
      throw new TypeError('Missing industrial finish ' + name);
  const prototypes = {};
  const up = new T.Vector3(0, 1, 0);
  const forward = new T.Quaternion().setFromAxisAngle(
    new T.Vector3(1, 0, 0),
    Math.PI / 2,
  );
  const groups = new Map();
  function piece(kind, geometry, center, rotation) {
    if (kind === 'machined')
      geometry.setAttribute(
        'industrialCoord',
        geometry.attributes.position.clone(),
      );
    if (rotation) geometry.applyQuaternion(rotation);
    geometry.translate(...center);
    if (geometry.index) {
      const flat = geometry.toNonIndexed();
      geometry.dispose();
      geometry = flat;
    }
    if (!groups.has(kind)) groups.set(kind, []);
    groups.get(kind).push(geometry);
  }
  function box(kind, size, center, bevel = 0) {
    if (!bevel) return piece(kind, new T.BoxGeometry(...size), center);
    const x = size[0] / 2,
      y = size[1] / 2,
      r = bevel;
    const shape = new T.Shape(
      [
        [-x + r, -y],
        [x - r, -y],
        [x, -y + r],
        [x, y - r],
        [x - r, y],
        [-x + r, y],
        [-x, y - r],
        [-x, -y + r],
      ].map((p) => new T.Vector2(...p)),
    );
    const geometry = new T.ExtrudeGeometry(shape, {
      depth: size[2],
      bevelEnabled: false,
    });
    geometry.translate(0, 0, -size[2] / 2);
    piece(kind, geometry, center);
  }
  function strut(kind, a, b, width) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b);
    const q = new T.Quaternion().setFromUnitVectors(
      up,
      end.clone().sub(start).normalize(),
    );
    piece(
      kind,
      new T.BoxGeometry(width, start.distanceTo(end), width),
      start.lerp(end, 0.5).toArray(),
      q,
    );
  }
  function cylinder(
    kind,
    radius,
    length,
    center,
    axial = false,
    segments = 16,
  ) {
    piece(
      kind,
      new T.CylinderGeometry(radius, radius, length, segments),
      center,
      axial ? forward : null,
    );
  }
  function pack(name) {
    prototypes[name] = [];
    for (const [key, list] of groups) {
      const geometry = mergeGeometries(list);
      for (const part of list) part.dispose();
      if (!geometry.attributes.industrialCoord)
        geometry.setAttribute(
          'industrialCoord',
          geometry.attributes.position.clone(),
        );
      geometry.computeBoundingBox();
      prototypes[name].push({ geometry, material: materials[key] });
    }
    groups.clear();
  }
  // Braced tandem intake. Swept blades and a recessed backing disc remain
  // visible through the two returned lips, even at a glancing angle.
  box('cast', [48, 5, 40], [0, 2.5, 0], 1.1);
  for (const s of [-1, 1]) {
    box('steel', [4, 82, 22], [s * 19, 44, 0]);
    strut('dark', [s * 22, 4, 17], [s * 18, 58, 6], 3.5);
  }
  box('shell', [45, 4, 25], [0, 45, 0], 0.85);
  box('shell', [45, 4, 25], [0, 85, 0], 1.5);
  for (const y of [25, 65]) {
    const profile = [
      [16, -13],
      [17, -15],
      [19, -15],
      [20.5, -12],
      [20.5, 9],
      [18.8, 12],
      [16, 12],
      [16, -13],
    ];
    piece(
      'shell',
      new T.LatheGeometry(
        profile.map((p) => new T.Vector2(...p)),
        24,
      ),
      [0, y, 0],
      forward,
    );
    cylinder('dark', 16.1, 13, [0, y, 3], true, 24);
    cylinder('machined', 4.4, 12, [0, y, -8], true);
    cylinder('amber', 2.6, 1.5, [0, y, -14.5], true);
    for (let i = 0; i < 9; i++) {
      const angle = (2 * Math.PI * i) / 9;
      const vane = new T.BoxGeometry(4.1, 13, 1.1);
      vane.rotateY(0.61).rotateZ(0.17).translate(0, 9.65, 0).rotateZ(angle);
      piece('steel', vane, [0, y, -7.5]);
    }
    for (const x of [-10, -5, 0, 5, 10]) {
      box(
        'dark',
        [0.44, 2 * Math.sqrt(17.8 ** 2 - x * x), 0.7],
        [x, y, -15.05],
      );
    }
    for (const dy of [-17, 17]) box('cast', [43, 1.9, 23], [0, y + dy, 0]);
  }
  pack('axialIntake');

  // Pressure accumulators, stepped for service access. A continuous return
  // manifold rises alongside all three vessels and taps their upper valves.
  box('cast', [44, 4, 84], [0, 2, 0], 1);
  box('dark', [35, 7, 80], [0, 6, 0], 1.8);
  for (const [z, h] of [
    [-26, 46],
    [0, 73],
    [26, 60],
  ]) {
    cylinder('steel', 12, 6, [0, 11, z]);
    cylinder('shell', 10.8, h - 13, [0, (h + 13) * 0.5, z]);
    for (const y of [17, h - 8, h]) cylinder('cast', 11.7, 2.5, [0, y, z]);
    cylinder('amber', 11.1, 4, [0, h - 4.2, z]);
    cylinder('machined', 8.7, 4, [0, h + 2, z]);
    cylinder('dark', 4.2, 7, [0, h + 6, z]);
    strut('steel', [0, h + 8, z], [-16, h + 8, z], 3);
    for (const s of [-1, 1])
      cylinder(
        'steel',
        0.95,
        h - 13,
        [s * 8, (h + 13) * 0.5, z - 8.2],
        false,
        8,
      );
  }
  for (const s of [-1, 1]) {
    cylinder('steel', 2, 80, [s * 16, 43, 0]);
    cylinder('cast', 3.1, 6, [s * 16, 7, 0]);
    strut('dark', [s * 16, 8, 0], [s * 16, 58, 29], 2.1);
    strut('dark', [s * 16, 8, 0], [s * 16, 58, -29], 2.1);
    for (const z of [-26, 26])
      strut('steel', [s * 16, 7, z], [s * 16, 68, z], 2.3);
    box('cast', [4, 3, 58], [s * 16, 49, 0]);
    box('cast', [4, 3, 58], [s * 16, 66, 0]);
  }
  box('dark', [36, 5, 8], [0, 82, 0], 1);
  pack('accumulatorBank');

  // Raised heat-exchanger head with angled cheeks, dual hot-air outlets
  // and a deep louvre stack behind the cast perimeter.
  box('cast', [46, 5, 46], [0, 2.5, 0], 1);
  box('dark', [30, 62, 31], [0, 34, 1], 3.5);
  for (const s of [-1, 1]) {
    box('steel', [6, 65, 33], [s * 16, 36, 1], 1.6);
    strut('cast', [s * 21, 4, 20], [s * 16, 33, 13], 3.5);
    box('shell', [4.8, 55, 4], [s * 16, 34, -17], 1);
    box('amber', [4.3, 9, 1], [s * 16, 15, -19]);
    cylinder('steel', 8.1, 24, [s * 10, 78, 1]);
    cylinder('amber', 8.6, 3, [s * 10, 87, 1]);
    cylinder('cast', 9.5, 4.7, [s * 10, 92, 1]);
    cylinder('dark', 8, 0.6, [s * 10, 94.25, 1]);
  }
  for (let i = 0; i < 12; i++) {
    const slat = new T.BoxGeometry(27.5, 1.8, 5.7).rotateX(-0.33);
    piece('steel', slat, [0, 10 + i * 4.3, -16]);
  }
  box('dark', [2, 55, 3], [0, 34, -18.2]);
  box('cast', [42, 8, 39], [0, 62, 0], 1.5);
  box('shell', [46, 12, 41], [0, 70, 0], 3.8);
  box('dark', [38, 4, 3], [0, 71, -20], 1.2);
  pack('exchangerStack');

  // An elevated control room and its walk-around gallery, supported by
  // four raked legs. Mullions meet both the belt rail and the visor.
  box('cast', [49, 4, 42], [0, 2, 0], 0.8);
  for (const s of [-1, 1]) {
    for (const z of [-14, 14]) {
      strut('shell', [s * 20, 3, z], [s * 11, 49, z], 5.6);
      strut('steel', [s * 20, 6, z], [0, 35, z], 3.2);
    }
    strut('cast', [s * 18, 12, -14], [s * 12, 45, 14], 2.6);
    strut('steel', [s * 14, 33, -14], [s * 23, 48, -14], 3.5);
  }
  box('dark', [24, 10, 32], [0, 38, 0], 1.6);
  box('steel', [55, 4, 43], [0, 49, 0], 1.2);
  box('shell', [48, 11, 35], [0, 56, 0], 3.1);
  box('amber', [42, 2.5, 1], [0, 56, -17.4]);
  box('dark', [47, 13, 34], [0, 67, 0], 1.2);
  for (const x of [-22, -11, 0, 11, 22])
    box('steel', [1.45, 12, 36], [x, 67, 0]);
  box('cast', [53, 3.6, 43], [0, 74, 0], 1.4);
  box('shell', [51, 4, 39], [0, 77, 0], 1.5);
  for (const s of [-1, 1]) {
    box('steel', [1, 5, 1], [s * 24, 53, -20]);
    box('cast', [9, 5, 10], [s * 17, 81, 6]);
    cylinder('steel', 1.4, s > 0 ? 18 : 10, [s * 17, s > 0 ? 92 : 88, 6]);
    cylinder('amber', 1.75, 2, [s * 17, s > 0 ? 101 : 93, 6]);
  }
  for (const x of [-12, 0, 12]) box('steel', [1, 5, 1], [x, 53, -20]);
  box('steel', [49, 0.8, 1], [0, 55.4, -20]);
  pack('serviceCab');

  let disposed = false;
  return {
    prototypes,
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const parts of Object.values(prototypes))
        for (const { geometry } of parts) geometry.dispose();
    },
  };
}
