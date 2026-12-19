import * as T from 'three';
import { createAmbientClock } from '../../../presentation/ambient-clock.js';
import { createFlowField, createRingField, createStarField } from './fields.js';
import { fragmentShader } from './sky.js';

const rad = Math.PI / 180;
const up = new T.Vector3(0, 1, 0);
const radius = 11700;
const heading = (yaw, altitude) =>
  new T.Vector3().setFromSphericalCoords(
    1,
    rad * (90 - altitude),
    rad * (180 - yaw),
  );

export function cometSun() {
  return heading(78, 24);
}

// Project all sky elements in one coordinate system. The starfield is at
// infinity. The giant, ring plane and ejecta remain in world space even in
// the airborne camera, where the last supported track station can be stale.
export function createGlasswakeCosmos({ settings = {}, shape = false } = {}) {
  const group = new T.Group();
  group.name = 'Glasswake / across the rings';
  group.userData.spaceBackdrop = true;
  group.userData.aoExclude = true;
  const sun = cometSun();
  const descriptor = {
    group,
    far: 19500,
    sunDirection: sun,
    sunColor: '#ffe6ce',
    sunIntensity: shape ? 2.4 : 3.35,
    ambientSky: '#b6d9ff',
    ambientGround: '#4b7fc7',
    ambientIntensity: shape ? 1.55 : 1.06,
    fillColor: '#a4cfff',
    fillIntensity: 0.77,
    environmentIntensity: 0.72,
  };
  if (shape)
    return { ...descriptor, ownedTextures: [], dispose: () => group.clear() };
  const sightline = heading(-28, 7);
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
    sun: { value: sun },
    galactic: { value: new T.Vector3(0.12, 0.82, -0.56).normalize() },
    gas: { value: gas },
    rings: { value: rings },
    clock: { value: 0 },
  };
  const shell = new T.Mesh(
    new T.SphereGeometry(1, 24, 16),
    new T.ShaderMaterial({
      name: 'Glasswake / copper storms, arc rings and the two tails',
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
  shell.name = 'Glasswake / flyby';
  shell.frustumCulled = false;
  shell.renderOrder = 1000;
  group.add(shell, createStarField(uniforms));
  const ambient = createAmbientClock();
  let disposed = false;
  return {
    ...descriptor,
    ownedTextures: [gas, rings],
    update(frame = {}) {
      if (disposed) return;
      const still = (frame.settings ?? settings).reducedMotion;
      const time = ambient(frame);
      uniforms.clock.value = still ? 0 : time;
      // Visible from both hemispheres in one uninterrupted passage. Use
      // race time for the encounter so a long countdown never skips it.
      const phase = still
        ? 0
        : T.MathUtils.smootherstep(frame.time ?? 0, 0, 110);
      uniforms.planet.value
        .copy(center)
        .addScaledVector(pole, 5100 - 10200 * phase)
        .addScaledVector(east, -4300 * phase);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      gas.dispose();
      rings.dispose();
      for (const object of group.children) {
        object.material.dispose();
        object.geometry.dispose();
      }
      group.clear();
    },
  };
}
