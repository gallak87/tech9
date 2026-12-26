import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';

export function emitIntakeOpenLoadBed({
  track,
  a,
  b,
  side,
  station,
  casingHeight,
  housingGeometry,
  staticPart,
  materials,
}) {
  const scale = (profile) =>
    profile.map(([x, y]) => [x * side, y > 0 ? y * casingHeight : y]);
  const emit = (profile, from, to, material, name) => {
    if (to <= from + 0.01) return;
    staticPart(
      housingGeometry(track, from, to, scale(profile)),
      material,
      name,
    );
  };
  // Original structural envelope, with a 9 m wide opening down to y=-10.
  // Its outer wall and full bottom sole are retained. The profile's notch
  // exposes real depth rather than putting a dark decal over an opaque lid.
  emit(
    [
      [40, -5],
      [40, -24],
      [65, -24],
      [65, 9],
      [61, 13],
      [61, -10],
      [52, -10],
      [52, 15],
      [49, 15],
      [49, -5],
    ],
    a,
    b,
    materials.cast,
    'Intake / open cast bearing-bed recess',
  );
  const fullHood = [
    [49, 15],
    [49, 20],
    [60, 20],
    [66, 14],
    [66, 9],
    [60, 15],
  ];
  if (station || b - a < 24) {
    // A complete short guard remains directly beneath each working bearing.
    emit(
      fullHood,
      a,
      b,
      materials.shell,
      'Intake / removable bearing-station hood',
    );
    return;
  }
  // Narrow folded returns border a wide visible recess between bearing stations.
  emit(
    [
      [49, 15],
      [49, 20],
      [52, 20],
      [52, 15],
    ],
    a,
    b,
    materials.shell,
    'Intake / inner folded guard return',
  );
  emit(
    [
      [63, 12],
      [63, 17],
      [66, 14],
      [66, 9],
    ],
    a,
    b,
    materials.shell,
    'Intake / outer folded guard return',
  );
  const endLength = Math.min(7, (b - a) / 4);
  for (const [from, to] of [
    [a, a + endLength],
    [b - endLength, b],
  ]) {
    emit(fullHood, from, to, materials.shell, 'Intake / removable end cover');
    // Full-depth cast end bulkheads support the covers and exposed trough.
    emit(
      [
        [49, -10],
        [61, -10],
        [61, 13],
        [60, 15],
        [49, 15],
      ],
      from,
      to,
      materials.cast,
      'Intake / bearing-bed end diaphragm',
    );
  }
}

// The working face folds up into the outside of each screw. Keep the
// opposing shoulder low so the driver sees through the next change of bank.
// The load beds carry these liners, outside the running sheet and its rim.
const chutes = [
  [360, 855, 1, 20],
  [815, 1355, -1, 17],
  [2610, 2990, -1, 11],
  [2950, 3420, 1, 17],
  [4325, 4740, -1, 16],
  [4670, 5120, 1, 14],
  [5400, 5870, -1, 19],
  [5810, 6230, 1, 17],
  [7270, 7670, -1, 13],
  [7850, 8210, 1, 10],
  [8790, 9160, -1, 14],
  [9510, 9830, -1, 12],
];

export function hasLiner(distance, side) {
  return chutes.some(
    ([start, end, wall]) =>
      wall === side && distance >= start - 12 && distance <= end + 12,
  );
}

