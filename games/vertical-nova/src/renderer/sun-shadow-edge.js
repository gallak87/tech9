import { ShaderChunk } from 'three';
import {
  appendShaderPatch,
  boundPointLightWork,
  replaceShader,
} from './shader-patch.js';

// A moving orthographic sun map cuts a hard line across long shadow
// receivers. Fade its last band in light space without changing the
// frustum, texel density or shadows from other lights.
const lights = replaceShader(
  ShaderChunk.lights_fragment_begin,
  'directionalLightShadow.shadowIntensity,',
  `directionalLightShadow.shadowIntensity *
    (1. - smoothstep(.385, .495, max(
      abs(vDirectionalShadowCoord[ i ].x - .5),
      abs(vDirectionalShadowCoord[ i ].y - .5)
    ))),`,
);

const boundedLights = boundPointLightWork(lights);
// A rolled course uses a small pool of spotlights, most of which are
// out of range at a given fragment. Skip only their zero-contribution BRDF.
const spotStart = lights.indexOf('#if ( NUM_SPOT_LIGHTS');
const boundedSpots =
  lights.slice(0, spotStart) +
  replaceShader(
    lights.slice(spotStart),
    'RE_Direct( directLight,',
    'if ( directLight.visible ) RE_Direct( directLight,',
  );
const boundedPools = boundPointLightWork(boundedSpots);
const finished = new WeakSet();
export function fadeSunShadowEdges(
  group,
  { boundPointLights = false, boundSpotLights = false } = {},
) {
  const key =
    '/sun-shadow-edge-v1' +
    (boundSpotLights ? '/bounded-spots-v1' : '') +
    (boundPointLights ? '/bounded-lights-v1' : '');
  const chunk = boundSpotLights
    ? boundPointLights
      ? boundedPools
      : boundedSpots
    : boundPointLights
      ? boundedLights
      : lights;
  group.traverse((object) => {
    if (!object.receiveShadow && !boundPointLights && !boundSpotLights) return;
    for (const material of [object.material].flat()) {
      if (!material?.isMeshStandardMaterial || finished.has(material)) continue;
      finished.add(material);
      appendShaderPatch(material, key, (shader) => {
        shader.fragmentShader = replaceShader(
          shader.fragmentShader,
          '#include <lights_fragment_begin>',
          chunk,
        );
      });
    }
  });
}
