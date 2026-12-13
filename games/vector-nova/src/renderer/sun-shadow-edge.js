import { ShaderChunk } from 'three';
import { appendShaderPatch, replaceShader } from './shader-patch.js';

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

const finished = new WeakSet();
export function fadeSunShadowEdges(group) {
  group.traverse((object) => {
    if (!object.receiveShadow) return;
    for (const material of [object.material].flat()) {
      if (!material?.isMeshStandardMaterial || finished.has(material)) continue;
      finished.add(material);
      appendShaderPatch(material, '/sun-shadow-edge-v1', (shader) => {
        shader.fragmentShader = replaceShader(
          shader.fragmentShader,
          '#include <lights_fragment_begin>',
          lights,
        );
      });
    }
  });
}
