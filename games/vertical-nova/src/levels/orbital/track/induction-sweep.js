import { MathUtils, Vector3 } from 'three';
import { createAmbientClock } from '../../../presentation/ambient-clock.js';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';

export function createInductionSweep(trackLength, slotScale = 1) {
  const clock = createAmbientClock();
  // Whole numbers of crests and transverse bars meet across the lap seam.
  const sweep = {
    value: new Vector3(
      0.15,
      Math.max(1, Math.round(trackLength / 112)) / trackLength,
      Math.max(1, Math.round(trackLength / 32)) / trackLength,
    ),
  };
  let previousTime;

  return {
    bind(material, { deck, uvScale }) {
      appendShaderPatch(
        material,
        `-orbital-induction-sweep-v2-${uvScale}-${slotScale}`,
        (shader) => {
          shader.uniforms.orbitalSweep = sweep;
          shader.vertexShader = replaceShader(
            `${deck ? 'attribute vec2 roadCoord;' : ''}
          varying vec2 vInductionCoord;
          ${shader.vertexShader}`,
            '#include <begin_vertex>',
            `#include <begin_vertex>
          vInductionCoord = ${deck ? 'roadCoord' : `vec2(uv.y * ${uvScale.toFixed(1)}, 0.0)`};`,
          );
          shader.fragmentShader = replaceShader(
            `uniform vec3 orbitalSweep;
          varying vec2 vInductionCoord;
          ${shader.fragmentShader}`,
            '#include <lights_physical_fragment>',
            `float station = vInductionCoord.x;
          float phase = station * orbitalSweep.y - orbitalSweep.x;
            float wave = smoothstep(0.31, 0.97, 0.5 + 0.5 * cos(6.2831853 * phase));
          float zone = vRoadNeon.a;
          ${
            deck
              ? `
          // A lattice pattern on the solid plates gives way to the actual cut
          // runners and crossbars. Both use the same travelling light phase.
          float across = abs(vInductionCoord.y);
          float fromRunner = min(abs(across - ${(4.8 * slotScale).toFixed(4)}), abs(across - ${(12.9 * slotScale).toFixed(4)}));
          float runnerAA = max(0.035, fwidth(across) * 0.55);
          float runners = 1.0 - smoothstep(0.2 - runnerAA, 0.2 + runnerAA, fromRunner);
          float barMetres = abs(fract(station * orbitalSweep.z + 0.5) - 0.5) / orbitalSweep.z;
          float barAA = max(0.04, fwidth(station) * 0.55);
          float bars = 1.0 - smoothstep(0.52 - barAA, 0.52 + barAA, barMetres);
          // Fade only subpixel detail so an approaching bar stays crisp.
          float grid = max(runners * (1.0 - smoothstep(0.25, 0.85, runnerAA)),
                           bars * (1.0 - smoothstep(0.52, 1.8, barAA)));
          // Inset insulated conductors into each coloured rail. Keep the
          // centre of the running strips clear for pads and directional marks.
          float recess = (1.-smoothstep(.045-runnerAA,.045+runnerAA,abs(fromRunner-.55)))
                         * (1.-smoothstep(.06,.25,runnerAA));
          float coupler = 1.-smoothstep(.08-barAA,.08+barAA,abs(barMetres-.72));
          float cut = max(recess,coupler*(1.-smoothstep(.07,.32,barAA)));
          diffuseColor.rgb *= 1.-zone*.74*cut;
          totalEmissiveRadiance *= 1.-zone*.91*cut;
          float printed = grid * (1.0 - zone) * (0.29 + 0.82 * wave);
          totalEmissiveRadiance += vec3(0.09, 0.42, 0.62) * printed * cassetteFinish;
            totalEmissiveRadiance += vRoadNeon.rgb * zone * wave * ((.34 + .78*runners) * cassetteFinish * (1.-cut));`
              : `totalEmissiveRadiance += vRoadNeon.rgb * zone * wave * ${material.emissive.getHex() ? '1.25' : '.05'};`
          }
          #include <lights_physical_fragment>`,
          );
          if (deck)
            shader.fragmentShader = replaceShader(
              shader.fragmentShader,
              '#include <lights_fragment_end>',
              `#include <lights_fragment_end>
            // Compress the glancing solar reflection on the satin clear film.
            vec3 glint = reflectedLight.directSpecular;
            float peak = max(glint.r, max(glint.g, glint.b));
            reflectedLight.directSpecular = glint / (1. + peak * 1.45);`,
            );
        },
      );
    },
    update(frame, now) {
      const time = clock(frame, now);
      if (
        previousTime !== undefined &&
        !frame.reset &&
        !frame.settings?.reducedMotion &&
        ['title', 'countdown', 'racing'].includes(frame.mode)
      ) {
        const elapsed = MathUtils.clamp(time - previousTime, 0, 0.1);
        sweep.value.x = (sweep.value.x + elapsed * 1.25) % 1;
      }
      previousTime = time;
    },
  };
}
