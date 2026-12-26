import * as T from 'three';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';
import { SAND_RULES, visitSaffronCuts } from './sand.js';

// One metre per row along the road (the same strips as the contact solver),
// four samples per metre across it. Only the five drift regions need storage.
// Red is the signed distance to an exposed edge in a two-metre window.
export function createCutMask(track, material) {
  const stride = 256;
  const width = track.width * 4;
  const height = stride * SAND_RULES.drifts.length;
  const data = new Uint8Array(width * height);
  const texture = new T.DataTexture(data, width, height, T.RedFormat);
  texture.name = 'Saffron / scoured glass';
  texture.magFilter = texture.minFilter = T.LinearFilter;
  texture.needsUpdate = true;

  appendShaderPatch(material, '/saffron-cuts-v1', (shader) => {
    shader.uniforms.scoured = { value: texture };
    const header = 'uniform sampler2D scoured; varying vec2 vTrail;';
    shader.vertexShader = replaceShader(
      header + '\nattribute vec3 cutCoord;\n' + shader.vertexShader,
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vTrail = cutCoord.xy;
      float raked = texture2D(scoured, vTrail).r;
      transformed -= normal * cutCoord.z * smoothstep(.0,.48,raked);`,
    );
    shader.fragmentShader = replaceShader(
      header + '\n' + shader.fragmentShader,
      '#include <color_fragment>',
      `#include <color_fragment>
      float cleared = texture2D(scoured, vTrail).r;
      if (cleared >= .5) discard;
      diffuseColor.rgb *= 1. + .24 * smoothstep(.0, .3, cleared)
                                    - .46 * smoothstep(.3, .5, cleared);`,
    );
  });

  // Feather into the still-covered side of the bank. The 50% contour, not
  // the blurred outer perimeter, is exactly the radius used by simulation.
  let occupied = false;
  function update(time) {
    const previous = occupied;
    if (previous) data.fill(0);
    occupied = false;
    visitSaffronCuts(track, time, (row, lateral, radius) => {
      const i = SAND_RULES.drifts.findIndex(
        (d) => Math.abs(row - d.center) < stride / 2,
      );
      const offset = row - SAND_RULES.drifts[i].center + (i + 0.5) * stride;
      const center = (lateral + track.width / 2) * 4;
      const reach = (radius + 1) * 4;
      const first = Math.max(0, Math.floor(center - reach));
      const end = Math.min(width, Math.ceil(center + reach));
      for (let x = first; x < end; x++) {
        const edge = radius - Math.abs(x + 0.5 - center) / 4;
        const index = offset * width + x;
        data[index] = Math.max(
          data[index],
          Math.min(255, Math.round((1 + edge) * 127.5)),
        );
      }
      occupied = true;
    });
    if (previous || occupied) texture.needsUpdate = true;
  }

  return {
    update,
    offset(index, distance) {
      return (
        (distance - SAND_RULES.drifts[index].center + (index + 0.5) * stride) /
        height
      );
    },
    dispose: () => texture.dispose(),
  };
}
