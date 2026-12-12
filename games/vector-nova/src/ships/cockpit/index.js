import * as T from 'three';
import { createLifetime } from '../../core/lifecycle.js';
import { assembly, designAspect, finishes, slope } from './construction.js';
import { createInstruments } from './instruments.js';
import { windscreen } from './glazing.js';
import { kestrel } from './kestrel.js';
import { shrike } from './shrike.js';
import { bastion } from './bastion.js';
import { needle } from './needle.js';

const builders =
  import.meta.env?.VN_EDITION === 'demo'
    ? { kestrel }
    : { kestrel, shrike, bastion, needle };
export function createCockpit(spec, reflection) {
  const lifetime = createLifetime();
  const scene = new T.Scene();
  scene.environment = reflection;
  scene.environmentIntensity = 1.12;
  const camera = new T.PerspectiveCamera(
    T.MathUtils.radToDeg(2 * Math.atan(slope)),
    designAspect,
    0.04,
    3,
  );
  const sky = new T.HemisphereLight(0xd7e7ff, 0x737d8c, 1.12);
  const key = new T.DirectionalLight();
  const rim = new T.DirectionalLight(0xddebff, 1.36);
  rim.position.set(-0.61, 0.92, 0.58);
  const bounce = new T.DirectionalLight(0xffe1c1, 0.77);
  bounce.position.set(1, 0.28, 0.71);
  scene.add(sky, key, rim, bounce);
  const frame = new T.Group(),
    dash = new T.Group(),
    yoke = new T.Group();
  frame.name = 'Canopy';
  dash.name = 'Instruments';
  yoke.name = 'Steering yoke';
  scene.add(frame, dash, yoke);
  const materials = finishes(spec.liveryAccent, lifetime);
  const parts = [frame, dash, yoke].map((group) =>
    assembly(group, materials, lifetime),
  );
  const screen = builders[spec.id](...parts);
  // Extend the console below its normal crop when the screen is lifted
  // above the two thumb controls on tall viewports.
  parts[1].plate(
    'carbon',
    0,
    -1.304,
    1.031,
    0.854,
    screen.d + 0.135,
    0.067,
    0.042,
    0.018,
  );
  parts[0].plate('carbon', 0, -1.053, 3.92, 0.794, 0.783);
  const tachometers = parts.map((part) => part.finish()).filter(Boolean);
  frame.add(windscreen(lifetime));
  const updateScreen = createInstruments(dash, spec, screen, lifetime);
  const local = new T.Quaternion();
  const pivot = new T.Vector3(0, -0.26, 0);
  return {
    scene,
    id: spec.id,
    render(renderer, frameData, sun) {
      const { camera: eye, state, settings } = frameData;
      if (camera.aspect !== eye.aspect) {
        camera.aspect = eye.aspect;
        camera.updateProjectionMatrix();
      }
      frame.scale.x = eye.aspect / designAspect;
      const portrait = 1 - T.MathUtils.smoothstep(eye.aspect, 0.57, 1);
      dash.scale.x = T.MathUtils.clamp(eye.aspect / 1.65, 0.65, 1.22);
      dash.scale.y = 1 - 0.32 * portrait;
      yoke.scale.x = dash.scale.x * 1.055;
      const steer = settings.reducedMotion ? 0 : state.steer;
      camera.position.set(
        0.012 * steer,
        0,
        settings.reducedMotion ? 0 : Math.min(0.012, state.speed * 0.00008),
      );
      yoke.rotation.z = -steer * 0.205;
      yoke.position
        .copy(pivot)
        .applyQuaternion(yoke.quaternion)
        .negate()
        .add(pivot);
      // The lower facets of the yoke and the steering column sit under
      // the screen. Keep their motion independent of the instrument hood.
      yoke.position.y += 0.013;
      dash.position.y = 0.021 + 0.125 * screen.d * slope * portrait;
      local.copy(eye.quaternion).invert();
      scene.environmentRotation.setFromQuaternion(local);
      key.position
        .subVectors(sun.position, sun.target.position)
        .normalize()
        .applyQuaternion(local);
      key.color.copy(sun.color);
      key.intensity = Math.min(3, sun.intensity) * 0.68;
      const power =
        state.speed / (frameData.boostSpeed ?? spec.handling.boostSpeed);
      for (const update of tachometers) update(power);
      updateScreen(frameData, power);
      const clear = renderer.autoClear;
      try {
        renderer.autoClear = false;
        renderer.clearDepth();
        renderer.render(scene, camera);
      } finally {
        renderer.autoClear = clear;
      }
    },
    dispose() {
      lifetime.dispose();
      scene.clear();
    },
  };
}
