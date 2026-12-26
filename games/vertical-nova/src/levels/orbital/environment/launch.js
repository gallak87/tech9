import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { departureTime } from '../track/model.js';
import { compileSite, createParts, hullSection } from './geometry.js';

const axis = -132;
const waterline = 60;
const rake = Math.atan(0.5);
const axial = [Math.PI / 2, 0, 0];
const pins = [-96, 48, 192];
const liftBays = [-312, -168, -24, 120, 264];

// Each bank fires through the spaces between the three clamp stations.
function liftEngines({ add }, side) {
  for (const z of liftBays) {
    const at = (y) => [side * 70, y, z];
    add('panel', 'ivory', at(-31), [30, 17, 34], [0, 0, side * rake]);
    add('tube', 'dark', at(-39), [24, 10, 24]);
    add('taper', 'ivory', at(-45), [21, 9, 21]);
    add('tube', 'dark', at(-49), [20, 3, 20]);
    add('tube', 'induction', at(-50.5), [15.5, 1.3, 15.5]);
    for (let i = 0; i < 16; i++) {
      const a = (Math.PI * i) / 8;
      add(
        'box',
        i % 4 ? 'ceramic' : 'vermilion',
        [side * 70 + 10 * Math.cos(a), -47, z + 10 * Math.sin(a)],
        [1.8, 7, 3],
        [0, -a, 0],
      );
    }
  }
}

// One additive draw for the receding lift columns. Optical thickness
// falls to zero at the silhouette and along the length of each plume.
function exhaust(materials) {
  const bells = [];
  for (const side of [-1, 1]) {
    for (const z of liftBays) {
      bells.push(
        new T.CylinderGeometry(7.6, 18, 60, 24, 4, true).translate(
          side * 70,
          -81,
          z,
        ),
      );
    }
  }
  const geometry = mergeGeometries(bells);
  for (const bell of bells) bell.dispose();
  materials.launchJets = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { thrust: { value: 0 } },
    vertexShader: `
      varying vec3 vEye;
      varying vec3 vNormal;
      varying float vPower;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        vEye = -mv.xyz;
        vNormal = normalMatrix * normal;
        vPower = uv.y;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float thrust;
      varying vec3 vEye;
      varying vec3 vNormal;
      varying float vPower;
      void main(){
        float depth = max(0.,dot(normalize(vEye),normalize(vNormal)));
        float core = pow(depth,6.);
        vec3 ion = mix(vec3(.014,.25,1.), vec3(1.15,2.2,2.7), core*pow(vPower,3.));
        gl_FragColor = vec4(ion, thrust*depth*depth*vPower*vPower);
      }`,
  });
  const jets = new T.Mesh(geometry, materials.launchJets);
  jets.name = 'Asterion / launch exhaust';
  jets.userData.aoExclude = true;
  return jets;
}

// Four clustered engines. The bell is open at the lip, with each successive
// ceramic ring set deeper into the throat. The stern is the return landmark.
function drive({ add }, x, y, z, radius) {
  const barrel = (shape, finish, offset, diameter, depth) =>
    add(shape, finish, [x, y, z + offset], [diameter, depth, diameter], axial);
  barrel('taper', 'dark', 48, radius * 2.18, 85);
  barrel('tube', 'black', 8, radius * 1.94, 7);
  barrel('tube', 'induction', 4, radius * 1.42, 2);
  barrel('taper', 'dark', 0, radius * 0.86, 10);
  barrel('tube', 'induction', -5, radius * 0.56, 1);
  for (const offset of [18, 31, 44]) {
    barrel('tube', 'ceramic', offset, radius * (2.35 - offset / 110), 5);
  }
  for (let i = 0; i < 24; i++) {
    const a = (Math.PI * i) / 12;
    const petal = (finish, r, h, dz, length) =>
      add(
        'box',
        finish,
        [x + radius * r * Math.cos(a), y + radius * r * Math.sin(a), z + dz],
        [h, 0.25 * radius, length],
        [0, 0, a],
      );
    petal('dark', 1, 5, 1, 26);
    petal('ivory', 1.04, 4, 1, 24);
    petal('induction', 0.92, 1.7, -9, 3);
    if (i % 3 === 0) petal('ceramic', 1.13, 3, 13, 42);
  }
}

