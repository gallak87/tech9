import {
  appendShaderPatch,
  boundPointLightWork,
  replaceShader,
} from '../../../renderer/shader-patch.js';
import { ShaderChunk } from 'three';

const finished = new WeakSet();
const boundedLights = boundPointLightWork(ShaderChunk.lights_fragment_begin);

export function finishZephyrLighting(group) {
  group.traverse((object) => {
    for (const material of [object.material].flat().filter(Boolean)) {
      if (!material.isMeshStandardMaterial || finished.has(material)) continue;
      finished.add(material);
      appendShaderPatch(material, ':zephyr-bounded-lights-v1', (shader) => {
        shader.fragmentShader = replaceShader(
          shader.fragmentShader,
          '#include <lights_fragment_begin>',
          boundedLights,
        );
      });
    }
  });
}
