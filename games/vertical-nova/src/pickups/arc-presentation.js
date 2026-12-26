import * as T from 'three';
import { arcBrush, arcMaterial } from './arc-feedback.js';
import { COMBAT_RULES } from './combat.js';
import { ARC_MUZZLE_HEIGHT, ARC_SHOT_HEIGHT } from './rules.js';

export const isArcFlash = (flash) =>
  flash.kind === 'arc' && flash.equipment !== 'lance' && !flash.signature;

function bolt(low) {
  const brush = arcBrush(low);
  // A hot leader splits around two gaps in the channel, then recombines.
  brush.stroke(
    [
      [0, 0, -1],
      [0.16, 0.06, -0.74],
      [-0.11, 0.08, -0.65],
      [0.12, 0, -0.44],
      [-0.14, -0.04, -0.29],
      [0.08, 0, -0.23],
      [0, 0, -0.08],
      [0, 0, 0],
    ],
    0.74,
  );
  for (const side of [-1, 1]) {
    const branch = [
      [0, 0, -0.96],
      [0.65, 0.21, -0.77],
      [0.47, 0.36, -0.72],
      [1.25, 0.18, -0.52],
      [0.81, 0.06, -0.48],
      [1.1, -0.28, -0.39],
      [0.46, -0.28, -0.26],
      [0.76, -0.11, -0.21],
      [0, 0, -0.06],
    ].map(([x, y, z]) => [x * side, y * side, z]);
    brush.stroke(branch, 0.34);
    if (!low)
      brush.stroke(
        [
          branch[5],
          [1.9 * side, -0.45 * side, -0.53],
          [1.68 * side, -0.54 * side, -0.54],
          [2.16 * side, -0.26 * side, -0.72],
        ],
        0.19,
        true,
      );
  }
  brush.stroke(
    [
      [0, 0, -0.32],
      [0, 0, -0.085],
      [0, 0, 0],
    ],
    1.09,
  );
  return brush.geometry();
}

function discharge(low) {
  const brush = arcBrush(low);
  const count = low ? 6 : 11;
  for (let i = 0; i < count; i++) {
    const angle = (2 * Math.PI * i) / count;
    const reach = 3.65 + Math.sin(i * 13) * 1.1;
    const point = (r, offset, z) => [
      Math.cos(angle + offset) * reach * r,
      Math.sin(angle + offset) * reach * r,
      z,
    ];
    const joint = point(0.49, 0.19, 0.52);
    brush.stroke(
      [
        [0, 0, 0],
        point(0.27, -0.24, 0.41),
        joint,
        point(0.61, -0.04, 0.1),
        point(0.79, 0.07, -0.38),
        point(1, -0.24, -1.38 + Math.sin(i) * 1.6),
      ],
      0.46,
      true,
    );
    if (!low)
      brush.stroke(
        [
          joint,
          point(0.63, 0.36, 0.8),
          point(0.72, 0.32, 1.13),
          point(0.9, 0.52, 1.96),
        ],
        0.24,
        true,
      );
  }
  return brush.geometry();
}

// One batch for the entire volley and one for muzzle and contact forks.
// Parent disposal owns the shared material and both geometries.
export function createArcPresentation(parent, low = false) {
  const material = arcMaterial(low);
  const transform = new T.Object3D();
  const offset = new T.Vector3();
  const color = new T.Color();
  function batch(geometry, capacity, label) {
    const mesh = new T.InstancedMesh(geometry, material, capacity);
    mesh.name = (low ? 'Low Arc / ' : 'Arc / ') + label;
    mesh.frustumCulled = false;
    mesh.userData.aoExclude = mesh.userData.reflectionExclude = true;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.setColorAt(0, color);
    mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    mesh.count = 0;
    parent.add(mesh);
    return mesh;
  }
  const shots = batch(bolt(low), 30, 'bolts');
  const sparks = batch(discharge(low), 32, 'discharges');
  function put(mesh, intensity) {
    transform.updateMatrix();
    mesh.setMatrixAt(mesh.count, transform.matrix);
    mesh.setColorAt(mesh.count++, color.setScalar(intensity));
  }
  return {
    update(state, combat, settings) {
      shots.count = sparks.count = 0;
      const reduced = settings.reducedMotion;
      if (!low) material.uniforms.phase.value = reduced ? 0 : state.time;
      for (const shot of state.shots) {
        if (shot.heavy || shot.signature) continue;
        if (shots.count === 30) break;
        transform.quaternion.fromArray(shot.quaternion);
        transform.position
          .fromArray(shot.position)
          .add(
            offset
              .set(0, ARC_MUZZLE_HEIGHT - ARC_SHOT_HEIGHT, 0)
              .applyQuaternion(transform.quaternion),
          );
        const length = Math.min(16, shot.age * COMBAT_RULES.arcSpeed);
        const width = Math.min(1, length / 4);
        transform.scale.set(width, width, length);
        put(shots, reduced ? 0.72 : 1);
      }
      for (const flash of state.flashes) {
        if (!isArcFlash(flash)) continue;
        if (sparks.count === 32) break;
        const muzzle = flash.type === 'muzzle';
        const t = flash.age / (muzzle ? 0.12 : 0.32);
        if (t >= 1) continue;
        const pose = muzzle && combat.pose(flash.source);
        if (pose) {
          transform.position
            .set(0, ARC_MUZZLE_HEIGHT, 0)
            .applyQuaternion(pose.quaternion)
            .add(pose.position);
          transform.quaternion.copy(pose.quaternion);
        } else {
          transform.position.fromArray(flash.position);
          transform.quaternion.fromArray(flash.quaternion);
        }
        const radius = reduced ? 0.64 : 0.38 + 0.84 * Math.sqrt(t);
        transform.scale.set(
          radius,
          radius * (muzzle ? 0.39 : 0.84),
          muzzle ? 0.55 : 1,
        );
        put(sparks, (1 - t) ** 1.35 * (reduced ? 0.38 : 1.1));
      }
      for (const mesh of [shots, sparks]) {
        mesh.visible = mesh.count > 0;
        if (mesh.visible)
          mesh.instanceMatrix.needsUpdate =
            mesh.instanceColor.needsUpdate = true;
      }
    },
    dispose() {
      shots.dispose();
      sparks.dispose();
    },
  };
}