// Side galleries sit on a deep haunch. A single 1:2 slope runs from the
// belly to the outer edge, so every removable fairing seats on that face.
function hangar(parts, side) {
  const { add } = parts;
  const contour = [
    [31, 34],
    [106, 34],
    [132, 14],
    [132, -7],
    [64, -41],
    [31, -41],
  ].map(([x, y]) => new T.Vector2(side * x, y));
  add(
    new T.ExtrudeGeometry(new T.Shape(contour), {
      depth: 596,
      bevelThickness: 1.5,
      bevelSize: 1,
      bevelSegments: 1,
    }),
    'dark',
    [0, 0, -362],
  );
  for (const [a, b, w1, w2] of [
    [-507, -360, 36, 61],
    [230, 364, 60, 9],
  ]) {
    add(hullSection(a, b, w1, w2, w1 * 0.62, w2 * 0.62), 'ivory', [
      side * 72,
      1,
      0,
    ]);
  }
  for (let bay = 0; bay < 8; bay++) {
    const z = -312 + bay * 72;
    const armour = (shape, finish, u, v, w, size) =>
      add(
        shape,
        finish,
        [
          side * (98 + u * Math.cos(rake) - v * Math.sin(rake)),
          -26 + u * Math.sin(rake) + v * Math.cos(rake),
          z + w,
        ],
        size,
        [0, 0, side * rake],
      );
    const stripe = bay === 1 || bay === 6;
    const finish = stripe ? 'vermilion' : 'ceramic';
    armour('panel', finish, 8, 0, 0, [59, 4.5, 69]);
    armour('panel', 'ivory', -28, -0.2, 0, [14, 5, 68]);
    armour('box', 'black', 6, -2.12, -18, [43, 0.55, 5.5]);
    for (let i = 0; i < 12; i++) {
      armour('box', 'ivory', -13 + 3.4 * i, -2.53, -18, [1.65, 0.55, 4.8]);
    }
    armour('box', 'dark', 28, -2.2, 3, [2.8, 1, 49]);
    armour('box', 'amber', 28, -2.81, 4, [0.7, 0.26, 41]);
    if (stripe) {
      // Hull number 07, read from below on the launch approach.
      for (const [u, w, width, depth] of [
        [13, -7, 11, 3],
        [13, 17, 11, 3],
        [19, 5, 3, 23],
        [7, 5, 3, 23],
        [-6, -7, 14, 3],
        [-11, 5, 4, 24],
      ])
        armour('box', 'ceramic', u, -2.37, w, [width, 0.32, depth]);
    } else {
      armour('box', 'vermilion', 6, -2.36, 19, [38, 0.3, 3.2]);
      armour('box', 'dark', -10, -2.35, 8, [6, 0.6, 11]);
      armour('box', 'ivory', -10, -2.8, 8, [4.6, 0.72, 9.6]);
    }
    for (const u of [-16, 23]) {
      armour('box', 'dark', u, -2.43, 0, [1.25, 0.78, 53]);
      armour('box', 'ivory', u, -2.91, 0, [0.54, 0.6, 47]);
      for (const w of [-18, 0, 18])
        armour('box', 'ivory', u, -2.98, w, [2.3, 0.8, 1.4]);
    }
    armour('box', 'dark', -30, -3, 0, [5.5, 1.1, 56]);
    for (let i = -4; i <= 4; i++)
      armour('box', 'interior', -30, -3.65, 5.7 * i, [1.3, 0.4, 4.1]);
    // Two illuminated gallery decks recessed under a continuous eyebrow.
    add('panel', finish, [side * 126, 17, z], [30, 14, 71]);
    add('panel', 'dark', [side * 132, 5, z], [10, 13, 69]);
    add('box', 'black', [side * 137, 5, z], [1, 8, 60]);
    add('panel', 'ivory', [side * 134, -3, z], [11, 5, 70]);
    for (let i = 0; i < 14; i++) {
      for (const y of [3, 7]) {
        if ((bay + i + y) % 7 === 0) continue;
        add(
          'box',
          y === 3 ? 'interior' : 'amber',
          [side * 137.7, y, z + (i - 6.5) * 4.12],
          [0.6, 1.6, 3.1],
        );
      }
    }
    // Coolant intakes in the raised shoulders break up the skyline.
    add('panel', finish, [side * 91, 33, z], [49, 14, 70]);
    add('panel', 'black', [side * 91, 40, z], [26, 2, 51]);
    for (let i = -3; i <= 3; i++)
      add('box', 'ivory', [side * 91, 41, z + i * 6], [24, 3, 3], [-0.3, 0, 0]);
  }
}

