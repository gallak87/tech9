import * as T from 'three';
import { framePoint } from '../../../track/frames.js';

// Each profile sweeps elliptical sections [height, outward centre, radius,
// depth, forward offset]. Full rings keep both faces solid when a ship strays
// wide. The same three instanced batches are used for contacts and drawing.
function lanternParts(profiles, role) {
  const position = [],
    color = [],
    index = [];
  const sides = 12;
  for (const profile of profiles) {
    const base = position.length / 3;
    for (const [j, [y, x, rx, rz, z = 0]] of profile.entries()) {
      for (let i = 0; i < sides; i++) {
        const a = (i * Math.PI * 2) / sides;
        const ridge = Math.sin(5 * a + y * 0.19);
        const radius = role === 'heartwood' ? 1 + 0.072 * ridge : 1;
        const across = Math.cos(a);
        position.push(
          x + radius * rx * across,
          y,
          z + radius * rz * Math.sin(a),
        );
        const light =
          role === 'seed'
            ? 0.24 + 0.76 * (1 - Math.abs(across))
            : role === 'heartwood'
              ? 0.69 + 0.24 * ridge
              : 1;
        color.push(light, light, light);
        if (j) {
          const p = base + j * sides + i;
          const next = base + j * sides + ((i + 1) % sides);
          index.push(p - sides, p, next, p - sides, next, next - sides);
        }
      }
    }
    const end = base + (profile.length - 1) * sides;
    for (let i = 1; i < sides - 1; i++)
      index.push(base, base + i, base + i + 1, end, end + i + 1, end + i);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// A seed suspended between two leaves of hammered gold. The taper of the
// stem continues into a hooked wooden shoe beneath the landing deck.
const tree = [
  [-6, -2.5, 1.7, 2.9],
  [-4.7, -2.3, 5.3, 4.8],
  [-3, -0.8, 5.9, 5.1],
  [-1.6, 3.4, 3, 4.6],
  [0, 4.95, 3.18, 4],
  [4, 6, 2.25, 3.35],
  [9, 8.4, 2.6, 3.2],
  [14, 11.2, 2, 2.75],
  [21, 16.8, 1.65, 2.45],
  [29, 18.6, 1.08, 1.42],
  [36, 17.3, 0.16, 0.2],
];
const leaf = [
  [4.6, 6.4, 2.6, 3.6],
  [6.3, 7.15, 2.7, 3.63],
  [10, 7.85, 2.2, 3.5],
  [15, 6.5, 1.6, 2.95],
  [21, 4.85, 1.25, 2.4],
  [28, 4.55, 1.1, 2],
  [34, 5.9, 0.95, 1.55],
  [41, 9, 0.64, 1.15],
  [49, 13.3, 0.37, 0.86],
  [55, 16.3, 0.07, 0.15],
];
const husk = [
  [10, 9.1, 1.95, 3],
  [15, 12, 1.72, 3],
  [21, 15.4, 1.52, 2.7],
  [28, 16.4, 1.32, 2.36],
  [35, 15.6, 1.1, 2.1],
  [41, 14.75, 0.71, 1.68],
  [49, 14.86, 0.42, 1.1],
  [55, 16.33, 0.08, 0.2],
];
const seed = [
  [10.2, 8.2, 0.25, 0.2],
  [15, 9.45, 1.75, 1.6],
  [21, 10.4, 3.66, 3.4],
  [28, 10.24, 4.62, 3.9],
  [34, 10.85, 3.6, 3.15],
  [41, 12, 2.12, 2.36],
  [49, 14.04, 0.69, 1.05],
  [55, 16.28, 0.05, 0.08],
];
const vein = (side) =>
  seed.map(([y, x, rx, rz]) => [
    y,
    x + 0.43 * rx,
    0.035 + rx * 0.064,
    0.08 + rz * 0.05,
    side * rz * 0.91,
  ]);

export function crownLanterns(track, materials) {
  const { landingStart } = track.jumps[0];
  const poses = [];
  for (const [offset, height] of [
    [8, 96],
    [73, 65],
    [151, 33],
    [245, 16],
  ]) {
    const frame = track.sample(landingStart + offset);
    for (const side of [-1, 1]) {
      const matrix = new T.Matrix4().makeRotationFromQuaternion(
        frame.quaternion,
      );
      if (side < 0) matrix.multiply(new T.Matrix4().makeRotationY(Math.PI));
      const scale = height / 55;
      // Keep the complete outer wood and the tips within the jump's native
      // 45 m horizontal and vertical margins. The crown lip is 52 m higher.
      const breadth = Math.min(1.1, Math.sqrt(scale));
      matrix.scale(new T.Vector3(breadth, scale, breadth));
      matrix.setPosition(framePoint(frame, (side * track.width) / 2, 0));
      poses.push(matrix);
    }
  }
  const batches = [
    ['heartwood', [tree]],
    ['gold', [leaf, husk, vein(-1), vein(1)]],
    ['seed', [seed]],
  ];
  return batches.map(([role, profiles]) => {
    const mesh = new T.InstancedMesh(
      lanternParts(profiles, role),
      materials?.[role] ?? null,
      poses.length,
    );
    poses.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
    mesh.castShadow = true;
    return { mesh, role };
  });
}

export function lanternMaterials(shape) {
  const finish = (color, metalness, roughness, emissive = 0) =>
    new T.MeshStandardMaterial({
      color: shape ? 0xa0b7bd : color,
      vertexColors: true,
      metalness,
      roughness,
      emissive: shape ? 0 : emissive,
    });
  return {
    heartwood: finish(0x672f12, 0.04, 0.57),
    gold: finish(0xf6af37, 0.55, 0.3, 0x592e0b),
    seed: finish(0x58f9cd, 0.1, 0.18, 0x17b498),
  };
}
