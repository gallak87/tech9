import * as T from 'three';
import { createCometSky } from '@worldkit/environment/comet';
import { createAmbientClock } from '../../../presentation/ambient-clock.js';

export function cometSun() {
  const rad = Math.PI / 180;
  return new T.Vector3().setFromSphericalCoords(
    1,
    rad * (90 - 24),
    rad * (180 - 78),
  );
}

export function createGlasswakeCosmos({
  settings = {},
  shape = false,
  yaw = -28,
  duration = 110,
} = {}) {
  const sun = cometSun();
  const sky = shape ? null : createCometSky({ sun, yaw });
  const group = sky?.group ?? new T.Group();
  group.name = 'Glasswake / across the rings';
  group.userData.spaceBackdrop = true;
  group.userData.aoExclude = true;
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
  if (!sky)
    return { ...descriptor, ownedTextures: [], dispose: () => group.clear() };
  sky.stars.userData.reflectionExclude = true;
  const ambient = createAmbientClock();
  return {
    ...descriptor,
    ownedTextures: sky.ownedTextures,
    update(frame = {}) {
      const still = (frame.settings ?? settings).reducedMotion;
      const time = ambient(frame);
      // The gas flows before green. Race time controls the ring crossing so
      // a long countdown never advances the encounter.
      sky.update({
        time: still ? 0 : time,
        phase: still
          ? 0
          : T.MathUtils.smootherstep(frame.time ?? 0, 0, duration),
      });
    },
    dispose: sky.dispose,
  };
}