// One outboard stabilizer lifts directly above the launch strip.
function stabilizer({ add }) {
  const x = 161;
  const pad = (finish, y, z, w, h, d) =>
    add('panel', finish, [x, y, z], [w, h, d]);
  add('panel', 'ivory', [104, 13, 255], [123, 25, 80], [0, -0.26, 0]);
  add('panel', 'dark', [110, 9, 249], [109, 24, 70], [0, -0.26, 0]);
  pad('dark', 7, 265, 81, 48, 106);
  pad('ceramic', 32, 270, 89, 18, 111);
  pad('ivory', -13, 267, 78, 13, 109);
  pad('vermilion', -10, 245, 82, 21, 16);
  for (const o of [-1, 1]) {
    add('panel', 'ceramic', [x + o * 34, 4, 266], [16, 44, 114]);
    add('panel', 'dark', [x + o * 35, 4, 209], [11, 36, 3]);
    for (let i = 0; i < 6; i++)
      add(
        'box',
        i === 4 ? 'amber' : 'ivory',
        [x + o * 35, -8 + i * 5, 207],
        [8, 2, 2],
      );
  }
  add(hullSection(316, 344, 38, 12, 26, 11), 'ceramic', [x, 7, 0]);
  // Expose the turbine blades around a recessed, blue-lit hub.
  const nozzle = (finish, radius, z, length) =>
    add('tube', finish, [x, 6, z], [2 * radius, length, 2 * radius], axial);
  nozzle('ivory', 26, 205, 14);
  nozzle('black', 24, 200, 9);
  nozzle('receiver', 19, 196, 1.5);
  nozzle('dark', 10, 192, 10);
  nozzle('titanium', 7, 188, 5);
  nozzle('black', 5, 186, 3);
  for (let i = 0; i < 24; i++) {
    const a = (Math.PI * i) / 12;
    const vane = (finish, r, z, size, angle = 0) =>
      add('box', finish, [x + r * Math.cos(a), 6 + r * Math.sin(a), z], size, [
        0,
        0,
        a + angle,
      ]);
    vane(i % 3 ? 'dark' : 'ivory', 22, 194, [7, 4, 11]);
    vane('structure', 14, 193, [12, 2, 4], 0.48);
    if (i % 3 === 0) vane('amber', 23, 188, [2, 3, 1.5]);
  }
  for (let i = -4; i <= 4; i++) {
    add('box', 'dark', [x + 6 * i, -20, 288], [4, 2, 48]);
    add('box', 'amber', [x + 6 * i, -21.2, 274], [2, 1, 15]);
  }
}