// Register wear with the rolled profile, including through the inversions.
// The upper edge stays oxidised. Lower down, impacts rub bright running
// scores through the scale and across the replaceable plate joints.
function chuteSteel(steel, finish) {
  const liner = steel.clone();
  liner.name = 'Colossus / scoured chute steel';
  finish.bind(liner, 'steel', 'road');
  return appendShaderPatch(liner, '/chute-v1', (shader) => {
    const varying = '\nvarying vec2 steelCoord;';
    for (const key of ['vertexShader', 'fragmentShader']) {
      shader[key] = replaceShader(
        shader[key],
        '#include <common>',
        '#include <common>' + varying,
      );
    }
    shader.vertexShader = replaceShader(
      shader.vertexShader,
      '#include <begin_vertex>',
      '#include <begin_vertex>\nsteelCoord = uv;',
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <metalnessmap_fragment>',
      `
      #include <metalnessmap_fragment>
      vec2 p = steelCoord;
      vec2 aa = max(fwidth(p),vec2(.002));
      float grit = texture2D(industrialDetail,p*vec2(.011,.31)).g-.19;
      float wear = 1.-smoothstep(.5,2.6,abs(p.y-5.1+grit*4.));
      float scrape = clamp(.46+grit*5.2+.7*(detailLuma-.19),.0,1.);
      float cut = abs(mod(p.x,29.)-14.5);
      float joint = 1.-smoothstep(.086,.12+aa.x,cut);
      float bevel = 1.-smoothstep(.23,.36+aa.x,cut);
      float recess = length(vec2(cut-1.1,abs(p.y-7.7)-3.4));
      float socket = 1.-smoothstep(.35,.43+length(aa),recess);
      float head = 1.-smoothstep(.20,.28+length(aa),recess);
      float nearPlate = 1.-smoothstep(.2,1.35,length(aa));
      float shade = 1.-.38*smoothstep(10.6,13.,p.y);
      vec3 oxide = vec3(.083,.073,.061)*(.73+detailLuma);
      vec3 face = mix(diffuseColor.rgb,oxide,.4-.21*scrape);
      face = mix(face,vec3(.38,.39,.40),wear*(.22+.68*scrape));
      face *= shade*(.8+.25*scrape+.62*detailLuma);
      diffuseColor.rgb = face*(1.+nearPlate*(.37*bevel-1.17*joint-.55*socket+.88*head));
      roughnessFactor = clamp(.59-.24*scrape*wear+.09*socket*nearPlate,.34,.72);
      metalnessFactor = .52+.24*wear;
    `,
    );
  });
}

export function formChutes({
  track,
  housingGeometry,
  staticPart,
  materials,
  finish,
  owned,
}) {
  const liner = finish ? chuteSteel(materials.steel, finish) : materials.steel;
  if (finish) owned.add(liner);
  const mapPlate = (s, x, y) => [s, y * 16];
  for (const [start, end, side, rise] of chutes) {
    const formed = {
      sample(s) {
        const frame = track.sample(s);
        const u = (s - start) / (end - start);
        const t = Math.min(1, u / 0.29, (1 - u) / 0.33);
        const height = 2 + (rise - 2) * t * t * (3 - 2 * t);
        frame.up.multiplyScalar(height);
        return frame;
      },
    };
    function fold(material, profile, name) {
      staticPart(
        housingGeometry(
          formed,
          start,
          end,
          profile.map(([x, y]) => [x * side, y]),
          material === liner ? mapPlate : null,
        ),
        material,
        'Chute / ' + name,
      );
    }
    fold(
      materials.cast,
      [
        [38.1, -0.22],
        [52, -0.22],
        [52, 0.92],
        [46.3, 0.92],
        [45.75, 0.66],
        [44.6, 0.43],
        [42.9, 0.24],
        [40.6, 0.12],
        [38.1, 0.08],
      ],
      'curved backing',
    );
    fold(
      liner,
      [
        [38.08, 0.068],
        [40.7, 0.1],
        [43, 0.22],
        [44.8, 0.41],
        [45.9, 0.64],
        [46.4, 0.84],
        [45.6, 0.84],
        [45, 0.65],
        [44, 0.46],
        [42.4, 0.29],
        [40.4, 0.19],
        [38.08, 0.14],
      ],
      'wear liner',
    );
    fold(
      materials.shell,
      [
        [45, 0.8],
        [52.2, 0.8],
        [54, 0.92],
        [52.5, 1],
        [46, 1],
        [45, 0.96],
      ],
      'rolled lip',
    );
  }
}
