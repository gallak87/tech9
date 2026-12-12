import { ShaderChunk } from 'three';
import {
  appendShaderPatch,
  replaceShader,
} from '../../renderer/shader-patch.js';

// Tall ribs cast across hundreds of metres of open sand. Blend only the
// directional shadow at the receiver boundary. A hard cutoff slices dark
// wedges into dunes and the bank ahead as the sun follows the camera.
const lights = replaceShader(
  ShaderChunk.lights_fragment_begin,
  'directionalLightShadow.shadowIntensity,',
  `directionalLightShadow.shadowIntensity *
    (1. - smoothstep(.385, .495, max(
      abs(vDirectionalShadowCoord[ i ].x - .5),
      abs(vDirectionalShadowCoord[ i ].y - .5)
    ))),`,
);

export function fadeSaffronShadows(group) {
  const finished = new Set();
  group.traverse((object) => {
    if (!object.receiveShadow) return;
    for (const material of [object.material].flat()) {
      if (!material?.isMeshStandardMaterial || finished.has(material)) continue;
      finished.add(material);
      appendShaderPatch(material, '/saffron-sun-edge-v1', (shader) => {
        shader.fragmentShader = replaceShader(
          shader.fragmentShader,
          '#include <lights_fragment_begin>',
          lights,
        );
      });
    }
  });
}