// Large-scale masses are visible across the circuit. The raked hangar deck,
// thermal shutters and umbilical hardpoints establish scale from the grid.
function carrier() {
  const parts = createParts();
  const { add, beam } = parts;
  const stations = [
    [-507, 65, 56],
    [-413, 82, 70],
    [-188, 83, 68],
    [104, 76, 66],
    [256, 65, 57],
    [374, 41, 31],
    [415, 12, 14],
  ];
  for (let i = 1; i < stations.length; i++) {
    const [a, wa, ha] = stations[i - 1];
    const [b, wb, hb] = stations[i];
    add(hullSection(a, b, wa, wb, ha, hb), i % 2 ? 'ivory' : 'dark', [0, 0, 0]);
  }
  // The second transfer looks down on the recessed bow radar and
  // parallel catwalks, with the portside floodlights facing the receiver.
  add('tube', 'ivory', [0, 0, 413], [26, 7, 26], axial);
  add('tube', 'black', [0, 0, 417], [22, 3, 22], axial);
  add('tube', 'structure', [0, 0, 420], [16, 5, 16], axial);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    add(
      'box',
      i % 3 ? 'titanium' : 'amber',
      [11 * Math.cos(a), 11 * Math.sin(a), 417],
      [2.5, 4, 6],
      [0, 0, a],
    );
  }
  for (const side of [-1, 1]) {
    add(
      'panel',
      'ivory',
      [side * 27, 4, 395],
      [14, 8, 48],
      [0, -side * 0.54, 0],
    );
    for (let i = 0; i < 5; i++) {
      const x = side * (16 + 5.7 * i),
        z = 413 - 9 * i;
      add('box', 'dark', [x, 4, z], [6, 5.8, 8.5], [0, -side * 0.54, 0]);
      add(
        'box',
        'amber',
        [x + side * 2.7, 4, z + 1.8],
        [1, 1.4, 7.1],
        [0, -side * 0.54, 0],
      );
    }
    add('tube', 'structure', [side * 6, 0, 422], [4, 14, 4], axial);
    add('tube', 'receiver', [side * 6, 0, 429], [4, 1, 4], axial);
    add(
      'panel',
      'ceramic',
      [side * 13, 16, 389],
      [9, 12, 35],
      [0, -side * 0.4, 0],
    );
  }
  stabilizer(parts);
  for (const side of [-1, 1]) {
    hangar(parts, side);
    liftEngines(parts, side);
    drive(parts, side * 36, -8, -555, 29);
    drive(parts, side * 89, 4, -535, 21);
    add('panel', 'ceramic', [side * 47, 38, -160], [42, 40, 493]);
    add('panel', 'vermilion', [side * 55, 53, -224], [22, 18, 52]);
    add('tube', 'dark', [side * 38, -48, -38], [29, 722, 29], axial);
    for (let i = 0; i < 10; i++) {
      const z = -362 + i * 69;
      add('tube', 'ivory', [side * 38, -48, z], [32, 12, 32], axial);
      add('panel', 'ceramic', [side * 15, -63, z], [27, 19, 64]);
      add('box', 'dark', [side * 20, -72, z], [8, 3, 48]);
      add('box', 'induction', [side * 20, -73.7, z], [2.3, 1, 32]);
    }
    for (const z of pins) {
      add(
        'panel',
        'black',
        [side * 78, -39, z],
        [31, 7, 27],
        [0, 0, side * rake],
      );
      add(
        'panel',
        'vermilion',
        [side * 78, -42, z],
        [27, 4, 24],
        [0, 0, side * rake],
      );
      add('tube', 'dark', [side * 78, -45, z], [19, 8, 19]);
      add('tube', 'amber', [side * 78, -48, z], [20, 1.5, 20]);
    }
    // Slender outriggers and the exposed bow exciter run ahead of the keel.
    add(hullSection(218, 391, 24, 9, 25, 11), 'ceramic', [side * 56, 14, 0]);
    add('tube', 'dark', [side * 56, 11, 380], [9, 90, 9], axial);
    add('tube', 'amber', [side * 56, 11, 424], [10, 7, 10], axial);
  }
  // Offset conning tower, terraced flight decks and a pair of swept fins.
  add('panel', 'ivory', [7, 70, -244], [90, 34, 184]);
  add('panel', 'dark', [14, 99, -262], [60, 38, 98]);
  add('panel', 'ceramic', [14, 119, -248], [82, 12, 112]);
  add('panel', 'black', [14, 126, -260], [66, 8, 82]);
  add('panel', 'ivory', [14, 131, -260], [74, 6, 90]);
  for (const x of [-17, 45]) {
    for (let i = 0; i < 12; i++)
      add(
        'box',
        'interior',
        [x + (x < 0 ? -2 : 2), 127, -293 + 6 * i],
        [1.1, 2.3, 4.6],
      );
    beam('dark', [x, 126, -294], [x, 171, -310], 3.1);
    add('tube', 'amber', [x, 172, -310], [3.4, 3, 3.4]);
  }
  return parts;
}

