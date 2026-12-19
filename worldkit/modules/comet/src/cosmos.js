import * as T from 'three';
import { createFlowField, createRingField, createStarField } from './fields.js';
import { fragmentShader } from './sky.js';

const rad = Math.PI / 180;
const up = new T.Vector3(0, 1, 0);
const radius = 11700;
// The starfield is at infinity. The planet, ring plane and tail retain
// observer parallax, in metres and +Y up. Yaw runs from -Z toward +X.
export function createCometSky({
  sun = new T.Vector3(1, 0.4, -0.2),
  yaw = 0,
} = {}) {
  const group = new T.Group();
  group.name = 'Comet / across the rings';
  const sightline = new T.Vector3().setFromSphericalCoords(
    1,
    rad * (90 - 7),
    rad * (180 - yaw),
  );
  const pole = up.clone().projectOnPlane(sightline).normalize();
  pole.applyAxisAngle(sightline, 24 * rad);
  const east = new T.Vector3().crossVectors(sightline, pole).normalize();
  const center = sightline.clone().multiplyScalar(24100);
  const gas = createFlowField();
  const rings = createRingField();
  const uniforms = {
    planet: { value: center.clone().addScaledVector(pole, 5100) },
    radius: { value: radius },
    pole: { value: pole },
    east: { value: east },
    sun: { value: sun.clone().normalize() },
    galactic: { value: new T.Vector3(0.12, 0.82, -0.56).normalize() },
    gas: { value: gas },
    rings: { value: rings },
    clock: { value: 0 },
  };
  const shell = new T.Mesh(
    new T.SphereGeometry(1, 24, 16),
    new T.ShaderMaterial({
      name: 'Comet / copper storms, arc rings and the two tails',
      side: T.BackSide,
      depthWrite: false,
      uniforms,
      vertexShader: `
        varying vec3 direction;
        void main() {
          direction = position;
          vec4 clip = projectionMatrix*vec4(mat3(viewMatrix)*position, 1.);
          gl_Position = clip.xyww;
        }
      `,
      fragmentShader,
    }),
  );
  // At far depth opaque geology masks the sky before its shader runs.
  shell.name = 'Comet / flyby';
  shell.frustumCulled = false;
  shell.renderOrder = 1000;
  const stars = createStarField(uniforms);
  group.add(shell, stars);
  let disposed = false;
  return {
    group,
    stars,
    ownedTextures: [gas, rings],
    // The caller owns both phase along the flyby and turbulence time.
    // That keeps the planet in place while gas flows during pre-roll.
    update({ time = 0, phase = 0 } = {}) {
      if (disposed) return;
      uniforms.clock.value = time;
      const progress = T.MathUtils.clamp(phase, 0, 1);
      uniforms.planet.value
        .copy(center)
        .addScaledVector(pole, 5100 - 10200 * progress)
        .addScaledVector(east, -4300 * progress);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      gas.dispose();
      rings.dispose();
      for (const object of [shell, stars]) {
        object.material.dispose();
        object.geometry.dispose();
      }
      group.clear();
    },
  };
}
