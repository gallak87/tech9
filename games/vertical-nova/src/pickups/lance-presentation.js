import * as T from 'three';
import { ARC_MUZZLE_HEIGHT, ARC_SHOT_HEIGHT, LANCE_SPEED } from './rules.js';
import { disposeGroup } from './geometry.js';
import { lowMaterial } from './low-geometry.js';
import { LANCE_COLOR } from './theme.js';

export const isLanceFlash = (flash) =>
  flash.equipment === 'lance' && flash.kind !== 'aegis';

const forward = new T.Vector3(0, 0, 1);
const white = 0xfffadb,
  gold = 0xffb332;

// A tapered white spine inside two copper filaments. All three end at the
// simulated nose (local z=0), including during the first few metres of flight.
function dart(low) {
  const vertices = [],
    colors = [],
    indices = [];
  const steps = low ? 16 : 36,
    sides = low ? 4 : 6;
  const heat = new T.Color(),
    tip = new T.Color();
  for (const strand of [0, 1, -1]) {
    for (let j = 0; j <= steps; j++) {
      const t = j / steps;
      const angle = t * 10;
      const arch = Math.sin(Math.PI * t);
      const spread = strand * 1.24 * arch;
      const radius = (strand ? 0.16 : 0.67) * Math.sqrt(arch) * (0.34 + t);
      heat
        .set(strand ? LANCE_COLOR : gold)
        .lerp(tip.set(strand ? gold : white), Math.min(1, t * 2))
        .multiplyScalar(0.24 + 1.65 * t);
      const start = vertices.length / 3;
      for (let k = 0; k < sides; k++) {
        const a = (k * 2 * Math.PI) / sides;
        vertices.push(
          spread * Math.cos(angle) + radius * Math.cos(a),
          spread * Math.sin(angle) + radius * Math.sin(a),
          t - 1,
        );
        colors.push(heat.r, heat.g, heat.b);
        if (!j) continue;
        const u = start + k,
          v = start + ((k + 1) % sides);
        indices.push(u - sides, v - sides, v, u - sides, v, u);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return geometry;
}

// Soft additive light around the discharge. Use the unit sphere's local
// viewing ray so the falloff stays smooth even on a very elongated streak.
function corona() {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    toneMapped: false,
    vertexShader: `
      varying vec3 hue, surface, eye;
      void main(){
        mat4 m=modelViewMatrix*instanceMatrix;
        vec4 p=m*vec4(position,1.);
        surface=position;
        eye=inverse(mat3(m))*(-p.xyz);
        hue=instanceColor;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      varying vec3 hue, surface, eye;
      void main(){
        float facing=max(0.,dot(normalize(surface),normalize(eye)));
        gl_FragColor=vec4(hue,pow(facing,5.));
      }`,
  });
}

export function createLancePresentation(parent, { low = false } = {}) {
  const group = new T.Group();
  group.name = 'Lance / rail discharge';
  parent.add(group);
  function batch(geometry, material, capacity, name) {
    const mesh = new T.InstancedMesh(geometry, material, capacity);
    mesh.name = 'Lance / ' + name;
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.userData.aoExclude = mesh.userData.reflectionExclude = true;
    mesh.setColorAt(0, new T.Color());
    mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    group.add(mesh);
    return mesh;
  }
  const metal = lowMaterial(0xffffff);
  metal.vertexColors = true;
  metal.side = T.FrontSide;
  const bolts = batch(dart(low), metal, 30, 'braided bolts');
  const count = low ? 12 : 40;
  const forks = low ? 0 : 6;
  const ember = lowMaterial(0xffffff, 0.95);
  ember.side = T.FrontSide;
  ember.blending = T.AdditiveBlending;
  const streaks = batch(
    new T.OctahedronGeometry(0.5),
    ember,
    32 * (count + 4 + forks * 4),
    'cutting sparks',
  );
  const glow = low
    ? null
    : batch(
        new T.SphereGeometry(0.5, 16, 10),
        corona(),
        30 * 2 + 32 * 3,
        'plasma light',
      );
  const transform = new T.Object3D();
  const position = new T.Vector3(),
    direction = new T.Vector3();
  const quaternion = new T.Quaternion(),
    color = new T.Color();
  function put(mesh, x, y, z, width, height, length, rgb, energy, axis) {
    if (!mesh || energy < 0.002 || length < 0.001) return;
    transform.position.set(x, y, z).applyQuaternion(quaternion).add(position);
    transform.quaternion.copy(quaternion);
    if (axis)
      transform.quaternion
        .setFromUnitVectors(forward, axis)
        .premultiply(quaternion);
    transform.scale.set(width, height, length);
    transform.updateMatrix();
    mesh.setMatrixAt(mesh.count, transform.matrix);
    mesh.setColorAt(mesh.count++, color.setHex(rgb).multiplyScalar(energy));
  }
  function flare(z, scale, energy) {
    put(streaks, 0, 0, z, 9 * scale, 0.25, 0.38, white, energy);
    put(streaks, 0, 0, z, 0.27, 4 * scale, 0.4, gold, energy);
    put(glow, 0, 0, z, 16 * scale, 2 * scale, 4 * scale, gold, energy * 0.64);
    put(
      glow,
      0,
      0,
      z,
      10 * scale,
      8 * scale,
      8 * scale,
      LANCE_COLOR,
      energy * 0.81,
    );
  }
  // Conductive paths briefly connect the centre to the fastest sparks.
  // Their bends are fixed in the incoming shot frame, even on a paused tick.
  const a = new T.Vector3(),
    b = new T.Vector3(),
    axis = new T.Vector3();
  function filament(i, reach, energy) {
    a.set(0, 0, -0.55);
    for (let j = 1; j <= 4; j++) {
      const bend = j === 4 ? 0 : Math.sin(43 * i + 11 * j) * reach * 0.14;
      b.copy(direction).multiplyScalar((reach * j) / 4);
      b.x -= bend * direction.y;
      b.y += bend * direction.x;
      b.z -= 0.55;
      axis.subVectors(b, a);
      const length = axis.length();
      a.lerp(b, 0.5);
      put(
        streaks,
        a.x,
        a.y,
        a.z,
        0.115,
        0.115,
        length * 1.13,
        j === 1 ? white : gold,
        energy,
        axis.normalize(),
      );
      a.copy(b);
    }
  }
  return {
    group,
    update(state, combat, { reducedMotion = false } = {}) {
      for (const mesh of group.children) mesh.count = 0;
      const strength = reducedMotion ? 0.47 : 1;
      for (const shot of state.shots) {
        if (!shot.heavy || shot.signature) continue;
        if (bolts.count >= 30) break;
        quaternion.fromArray(shot.quaternion);
        position
          .set(0, ARC_MUZZLE_HEIGHT - ARC_SHOT_HEIGHT, 0)
          .applyQuaternion(quaternion)
          .add(direction.fromArray(shot.position));
        const length = Math.min(32, shot.age * LANCE_SPEED);
        if (length <= 0) continue;
        const size = Math.min(1, length / 8);
        put(bolts, 0, 0, 0, size, size, length, 0xffffff, strength);
        put(
          glow,
          0,
          0,
          -length * 0.5,
          6.8,
          6.8,
          length,
          LANCE_COLOR,
          strength * 0.7,
        );
        put(
          glow,
          0,
          0,
          -length * 0.23,
          3.9,
          3.9,
          length * 0.46,
          gold,
          strength * 0.87,
        );
      }
      let flashes = 0;
      for (const flash of state.flashes) {
        if (!isLanceFlash(flash) || flash.signature) continue;
        const muzzle = flash.type === 'muzzle';
        const age = Math.max(0, flash.age);
        if (age >= (muzzle ? 0.12 : 0.55)) continue;
        if (++flashes > 32) break;
        position.fromArray(flash.position);
        quaternion.fromArray(flash.quaternion);
        if (muzzle) {
          const pose = combat.pose(flash.source);
          if (pose) {
            quaternion.copy(pose.quaternion);
            position
              .set(0, ARC_MUZZLE_HEIGHT, 0)
              .applyQuaternion(quaternion)
              .add(pose.position);
          }
          const fade = 1 - age / 0.12;
          flare(4.5, 0.5 + 0.45 * fade, strength * fade);
          for (const side of [-1, 1]) {
            direction.set(side * 0.32, 0.08, 1).normalize();
            put(
              streaks,
              side * 1.2,
              0,
              5.3,
              0.42,
              0.48,
              5.4 * fade,
              gold,
              strength * fade,
              direction,
            );
          }
          continue;
        }
        // Keep a brief ionized trace at the actual strike, then let the
        // fragments fan back towards the shooter with drag and gravity.
        const fade = 1 - age / 0.55;
        const flashEnergy = strength * Math.exp(-age * 18);
        flare(
          -0.45,
          reducedMotion ? 0.85 : 1 + 1.1 * (1 - Math.exp(-age * 22)),
          flashEnergy,
        );
        const trace = Math.max(0, 1 - age / 0.17);
        put(
          streaks,
          0,
          0,
          -9,
          0.48 * trace,
          0.48 * trace,
          18,
          gold,
          strength * trace,
        );
        put(glow, 0, 0, -9, 2.3, 2.3, 18, LANCE_COLOR, strength * trace * 0.52);
        for (let i = 0; i < count; i++) {
          const angle = i * 2.39996 + 0.26;
          const speed = i < forks ? 49 : 19 + ((i * 37) % 29);
          const travel = reducedMotion
            ? 1.55
            : 0.46 + speed * (1 - Math.exp(-age * 4)) * 0.25;
          direction
            .set(
              Math.cos(angle),
              Math.sin(angle) * 0.88,
              0.35 - ((i * 13) % 17) * 0.085,
            )
            .normalize();
          if (i < forks && !reducedMotion && age < 0.19)
            filament(i, travel, 1.6 * (1 - age / 0.19));
          const width = (0.12 + 0.068 * (i % 3)) * fade;
          const length = reducedMotion
            ? 0.9
            : (0.7 + speed * 0.087) * fade * fade;
          put(
            streaks,
            direction.x * travel,
            direction.y * travel - (reducedMotion ? 0 : 7 * age * age),
            direction.z * travel - 0.55,
            width,
            width,
            length,
            i % 3 === 0 ? white : i % 3 === 1 ? LANCE_COLOR : gold,
            strength * fade * 1.8,
            direction,
          );
        }
      }
      for (const mesh of group.children) {
        mesh.visible = mesh.count > 0;
        if (!mesh.visible) continue;
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      }
    },
    dispose() {
      for (const mesh of group.children) mesh.dispose();
      disposeGroup(group);
    },
  };
}