// Sliding shoes mate with the six sockets under the sloping hangar deck.
// The outer ram stays fixed. Only the piston, head and locks drop away.
function cradle(dock, pistons, side, z) {
  const { add, beam } = dock;
  const x = axis + side * 78;
  const at = (u, y, w = 0) => [x + side * u, y, z + w];
  add('panel', 'dark', at(0, -44), [35, 27, 43]);
  add('panel', 'ceramic', at(0, -34), [34, 7, 47]);
  add('tube', 'dark', at(0, -25), [24, 18, 24]);
  add('tube', 'ivory', at(0, -17), [26, 3, 26]);
  add('tube', 'amber', at(0, -15.6), [24, 1, 24]);
  for (const w of [-14, 14]) {
    beam('ivory', at(0, -29, w), at(-42, -58, w), 8);
    beam('dark', at(-40, -58, w), at(0, -58, w), 6);
  }
  pistons.add('tube', 'ivory', at(0, -16), [15, 39, 15]);
  pistons.add('tube', 'dark', at(0, -3), [20, 9, 20]);
  pistons.add('tube', 'amber', at(0, -1), [21, 1.6, 21]);
  pistons.add('panel', 'vermilion', at(0, 4), [24, 10, 33]);
  pistons.add('tube', 'dark', at(0, 9), [17, 4, 17]);
  pistons.add('panel', 'dark', at(12, 4), [1.5, 7.5, 17]);
  for (let w = -6; w <= 6; w += 2) {
    pistons.add(
      'box',
      'ivory',
      at(12.83, 4, w),
      [0.55, 5.4, 1.1],
      [0.39, 0, 0],
    );
  }
  for (const w of [-13, 13]) {
    pistons.add('panel', 'dark', at(0, 6, w), [24, 14, 7]);
    pistons.add('tube', 'ivory', at(1, 6, w), [11, 9, 11], axial);
    pistons.add('tube', 'amber', at(1, 6, w), [8, 9.8, 8], axial);
    pistons.add('tube', 'dark', at(1, 6, w), [6, 10, 6], axial);
    pistons.add('tube', 'ivory', at(1, 6, w), [3, 11, 3], axial);
    pistons.add('panel', 'ivory', at(10, 10, w), [6, 16, 8]);
    pistons.add('panel', 'dark', at(13, 11, w), [1.3, 11, 6.6]);
    for (const y of [8, 10, 12, 14]) {
      pistons.add(
        'box',
        y > 8 ? 'amber' : 'ivory',
        at(13.7, y, w),
        [0.25, 1, 5],
      );
      pistons.add(
        'box',
        'dark',
        at(10, y, w + Math.sign(w) * 4),
        [3.5, 1, 0.4],
      );
    }
  }
}

// The occupied control booth faces the grid from above the opposite quay.
// Thick mullions shield the warm windows. Its cantilever leaves the bank open.
function controlTower({ add, beam }) {
  for (const z of [-24, 72]) {
    for (const w of [-5, 5]) {
      beam('dark', [90, -52, z + w], [65, 35, z + w], 8);
      beam('ivory', [44, -44, z + w], [71, 16, z + w], 6);
      beam('ivory', [85, -32, z + w], [45, 20, z + w], 3);
    }
    add('panel', 'ceramic', [74, -10, z], [18, 28, 23], [0, 0, 0.25]);
    add('tube', 'dark', [70, 13, z], [17, 22, 17], axial);
    add('tube', 'ivory', [70, 13, z], [13, 23, 13], axial);
    add('tube', 'amber', [70, 13, z], [10, 24, 10], axial);
    add('tube', 'dark', [70, 13, z], [8, 25, 8], axial);
    add('tube', 'ivory', [70, 13, z], [5, 26, 5], axial);
    for (const x of [44, 80]) {
      add('panel', 'ivory', [x, 29, z], [8, 22, 15]);
      add('box', 'amber', [x, 29, z - 7.7], [2, 12, 1]);
    }
  }
  add('panel', 'dark', [64, 20, 24], [50, 9, 130]);
  add('panel', 'ceramic', [63, 24, 24], [51, 5, 133]);
  add('panel', 'dark', [64, 30, 24], [38, 12, 121]);
  add('panel', 'ceramic', [62, 37, 24], [51, 6, 137]);
  add('panel', 'vermilion', [65, 42, 31], [33, 7, 91]);
  add('box', 'amber', [39, 37, 24], [2, 1, 123]);
  for (const x of [46, 84]) {
    add('box', 'dark', [x, 15, 24], [5, 4, 114]);
    add('tube', 'ivory', [x, 13, 24], [2.2, 115, 2.2], axial);
    add('box', 'amber', [x, 12, 24], [0.7, 0.4, 113]);
    for (let z = -30; z <= 78; z += 12) {
      add('panel', 'ivory', [x, 15, z], [5.4, 7, 2.1]);
      add('box', 'dark', [x, 11, z], [5.1, 1.6, 2.2]);
    }
  }
  for (let z = -29; z <= 78; z += 12) {
    add('panel', 'dark', [39.5, 24, z], [1.6, 2.8, 10.9]);
    for (const w of [-3, 0, 3])
      add('box', 'interior', [38.7, 24, z + w], [0.3, 1.2, 2.4]);
  }
  for (let i = 0; i < 21; i++) {
    const z = -30 + i * 5.4;
    add('box', 'interior', [45, 30, z], [1, 4, 4.8]);
    add('box', 'dark', [44.3, 29, z], [0.55, 0.6, 4.8]);
    if (i % 3 === 1) add('box', 'dark', [44.5, 30, z + 1], [1.3, 4, 1.4]);
    add('box', 'ivory', [43.8, 31, z + 2.7], [3.2, 9, 0.6], [0, 0, 0.32]);
  }
  for (const x of [54, 79]) {
    for (const [z, h] of [
      [12, 28],
      [24, 16],
    ]) {
      add('tube', 'dark', [x, 44 + h / 2, z], [1.5, h, 1.5]);
      add('tube', 'amber', [x, 44 + h, z], [1.8, 2, 1.8]);
    }
  }
  add('panel', 'dark', [65, -46, 24], [58, 22, 169]);
  add('panel', 'ceramic', [65, -39, 24], [62, 9, 165]);
  for (const z of [-24, 72]) {
    beam('dark', [68, -50, z], [-51, -50, z], 12);
    beam('ivory', [68, -43, z], [-51, -43, z], 4);
  }
}

