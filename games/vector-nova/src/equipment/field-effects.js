import * as T from 'three';
import { equipmentById } from '../progression/catalog.js';
import { createDeflector, createRicochet } from './deflector.js';
import { createStabilizer } from './stabilizer.js';

const shieldDuration = equipmentById('deflector').duration;
const gyroDuration = equipmentById('stabilizer').duration;

// Shared by the player, inspection stage and fitted rival feedback roots.
// Both devices use the equipment clock, including the brief reflected spray.
export function createFieldEffects(parent) {
  const armor = createDeflector();
  const sparks = createRicochet();
  const gyro = createStabilizer();
  armor.name = 'Deflector / cobalt vanes';
  sparks.name = 'Deflector / reflected spray';
  gyro.name = 'Magnetic Stabilizer / vector jets';
  const meshes = [armor, sparks, gyro];
  for (const mesh of meshes) {
    mesh.userData.aoExclude = mesh.userData.reflectionExclude = true;
    mesh.visible = false;
    parent.add(mesh);
  }
  const shield = armor.material.uniforms;
  const jets = gyro.material.uniforms;
  const normal = new T.Vector3();
  const inverse = new T.Quaternion();
  let until = Infinity;
  let tailStart = -Infinity;
  let blocked = false;

  function strike(payload, pose) {
    if (payload?.direction) normal.fromArray(payload.direction);
    else if (payload?.position && pose) {
      normal.fromArray(payload.position).sub(pose.position);
      normal.applyQuaternion(inverse.copy(pose.quaternion).invert());
    } else normal.set(payload?.side || 0, 0, payload?.side ? 0 : -1);
    normal.y = 0;
    if (normal.lengthSq() < 1e-6) normal.z = -1;
    normal.normalize();
    shield.direction.value.set(normal.x, normal.z);
    // Intersect the incoming bearing with the horizontal armor envelope.
    const radius = 1 / Math.hypot(normal.x / 2.32, normal.z / 4.16);
    sparks.position.copy(normal).multiplyScalar(radius);
    sparks.position.y = 0.53;
    sparks.rotation.y = Math.atan2(normal.x, normal.z);
  }

  return {
    reset() {
      until = Infinity;
      tailStart = -Infinity;
      blocked = false;
      for (const mesh of meshes) mesh.visible = false;
    },
    update({
      time,
      shieldRemaining,
      stabilizerRemaining,
      events,
      pose,
      low,
      reduced,
      airborne,
      lateralSpeed = 0,
    }) {
      if (shieldRemaining > 0) {
        until = time + shieldRemaining;
        tailStart = -Infinity;
        blocked = false;
      } else {
        const block = events.find((event) => event.type === 'equipment-block');
        if (block) {
          strike(block.payload, pose);
          tailStart = time - (block.age ?? 0);
          blocked = true;
        } else if (
          time >= until ||
          events.some(
            (event) =>
              event.type === 'equipment-expire' &&
              event.payload.kind === 'deflector',
          )
        ) {
          tailStart = Math.min(time, until);
          blocked = false;
        }
        until = Infinity;
      }
      const elapsed = time - tailStart;
      const tail = Math.max(0, 1 - elapsed / (blocked ? 0.42 : 0.32));
      armor.visible = shieldRemaining > 0 || tail > 0;
      sparks.visible = blocked && elapsed < 0.34 && !reduced;
      if (armor.visible) {
        shield.phase.value = shieldDuration - shieldRemaining;
        shield.strength.value =
          (shieldRemaining > 0 ? 1 : tail) * (reduced ? 0.72 : 1);
        shield.block.value = blocked ? tail : 0;
        shield.release.value = shieldRemaining > 0 ? 0 : 1 - tail;
        shield.low.value = low;
        shield.reduced.value = reduced;
      }
      if (sparks.visible) {
        sparks.material.uniforms.age.value = elapsed / 0.34;
        sparks.geometry.setDrawRange(0, low ? 24 : Infinity);
      }
      gyro.visible = stabilizerRemaining > 0;
      if (!gyro.visible) return;
      const age = gyroDuration - stabilizerRemaining;
      jets.age.value = age;
      jets.low.value = low;
      jets.reduced.value = reduced;
      jets.airborne.value = !!airborne;
      jets.drift.value = airborne
        ? T.MathUtils.clamp(lateralSpeed / 12, -1, 1)
        : 0;
      jets.strength.value =
        Math.min(1, 0.25 + age / 0.1, stabilizerRemaining / 0.24) *
        (reduced ? 0.66 : 1);
    },
    dispose() {
      for (const mesh of meshes) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
