import * as THREE from 'three';

// Keep the two exhaust channels and their split chevrons on the same opaque
// deck. Fit complete arrows between the end caps, even on short grid strips.
export function createVectorDeckMaterial(materials, pulseUniforms, device) {
  const material = materials.case;
  const from = device.distance - device.length / 2;
  const span = Math.max(1, device.length - 1.8);
  const rows = Math.max(1, Math.round(span / 7.4));
  const uniforms = {
    ...pulseUniforms,
    deckLayout: {
      value: new THREE.Vector4(
        device.lateral,
        device.width * 0.4,
        from + 0.9,
        rows / span,
      ),
    },
    deckRows: { value: rows },
    deckGold: { value: materials.signal.color },
    deckWhite: { value: materials.white.color },
    deckGoldEmission: { value: materials.signal.emissive },
    deckWhiteEmission: { value: materials.white.emissive },
    deckIntensity: { value: new THREE.Vector2() },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 roadCoord; uniform vec4 deckLayout; varying vec2 pickupCoord;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\npickupCoord = roadCoord - deckLayout.xz; pickupCoord.y *= deckLayout.w;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
      uniform vec4 deckLayout;
      uniform vec3 deckGold, deckWhite, deckGoldEmission, deckWhiteEmission;
      uniform vec2 deckIntensity;
      uniform float deckRows, pickupTime, pickupMotion, pickupPop;
      varying vec2 pickupCoord;
      // Integral of a repeated unit-period box; differencing the integral is
      // stable even when several stripes fit inside a distant screen pixel.
      float deckIntegral(float x, float width) {
        x = clamp(x, 0., deckRows);
        return floor(x) * width + min(fract(x), width);
      }
      float deckStripe(float x, float footprint, float width) {
        float lo = deckIntegral(x - footprint * .5, width);
        float hi = deckIntegral(x + footprint * .5, width);
        return clamp((hi - lo) / footprint, 0., 1.);
      }
    `,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      float lateral = abs(pickupCoord.x);
      float pixel = max(.001, fwidth(pickupCoord.x));
      float wing = clamp(lateral / deckLayout.y, 0., 1.);
      float row = pickupCoord.y;
      // Give the central V a steep rake so it still reads at chase height.
      float arrow = row - max(.64 - wing * 1.28, .22 * (1. - wing));
      float footprint = max(.0005, fwidth(arrow));
      // A dark channel splits the gold wing and its bright leading bevel.
      float channelRadius = clamp(deckLayout.y * .115, .45, 1.);
      float nozzle = abs(lateral - deckLayout.y * .625);
      float channel = clamp((channelRadius - nozzle) / pixel + .5, 0., 1.);
      float trim = channel - clamp((channelRadius * .92 - nozzle) / pixel + .5, 0., 1.);
      float face = clamp((deckLayout.y - lateral) / pixel + .5, 0., 1.) * (1. - channel);
      float gold = deckStripe(arrow - wing * .07, footprint, .28 - wing * .07) * face;
      float white = deckStripe(arrow - .31, footprint, .04) * face;
      float paint = clamp(gold + white, 0., 1.);
      float powered = smoothstep(.06, .4, deckIntensity.x);
      vec3 glaze = mix(vec3(1.), mix(vec3(1., .86, .57), vec3(1., .49, .24), wing), powered);
      diffuseColor.rgb *= 1. - channel * .82;
      diffuseColor.rgb = diffuseColor.rgb * (1. - paint) + deckGold * glaze * gold * .65 + deckWhite * (white * .8 + trim * .2);
    `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
      roughnessFactor = max(roughnessFactor, .56) * (1. - paint) + .46 * gold + .38 * white;
    `,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
      metalnessFactor = metalnessFactor * (1. - paint) + .22 * gold + .25 * white;
    `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
      // Two hot cores advance nose first, drawing a long, narrowing amber
      // plume behind them. Resolve subpixel pulses into a steady light.
      float aft = fract(pickupTime * .85 * pickupMotion - row / 3.);
      float plume = smoothstep(0., .06, aft) * (1. - smoothstep(.06, .93, aft));
      float flow = mix(.46, plume, 1. - smoothstep(.45, 1.5, fwidth(row)));
      float ignition = pickupPop * pickupMotion;
      float thrust = mix(flow, 1., ignition);
      float jetWidth = channelRadius * (.24 + thrust * .68);
      float radius = max(jetWidth, pixel);
      float d = nozzle / radius;
      float jet = exp2(-3. * d * d) * (jetWidth / radius) * powered;
      float core = jet * jet * jet;
      vec3 amber = deckGoldEmission * deckIntensity.x;
      vec3 hot = deckWhiteEmission * deckIntensity.y;
      totalEmissiveRadiance += amber * (glaze * gold * (.23 + .22 * thrust)
        + vec3(1., .58, .32) * (jet * (.38 + thrust) + trim * .23))
        + hot * (white * .65 + core * (.52 + 1.65 * thrust + ignition));
    `,
      );
  };
  material.customProgramCacheKey = () => 'vector-filtered-deck-v2';
  return { material, intensity: uniforms.deckIntensity.value };
}