function dockyard() {
  const dock = createParts(),
    pistons = createParts();
  const { add, beam } = dock;
  for (const z of pins) {
    for (const side of [-1, 1]) cradle(dock, pistons, side, z);
    add('panel', 'dark', [axis, -56, z], [194, 16, 26]);
    for (const w of [-11, 11]) {
      beam('ivory', [axis - 86, -51, z + w], [axis + 86, -51, z + w], 4);
      beam('ivory', [axis - 86, -62, z + w], [axis + 86, -62, z + w], 4);
    }
    // Raked service masts on the far side of the vacated berth.
    beam('dark', [-211, -53, z], [-301, 24, z], 12);
    beam('ivory', [-279, 8, z], [-290, 93, z], 8);
    add('panel', 'ceramic', [-286, 46, z], [24, 52, 28], [0, 0, 0.12]);
    add('panel', 'vermilion', [-288, 61, z], [25, 8, 29], [0, 0, 0.12]);
    add('panel', 'dark', [-291, 93, z], [23, 12, 24]);
    add('box', 'amber', [-279, 94, z], [1, 4, 16]);
  }
  for (const side of [-1, 1]) {
    const x = axis + 78 * side;
    for (const w of [-12, 12]) {
      for (const y of [-52, -36])
        beam('ivory', [x + w, y, -140], [x + w, y, 238], 4);
      for (let i = 0; i < 21; i++)
        beam(
          'dark',
          [x + w, i % 2 ? -52 : -36, -140 + i * 18],
          [x + w, i % 2 ? -36 : -52, -122 + i * 18],
          3,
        );
    }
  }
  controlTower(dock);
  return { dock, pistons };
}

export function createLaunchYard(materials) {
  const group = new T.Group();
  group.name = 'Asterion / commissioning dock';
  const { dock, pistons } = dockyard();
  const install = (parts, name) => {
    const site = compileSite(parts, materials, new T.Matrix4(), name);
    group.add(site.group);
    parts.dispose();
    return site.group;
  };
  const hull = install(carrier(), 'Asterion / capital ship');
  const jets = exhaust(materials);
  hull.add(jets);
  const shoes = install(pistons, 'Asterion / release clamps');
  install(dock, 'Asterion / assembly cradle');

  // Analytic race time also restores the correct pose on retries, practice
  // starts and replays. Rise before translating to clear the cradle sidewalls.
  const update = ({ state, settings }) => {
    const t = departureTime(state.time);
    const lift = T.MathUtils.smoothstep(t, 0.38, 5.5);
    const drift = T.MathUtils.smoothstep(t, 2.6, 16);
    const castOff = T.MathUtils.smoothstep(t, 1, 60);
    shoes.position.y = -28 * T.MathUtils.smoothstep(t, 0, 1.05);
    jets.material.uniforms.thrust.value =
      T.MathUtils.smoothstep(t, 0.21, 0.59) *
      (1 - T.MathUtils.smoothstep(t, 2.35, 3.9));
    jets.visible =
      !settings?.reducedMotion && jets.material.uniforms.thrust.value > 0;
    hull.position.set(
      axis * (1 - drift),
      waterline + 108 * lift + 58 * drift + 28 * castOff,
      261 * castOff,
    );
    hull.rotation.z = settings?.reducedMotion ? 0 : -0.095 * drift;
  };
  update({ state: { time: 0 } });
  return { group, update };
}
