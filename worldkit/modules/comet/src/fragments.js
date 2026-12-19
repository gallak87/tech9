import * as T from 'three';
import { cometVariation as random } from './variation.js';

// Broken bedding planes in local XZ, wound counterclockwise. The first
// outline has a sheared-off edge at +X. Turn a second casting around to
// reveal the split between the two faces.
const outlines = [
  [
    [-1.04, -0.25],
    [-0.42, -0.85],
    [-0.21, -0.54],
    [0.09, -0.93],
    [0.52, -0.69],
    [0.52, 0.75],
    [-0.22, 0.94],
    [-0.35, 0.37],
    [-0.88, 0.58],
  ],
  [
    [-1.07, -0.33],
    [-0.48, -0.94],
    [-0.09, -0.63],
    [0.87, -0.57],
    [0.98, 0.14],
    [0.47, 0.22],
    [0.28, 0.85],
    [-0.47, 0.74],
    [-0.6, 0.28],
  ],
  [
    [-1.14, 0.06],
    [-0.29, -0.4],
    [-0.23, -0.86],
    [0.71, -0.58],
    [0.91, 0.49],
    [0.29, 0.86],
    [0.07, 0.41],
  ],
];

function fragment(outline, seed) {
  const xyz = [];
  // Shallow chips at the crown, long cantilever over a torn underside.
  const layer = (h, scale, shear, roughness) =>
    outline.map(([x, z], i) => {
      const cut = x === 0.52;
      const noise = random(i * 17 + seed * 223 + h) - 0.5;
      const r = cut ? 1 : scale + noise * roughness;
      return [
        x * r + (cut ? 0 : shear),
        h + x * 0.13 - z * 0.18 + noise * roughness,
        z * r,
      ];
    });
  const levels = [
    layer(-0.8, 0.53, 0.08, 0.4),
    layer(-0.11, 0.96, -0.07, 0.31),
    layer(0.56, 1, 0, 0.19),
    layer(0.74, 0.72, 0.03, 0.33),
  ];
  for (let i = 0; i < outline.length; i++) {
    const j = (i + 1) % outline.length;
    xyz.push(0, -0.93, 0, ...levels[0][i], ...levels[0][j]);
    for (let k = 1; k < levels.length; k++) {
      const lower = levels[k - 1],
        upper = levels[k];
      xyz.push(...lower[i], ...upper[i], ...lower[j]);
      xyz.push(...upper[i], ...upper[j], ...lower[j]);
    }
    xyz.push(0.06, 1.08, 0.17, ...levels[3][j], ...levels[3][i]);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// Include every vertex of the scaled shard for a full rotation. The drift
// envelope bounds the orbit even when its axes reach their maxima together.
function sweptRadius(geometry, scale, drift) {
  const positions = geometry.attributes.position;
  let radius = 0;
  for (let i = 0; i < positions.count; i++)
    radius = Math.max(
      radius,
      (scale.x * positions.getX(i)) ** 2 +
        (scale.y * positions.getY(i)) ** 2 +
        (scale.z * positions.getZ(i)) ** 2,
    );
  return Math.sqrt(radius) + 2.1 * Math.abs(drift);
}

// The caller owns placement, clearance policy, material, and simulation time.
// Positions and YXZ or XYZ rotations are captured at construction so the
// caller can release or reuse the recipe without affecting the tumbling.
export function createCometFragments({
  material,
  instances,
  accept,
  name = 'Comet / orbiting fragments',
}) {
  const group = new T.Group();
  const geometry = outlines.map(fragment);
  const batches = geometry.map(() => []);
  const motion = new T.Object3D();
  for (const {
    position,
    batch = 0,
    scale,
    rotation,
    drift = 0,
    phase = 0,
    spin = 0,
  } of instances) {
    if (accept && !accept(position, sweptRadius(geometry[batch], scale, drift)))
      continue;
    batches[batch].push({
      position: position.clone(),
      scale: scale.clone(),
      rotation: rotation.clone(),
      drift,
      phase,
      spin,
    });
  }

  const meshes = batches.map((objects, batch) => {
    const mesh = new T.InstancedMesh(geometry[batch], material, objects.length);
    mesh.name = name + ' ' + batch;
    mesh.frustumCulled = false;
    for (const [i, base] of objects.entries()) {
      motion.position.copy(base.position);
      motion.rotation.copy(base.rotation);
      motion.scale.copy(base.scale);
      motion.updateMatrix();
      mesh.setMatrixAt(i, motion.matrix);
      // Canonicalise equivalent Euler angles before adding spin so a
      // half-turn in the initial pose does not reverse the tumble.
      base.rotation.setFromQuaternion(motion.quaternion);
    }
    group.add(mesh);
    return mesh;
  });
  let disposed = false;
  return {
    group,
    update(time) {
      if (disposed) return;
      for (let batch = 0; batch < meshes.length; batch++) {
        const mesh = meshes[batch];
        const objects = batches[batch];
        for (let i = 0; i < objects.length; i++) {
          const base = objects[i];
          const t = base.phase + 0.34 * time;
          motion.position.copy(base.position);
          motion.position.x += base.drift * Math.sin(t);
          motion.position.y += base.drift * 0.64 * Math.cos(t);
          motion.position.z += base.drift * 1.7 * Math.cos(t + 0.22);
          motion.rotation.copy(base.rotation);
          motion.rotation.y += base.spin * time;
          motion.scale.copy(base.scale);
          motion.updateMatrix();
          mesh.setMatrixAt(i, motion.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      group.clear();
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        mesh.dispose();
      }
    },
  };
}
