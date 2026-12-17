import * as THREE from 'three';

// A split shield on both the overhead badge and the projected road cassette.
// Each strip is convex so the road projector can clip it at triangle seams.
const crest = [
  [0, 1],
  [0.87, 0.72],
  [0.81, -0.28],
  [0, -1],
  [-0.81, -0.28],
  [-0.87, 0.72],
];
const rim = crest.map((a, i) => {
  const b = crest[(i + 1) % crest.length];
  return [a, b, b.map((n) => n * 0.71), a.map((n) => n * 0.71)];
});
const core = [
  [0, 0.48],
  [0.23, 0.27],
  [0, -0.46],
  [-0.23, 0.27],
];

export function buildAegisGate(
  device,
  projector,
  frame,
  mountHeight,
  addArch,
  road,
) {
  const { distance, lateral, width, length } = device;
  const half = width / 2;
  const foot = (side) => projector.sample(distance, lateral + side * half);
  const left = foot(-1),
    right = foot(1);
  const origin = left
    .clone()
    .lerp(right, 0.5)
    .addScaledVector(frame.up, mountHeight);
  const basis = new THREE.Matrix4()
    .makeBasis(right.sub(left).normalize(), frame.up, frame.tangent)
    .setPosition(origin);
  // Profile in the banked gate plane. Negative depth faces approaching ships.
  // All plates merge into the same four material batches as the cassette.
  function plate(key, outline, z, depth, bevel = 0) {
    const shape = new THREE.Shape(
      outline.map(([x, y]) => new THREE.Vector2(x, y)),
    );
    const solid = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bevel > 0,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 1,
    });
    solid.translate(0, 0, z);
    solid.applyMatrix4(basis);
    addArch(key, solid);
  }

  const elbow = half * 0.64;
  for (const side of [-1, 1]) {
    const wing = (key, profile, ...args) =>
      plate(
        key,
        profile.map(([x, y]) => [x * side, y]),
        ...args,
      );
    const pillar = (key, profile, ...args) =>
      wing(
        key,
        profile.map(([x, y]) => [x + half, y]),
        ...args,
      );
    // Graphite spine, stepped ceramic shoes and a recessed mint conductor.
    wing(
      'case',
      [
        [half - 0.2, 0.08],
        [half + 0.31, 0.08],
        [half + 0.31, 2.97],
        [elbow + 0.16, 4.65],
        [0.46, 5.02],
        [0.46, 4.33],
        [elbow - 0.2, 4.02],
        [half - 0.2, 2.68],
      ],
      -0.39,
      0.78,
      0.05,
    );
    pillar(
      'ceramic',
      [
        [-0.26, 0.06],
        [0.36, 0.06],
        [0.36, 1.05],
        [0.11, 1.31],
        [-0.26, 0.92],
      ],
      -0.54,
      1.08,
      0.04,
    );
    pillar(
      'case',
      [
        [-0.32, 0.045],
        [0.4, 0.045],
        [0.4, 0.33],
        [-0.32, 0.33],
      ],
      -0.64,
      1.28,
    );
    pillar(
      'signal',
      [
        [-0.14, 0.44],
        [0.025, 0.6],
        [0.025, 2.76],
        [-0.14, 2.96],
      ],
      -0.61,
      0.23,
    );
    pillar(
      'ceramic',
      [
        [0.14, 1.5],
        [0.32, 1.31],
        [0.32, 2.8],
        [0.14, 2.6],
      ],
      -0.51,
      0.22,
    );
    for (let i = 0; i < 3; i++) {
      const y = 0.5 + i * 0.18;
      pillar(
        'case',
        [
          [0.12, y],
          [0.3, y + 0.07],
          [0.3, y + 0.16],
          [0.12, y + 0.09],
        ],
        -0.6,
        0.06,
      );
    }
    wing(
      'ceramic',
      [
        [half + 0.32, 2.98],
        [elbow + 0.16, 4.69],
        [elbow - 0.31, 4.8],
        [elbow - 0.31, 4.37],
        [half - 0.12, 2.7],
      ],
      -0.46,
      0.92,
      0.04,
    );
    wing(
      'case',
      [
        [half + 0.19, 3.04],
        [elbow + 0.08, 4.52],
        [elbow - 0.18, 4.57],
        [elbow - 0.18, 4.38],
        [half - 0.04, 2.91],
      ],
      -0.54,
      0.11,
    );
    wing(
      'signal',
      [
        [half + 0.05, 3.08],
        [elbow + 0.01, 4.42],
        [elbow - 0.14, 4.45],
        [elbow - 0.14, 4.39],
        [half - 0.04, 3.02],
      ],
      -0.56,
      0.06,
    );
    wing(
      'signal',
      [
        [half - 0.23, 2.67],
        [elbow - 0.21, 4.02],
        [0.56, 4.32],
        [0.56, 4.5],
        [elbow - 0.14, 4.17],
        [half - 0.1, 2.75],
      ],
      -0.48,
      0.8,
    );
    wing(
      'white',
      [
        [elbow - 0.42, 4.64],
        [0.62, 4.89],
        [0.62, 4.76],
        [elbow - 0.42, 4.53],
      ],
      -0.49,
      0.12,
    );
  }
  const badge = (points, scale) =>
    points.map(([x, y]) => [x * scale, 4.73 + y * scale]);
  plate('case', badge(crest, 1.12), -0.62, 1.24, 0.07);
  for (const strip of rim) plate('signal', badge(strip, 0.99), -0.73, 0.09);
  plate('white', badge(core, 1.1), -0.76, 0.12, 0.025);

  const paint = (points) =>
    points.map(([x, y]) => [
      lateral + x * width * 0.36,
      distance + y * length * 0.38,
    ]);
  const markings = rim.map(paint);
  for (const side of [-1, 1]) {
    for (const y of [-0.71, -0.34, 0.03]) {
      markings.push(
        paint([
          [side * 0.93, y],
          [side * 1.09, y + 0.22],
          [side * 1.09, y + 0.4],
          [side * 0.93, y + 0.18],
        ]),
      );
    }
  }
  road('signal', markings, 0.085);
  road('white', [paint(core)], 0.087);
}
