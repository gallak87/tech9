import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';

// The two Awakening slots stay allocated for shader stability. Only the
// sections where a valve is glowing need the expensive LTC integrations.
export function finishSpireLighting(group) {
  fadeSunShadowEdges(group, { boundPointLights: true });
  const materials = new Set();
  group.traverse((object) => {
    for (const m of [object.material].flat()) {
      if (!m?.isMeshStandardMaterial || materials.has(m)) continue;
      materials.add(m);
      appendShaderPatch(m, '/awakening-slots', (shader) => {
        shader.fragmentShader = replaceShader(
          shader.fragmentShader,
          'RE_Direct_RectArea( rectAreaLight,',
          'if (any(greaterThan(rectAreaLight.color,vec3(0.)))) RE_Direct_RectArea( rectAreaLight,',
        );
      });
    }
  });
}
