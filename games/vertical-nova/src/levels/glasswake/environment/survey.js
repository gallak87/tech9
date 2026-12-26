import * as T from 'three';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';
import { beamTransform } from '../../../track/geometry.js';

const enamel = 0xd8e1e5,
  blue = 0x415e79,
  carbon = 0x11253c,
  foil = 0xc27836,
  vermilion = 0xdb4d14;
const amber = new T.Color(3.6, 1.19, 0.14),
  cold = new T.Color(0.52, 1.47, 2.02);
const turn = Math.PI * 2;

// Pressed reflector with recessed seams. Vertex colours alternate slightly
// across the foil petals. The collector looks back up the approach.
function reflector() {
  const position = [],
    rgb = [],
    colour = new T.Color();
  for (let i = 0; i < 32; i++) {
    const tint = colour.set([0xe5ad6b, 0xf6d397, 0xefbd7e, 0xe1a05f][i % 4]);
    function vertex(r, a) {
      position.push(r * Math.sin(a), r * Math.cos(a), -0.33 * r * r);
      const gain = 0.57 + 0.49 * r;
      rgb.push(tint.r * gain, tint.g * gain, tint.b * gain);
    }
    const a = (i * turn) / 32,
      b = ((i + 1) * turn) / 32;
    for (let j = 1; j < 7; j++) {
      const inner = j / 7,
        outer = (j + 1) / 7;
      vertex(inner, a);
      vertex(outer, a);
      vertex(outer, b);
      vertex(inner, a);
      vertex(outer, b);
      vertex(inner, b);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// Edge returns and fasteners in the existing material passes. The bowl
// coordinates are local to its paraboloid, so the foil follows the gimbal.
function detailing(material, dish) {
  const coat = dish
    ? /* glsl */ `
    float radius = length(surveyPanel);
    float ring = abs(fract(radius * 7. + .5) - .5);
    float edge = max(.001, fwidth(radius) * 7.);
    float joint = (1. - smoothstep(.018, .028 + edge, ring)) * min(1., .13 / edge);
    float band = smoothstep(.90, .92, radius);
    vec3 foilView = normalize(vViewPosition);
    float foilSheen = pow(max(0., dot(normal, foilView)), 6.);
    diffuseColor.rgb *= (1. - .62 * joint) * (1. - .46 * band);
    totalEmissiveRadiance += diffuseColor.rgb * (.10 + .36 * foilSheen);
    roughnessFactor = .23 + .15 * joint;
  `
    : /* glsl */ `
    vec2 fold = .5 - abs(surveyPanel - .5);
    float border = min(fold.x,fold.y);
    float pixelSize = max(fwidth(surveyPanel.x),fwidth(surveyPanel.y));
    float clarity = 1. - smoothstep(.03,.16,pixelSize);
    float trim = (1. - smoothstep(.008,.037,border)) * clarity;
    float gasket = (1. - smoothstep(.003,.018,abs(border-.054))) * clarity;
    float rivet = (1. - smoothstep(.016,.037,length(fold - .113))) * clarity;
    diffuseColor.rgb *= 1. - .59 * gasket;
    diffuseColor.rgb += vec3(.26,.31,.36) * (trim + rivet);
    roughnessFactor = .39 - .16 * (trim + rivet);
  `;
  appendShaderPatch(
    material,
    dish ? '/survey-gold' : '/survey-frame',
    (shader) => {
      const prefix = 'varying vec2 surveyPanel;\n';
      shader.vertexShader =
        prefix +
        replaceShader(
          shader.vertexShader,
          '#include <uv_vertex>',
          '#include <uv_vertex>\n surveyPanel = ' +
            (dish ? 'position.xy;' : 'uv;'),
        );
      shader.fragmentShader =
        prefix +
        replaceShader(
          shader.fragmentShader,
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\n' + coat,
        );
    },
  );
}

// Low outposts on the two diving stretches keep the skyline open.
const cometStations = [
  [93, -1, 11],
  [573, 1, 0],
  [1220, -1, 9],
  [3200, 1, 0],
  [3770, -1, 11],
  [4250, 1, 0],
  [5460, 1, 8],
  [7580, -1, 0],
  [8260, 1, 11],
];

// Everything is cantilevered off the outer steel chord. Leave the entire
// flight and recovery corridors to the launch and landing signal towers.
export function buildSurveyStations(track, life, stations = cometStations) {
  const group = new T.Group();
  group.name = 'Glasswake / nucleus observatories';
  const metal = life.own(
    new T.MeshStandardMaterial({
      metalness: 0.34,
      roughness: 0.37,
      emissive: 0x06101e,
    }),
  );
  const light = life.own(new T.MeshBasicMaterial());
  const shell = life.own(
    new T.MeshStandardMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      metalness: 0.52,
      roughness: 0.28,
      emissive: 0x35200e,
    }),
  );
  detailing(metal, false);
  detailing(shell, true);
  const batches = [];
  function batch(name, geometry, material) {
    life.own(geometry);
    const parts = [];
    batches.push({ name, geometry, material, parts });
    return (centre, rotation, scale, tint) =>
      parts.push({
        matrix: new T.Matrix4().compose(centre, rotation, scale),
        tint,
      });
  }
  const block = batch('instrument housings', new T.BoxGeometry(), metal);
  const glow = batch('status lights', new T.BoxGeometry(), light);
  const bowl = batch('segmented gold receivers', reflector(), shell);
  const hub = batch('gimbals', new T.CylinderGeometry(0.5, 0.5, 1, 12), metal);
  function bar(a, b, d, tint) {
    const { position, quaternion, scale } = beamTransform(a, b, d);
    (tint.isColor ? glow : block)(position, quaternion, scale, tint);
  }
  function station(s, side, dish, number) {
    const f = track.sample(s),
      q = f.quaternion;
    const p = (x, y, z = 0) =>
      f.position
        .clone()
        .addScaledVector(f.right, side * (x + track.width / 2 - 26))
        .addScaledVector(f.up, y)
        .addScaledVector(f.tangent, z);
    const box = (x, y, z, w, h, d, c) =>
      (c.isColor ? glow : block)(p(x, y, z), q, new T.Vector3(w, h, d), c);
    const truss = (a, b, d, c) => bar(p(...a), p(...b), d, c);
    const accent = [vermilion, 0xdb8a24, 0x268795][(number - 1) % 3];
    const drum = (x, y, z, w, h, colour) =>
      hub(p(x, y, z), q, new T.Vector3(w, h, w), colour);
    // Outriggers and the shock-isolated pressure cabin.
    for (const z of [-6, 6]) {
      box(34, -2.35, z, 18, 2.3, 2.1, blue);
      box(27, -1.64, z, 3, 3.6, 3.7, enamel);
      truss([28, -2, z], [39, -10.5, z], 1.1, blue);
      truss([42, -2, z], [39, -10.5, z], 1.3, carbon);
      box(39, -9.4, z, 3, 2.1, 3, accent);
      // Transfer the load through a trapped saddle on the girder. Both
      // ends of the strut seat in the outboard face of the collar.
      box(28.3, -2.25, z, 2.37, 4.85, 4.54, carbon);
      box(28.5, -0.15, z, 2.91, 0.59, 4.81, accent);
      box(27.24, -3.78, z, 4.4, 0.76, 4.06, enamel);
      truss([28.5, -0.53, z], [32.75, 1.75, z], 0.79, blue);
      truss([28.42, -1.43, z], [32.68, 1.01, z], 0.32, foil);
      box(32.78, 0.79, z, 1.12, 2.79, 1.75, carbon);
      box(32.6, 1.54, z, 1.17, 0.38, 1.92, accent);
    }
    box(39, -0.6, 0, 14, 1.7, 18, enamel);
    box(39, 3.4, 0, 11, 7, 15, carbon);
    box(39, 1.6, 0, 11.7, 2.6, 15.4, blue);
    box(39, 6.1, 0, 12.7, 1.7, 16.1, enamel);
    box(39, 7.25, 0, 11.4, 0.6, 15.3, accent);
    // Raised work deck, frost skirt and inset observation windows.
    box(39, -0.76, 0, 14.16, 0.57, 18.14, blue);
    box(39, 5.33, 0, 12.92, 0.39, 16.36, carbon);
    box(33.02, 6.23, 0, 0.91, 0.46, 16.31, accent);
    box(32.76, 2.91, 0, 1.13, 0.26, 14.46, carbon);
    box(32.78, 3.06, 0, 1.28, 0.11, 14.3, foil);
    for (const z of [-7.14, 7.14]) {
      box(33.13, 3.53, z, 1.11, 6.64, 0.92, blue);
      box(33.04, 4.86, z, 1.32, 1.23, 1.01, accent);
    }
    for (let i = -3; i <= 3; i++) {
      box(
        33.45,
        4.12,
        i * 2,
        0.2,
        0.93,
        1.62,
        i === 1 ? amber : (i + number) % 4 ? cold : 0x396787,
      );
      box(33.15, 4.15, i * 2 - 0.86, 0.52, 2.31, 0.21, enamel);
      box(33.08, 1.74, i * 2, 0.34, 1.78, 1.74, i === -3 ? accent : enamel);
      if (i % 2 === 0) {
        box(32.93, 1.65, i * 2, 0.09, 0.85, 1.19, carbon);
        for (const y of [1.46, 1.81])
          box(32.84, y, i * 2, 0.17, 0.12, 1.21, blue);
      }
    }
    // Service hatch, front visor and station number in inset strip lights.
    box(36, 3.77, -7.65, 4.46, 2.25, 0.41, blue);
    for (let i = 0; i < 3; i++)
      box(34.66 + i * 1.33, 4, -7.9, 1.13, 0.92, 0.21, cold);
    box(41.08, 3.64, -7.95, 4.9, 6.06, 0.77, carbon);
    box(44, 3.64, -7.96, 0.64, 6.09, 0.79, vermilion);
    box(36, 4.95, -7.88, 4.89, 0.36, 1.25, accent);
    box(36, 2.3, -7.8, 4.58, 0.33, 0.87, enamel);
    for (let i = 0; i < 4; i++)
      box(36, 0.77 + i * 0.34, -7.74, 3.96, 0.18, 0.67, blue);
    for (const y of [0.64, 6.55])
      box(41.08, y, -8.34, 5.29, 0.36, 0.47, enamel);
    for (const x of [38.76, 43.36]) box(x, 3.62, -8.3, 0.28, 5.71, 0.41, blue);
    const segments = [
      'abcdef',
      'bc',
      'abdeg',
      'abcdg',
      'bcfg',
      'acdfg',
      'acdefg',
      'abc',
      'abcdefg',
      'abcdfg',
    ];
    for (const [i, [x, y]] of [
      [0, 2],
      [1, 1],
      [1, -1],
      [0, -2],
      [-1, -1],
      [-1, 1],
      [0, 0],
    ].entries()) {
      if (segments[number].includes('abcdefg'[i]))
        box(
          41.08 - side * x,
          3.64 + y,
          -8.38,
          x ? 0.31 : 1.84,
          x ? 1.78 : 0.31,
          0.18,
          amber,
        );
    }
    for (const z of [-6.7, 6.7]) {
      const h = z < 0 ? 19 : 25;
      box(45.1, h / 2, z, 1, h, 1, carbon);
      box(45.1, h - 1, z, 1.1, 1.7, 1.1, enamel);
      box(45.1, h + 0.43, z, 0.89, 0.98, 0.89, amber);
      truss([39, 7, z], [45, 14, z], 0.54, foil);
      for (let i = 0; i < 4; i++)
        box(45, 9 + i * 1.1, z, 2.6, 0.32, 0.72, enamel);
    }
    if (!dish) {
      // Shorter telemetry sites have a folded heat exchanger or a pair
      // of shielded drums. Keep the approach open above the dive.
      if (number % 4 === 0) {
        for (const z of [-3, 3]) {
          drum(38.75, 8.5, z, 5.25, 2.28, carbon);
          drum(38.75, 9.63, z, 5.39, 0.52, accent);
          drum(38.75, 10.26, z, 4.22, 0.81, enamel);
        }
      } else {
        box(38.4, 8, 0, 7.21, 1.17, 11.94, blue);
        for (let i = -4; i <= 4; i++) {
          box(38.4, 9, i * 1.23, 6.81, 1.76, 0.53, carbon);
          box(38.4, 9.91, i * 1.23, 6.92, 0.24, 0.59, enamel);
        }
      }
      return;
    }
    const radius = dish;
    const stem = 9.75 + radius;
    // Bearing bed, trunnions and a hydraulic ram on each side of the yoke.
    box(39.34, 7.62, 2, 10.91, 0.72, 7.44, carbon);
    drum(39.34, 8.16, 2, 8.12, 0.78, blue);
    drum(39.34, 8.62, 2, 7.39, 0.48, foil);
    for (const x of [35.91, 42.99]) {
      box(x, 8.37, 2.38, 2.68, 1.51, 5.79, blue);
      box(x, 9.05, 2.38, 2.87, 0.41, 5.9, enamel);
    }
    for (const z of [1, 4]) {
      truss([35, 7, z], [40, stem, z], 1.31, enamel);
      truss([44, 7, z], [40, stem, z], 1.62, blue);
      truss([36, 8, z - 0.8], [39.3, stem - 2, z - 0.8], 0.41, foil);
      truss([36, 8, z - 0.8], [37.5, 12.5, z - 0.8], 0.93, carbon);
    }
    hub(p(40, stem, 2), q, new T.Vector3(5, 4, 5), carbon);
    box(40, stem - 2.1, 2, 4.9, 1, 4.8, vermilion);
    box(39.4, 11.3, 2.52, 8.06, 0.61, 5.23, accent);
    const axis = q
      .clone()
      .multiply(
        new T.Quaternion().setFromEuler(
          new T.Euler(number === 9 ? 0.38 : 0.51, 0.48 * side, 0, 'YXZ'),
        ),
      );
    const at = (x, y, z) =>
      new T.Vector3(x, y, z)
        .multiplyScalar(radius)
        .applyQuaternion(axis)
        .add(p(40, stem));
    bowl(at(0, 0, 0), axis, new T.Vector3(radius, radius, radius), 0xffffff);
    const bearing = axis
      .clone()
      .multiply(
        new T.Quaternion().setFromAxisAngle(
          new T.Vector3(1, 0, 0),
          Math.PI / 2,
        ),
      );
    const spindle = (z, w, h, tint) =>
      hub(at(0, 0, z), bearing, new T.Vector3(w, h, w), tint);
    spindle(0.135, 4.36, 3.47, blue);
    spindle(-0.025, 4.15, 0.81, carbon);
    spindle(-0.072, 3.54, 0.48, foil);
    spindle(-0.123, 2.61, 0.86, blue);
    spindle(-0.84, 2.19, 1.92, carbon);
    spindle(-0.92, 2.24, 0.36, enamel);
    const rim = (a) => at(Math.sin(a), Math.cos(a), -0.33);
    for (let i = 0; i < 32; i++) {
      const a = (i * turn) / 32,
        edge = rim(a);
      const lug = i % 4 === 0;
      bar(
        edge,
        rim(((i + 1) * turn) / 32),
        lug ? 0.61 : 0.43,
        lug ? accent : enamel,
      );
      if (lug) bar(edge, at(0, 0, 0.23), 0.27, blue);
      if (i % 8 === 0) bar(edge, at(0, 0, -0.85), 0.19, carbon);
      const inner = at(0.48 * Math.sin(a), 0.48 * Math.cos(a), -0.078);
      bar(inner, edge, 0.08, foil);
      bar(inner, at(0, 0, 0), 0.08, foil);
    }

    block(at(0, 0, -0.86), axis, new T.Vector3(1.45, 1.45, 2.3), blue);
    glow(at(0, 0, -0.97), axis, new T.Vector3(1.28, 1.28, 0.48), cold);
  }
  for (const [i, [distance, sign, radius]] of stations.entries())
    station(distance, sign, radius, i + 1);
  const colour = new T.Color();
  for (const { name, geometry, material, parts } of batches) {
    const mesh = life.own(
      new T.InstancedMesh(geometry, material, parts.length),
    );
    mesh.name = 'Glasswake / ' + name;
    parts.forEach(({ matrix, tint }, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, colour.set(tint));
    });
    mesh.receiveShadow = mesh.castShadow = material !== light;
    group.add(mesh);
  }
  return group;
}
