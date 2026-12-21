import { Vector4 } from 'three';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';
import { orielIslandEdge } from '../hazards.js';

// Work in the same metric coordinates as the stonework. All three markings
// stay flush on the bank, even when a single chevron spans several slab faces.
const deck = `
  if (approach.z > 0.) {
    float s = civicCoord.x - approach.x;
    float x = approach.y == 0. ? abs(civicCoord.y) : civicCoord.y * approach.y;

    // Twin inlaid arrowheads at 250, 170 and 90 m. Their tips always
    // point towards decreasing x, i.e. away from the closing side.
    float groupIndex = clamp(floor((s + 290.) / 80.), 0., 2.);
    float along = abs(s + 250. - 80. * groupIndex);
    float wing = x - .36 * along + .68 * groupIndex;
    float arrow = abs(abs(wing - 7.5) - 2.15);
    float pixel = footprint.y + .36 * footprint.x;
    float trim = civicBand(arrow, 1.47, pixel) * civicBand(along, 12., footprint.x);
    float glass = civicBand(arrow, 1.09, pixel) * civicBand(along, 11.5, footprint.x);
    float strength = (.65 + .37 * groupIndex) * (1. - .3 * smoothstep(0., 12., along));

    // Stretch the divider's easing back over the approach, meeting its
    // inside edge as it reaches full width. Keep the centre clear at jumps.
    float t = clamp((s + 150.) / (150. + approach.z), 0., 1.);
    float sweep = t*t*t*(10. + t*(-15. + 6.*t));
    float key = x - mix(18.1, approach.w - .85, sweep);
    float line = smoothstep(-150., -142., s) * (1. - smoothstep(approach.z - 8., approach.z, s));
    float w = footprint.y + .12 * footprint.x;
    float seat = civicBand(key, .53, w) * line;
    float lens = civicBand(key, .31, w) * line;
    vec3 bronze = vec3(.055,.025,.008) + .065 * outgoingLight;
    outgoingLight = mix(outgoingLight, bronze, max(trim, seat));
    outgoingLight += vec3(2.35,.49,.008) * max(glass * strength, lens);
    outgoingLight += vec3(.7,.34,.045) * max(glass * strength * civicBand(arrow, .53, pixel),
                                             line * civicBand(key, .14, w));
  }
`;

// The first few metres of the divider coincide with the outer rail.
// Continue the same stripes across both faces at that joint.
const nose = `
  float s = civicCoord.x - approach.x;
  float h = fwidth(y);
  if (approach.z > 0. && s >= 0. && s < approach.z) {
    float fade = 1. - smoothstep(approach.z - 12., approach.z, s);
    float plate = fade * civicBand(y - .90, .78, h);
    float slash = mod(s - 2.8 * y, 7.) - 3.5;
    float stripe = civicBand(slash, 1.72, footprint.x + 2.8*h) * civicBand(y - .90, .63, h);
    outgoingLight = mix(outgoingLight, vec3(.035,.018,.006) + .04 * outgoingLight
                                       + vec3(2.8,.65,.01) * stripe, plate);
  }
`;

const rail = `
  float station = civicCoord.x - panel;
  float lead = approach.x - station;
  if (approach.z > 0. && lead <= 350. && lead >= 5.) {
    // The phase is common to a whole lamp. A steady pilot light keeps
    // the sequence readable between crests and with motion disabled.
    float phase = (station / 100. - warningTime) * 6.283185;
    float wave = warningTime < 0. ? .5 : pow(.5 + .5 * cos(phase), 3.);
    float pocket = civicBand(y - .65, .40, w) * civicBand(panel + .7*y, 3.88, footprint.x);
    float strip = civicBand(y - .65, .25, w) * civicBand(panel + .7*y, 3.58, footprint.x);
    float core = civicBand(y - .65, .11, w);
    outgoingLight = mix(outgoingLight, vec3(.047,.025,.009) + .04 * outgoingLight, pocket);
    outgoingLight += (vec3(2.4,.49,.012) + vec3(.91,.42,.06) * core) * strip * (.44 + 2.3 * wave);
  } else if (approach.z > 0. && abs(lead) < 5.) {
    // Blank the pocket straddling the join to leave room for the nose.
    outgoingLight = mix(outgoingLight, vec3(.18,.105,.048), slot);
  }
  ${nose}
`;

const divider = `
  float band = civicBand(y - .845, .175, fwidth(y));
  outgoingLight = mix(outgoingLight, vec3(.66,.25,.036), band);
  ${nose}
`;

export function finishNarrowings(track, stone, rim, island) {
  // A paired launch uses the same approach in both directions across the
  // slab. Its zero side mirrors the paint and enables both rows of lamps.
  const approaches = track.challenges
    .filter((c) => c.kind === 'garden' || c.side > 0)
    .map(
      (c) =>
        new Vector4(
          c.start,
          c.kind === 'launch' ? 0 : c.side,
          c.center - c.plateau - c.start,
          c.side * orielIslandEdge(c, c.center),
        ),
    );
  const clock = { value: 0 };
  const count = approaches.length;
  if (!count) return;
  for (const [material, finish] of [
    [stone, deck],
    [rim, rail],
    [island, divider],
  ]) {
    appendShaderPatch(material, ':oriel-narrowings-' + count, (shader) => {
      shader.uniforms.narrowings = { value: approaches };
      if (material === rim) shader.uniforms.warningTime = clock;
      // Allow for half a lamp bay and one extra sweep row at the start.
      // Flat interpolation prevents blending unrelated bend coordinates.
      shader.vertexShader =
        `
        uniform vec4 narrowings[${count}];
        flat varying vec4 approach;
      ` +
        replaceShader(
          shader.vertexShader,
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        approach = vec4(0.);
        for (int i = 0; i < ${count}; i++) {
          vec4 a = narrowings[i];
          float d = roadCoord.x - a.x;
          if (d >= -360. && d <= a.z + 5. ${material === rim ? '&& a.y * roadCoord.y >= 0.' : ''})
            approach = a;
        }
      `,
        );
      shader.fragmentShader =
        'flat varying vec4 approach;\n' +
        (material === rim ? 'uniform float warningTime;\n' : '') +
        replaceShader(
          shader.fragmentShader,
          '#include <opaque_fragment>',
          finish + '\n#include <opaque_fragment>',
        );
    });
  }
  return ({ time, settings }) => {
    clock.value = settings?.reducedMotion ? -1 : time;
  };
}
