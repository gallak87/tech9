import { replaceShader } from '../../../renderer/shader-patch.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  sweepGeometry,
  boxProfile,
  beamTransform,
} from '../../../track/geometry.js';
import { deckExposure } from '../environment/light-shafts.js';
import { nacreSeabedHeight } from '../environment/seabed.js';
import { firstGill, gillPitch, createRailMap } from './wet-coat.js';
import { applyNacreSurfaceFinish, applyTidalMetal } from './surface-finish.js';
import {
  createTidalPiers,
  createReceiver,
  createReceiverLenses,
  createBeacon,
} from './structure.js';
import { createCeramicMaps } from './ceramic-maps.js';

const point = (frame, x, y, z = 0) =>
  frame.position
    .clone()
    .addScaledVector(frame.right, x)
    .addScaledVector(frame.up, y)
    .addScaledVector(frame.tangent, z);
const solidRuns = (track) => {
  let start = 0;
  const runs = [];
  for (const jump of track.jumps) {
    runs.push([start, jump.takeoff]);
    start = jump.landingStart;
  }
  runs.push([start, track.length]);
  return runs;
};

// Fine source-authored relief belongs on the small sculpted gills. The running
// ceramic uses smooth Physical lobes: broad correlated normal/roughness maps
// produced a repeated angular sheen at chase scale in the actual A/B captures.
function gillNormalMap() {
  const size = 128;
  const normals = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1)
    for (let x = 0; x < size; x += 1) {
      const i = (y * size + x) * 4;
      const phase = x * 0.22 + Math.sin(y * 0.087) * 3.2;
      normals.set(
        [
          128 + Math.cos(phase) * 18,
          128 + Math.sin(phase + y * 0.087) * 12,
          252,
          255,
        ],
        i,
      );
    }
  const texture = new THREE.DataTexture(normals, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function ceramicPanels(track, runs) {
  const lightAt = deckExposure(track);
  const channels = Object.fromEntries(
    ['ceramic', 'membrane', 'glaze', 'reveal'].map((name) => [
      name,
      {
        positions: [],
        normals: [],
        colors: [],
        uv: [],
        roadCoord: [],
        panel: [],
        light: [],
      },
    ]),
  );
  const addTriangle = (channel, vertices, color) => {
    const output = channels[channel];
    for (const vertex of vertices) {
      output.positions.push(...vertex.position.toArray());
      output.normals.push(...vertex.up.toArray());
      output.colors.push(color.r, color.g, color.b);
      output.uv.push(vertex.x / 9, vertex.distance / 18);
      output.roadCoord.push(vertex.distance, vertex.x);
      output.panel.push(...vertex.panel);
      if (channel !== 'reveal') output.light.push(vertex.light);
    }
  };
  // Large dry shell plates become broad pressure membranes beneath the water.
  // Every surface patch is tessellated across its full width; the backing bed is
  // deeply recessed instead of relying on a depth offset to hide intersections.
  for (const [start, end] of runs) {
    for (let a = start; a < end - 0.01;) {
      const section = track.sections.find(
        (entry) => a >= entry.start && a < entry.end,
      );
      const submerged = track.sample(a + 8).position.y < track.waterY - 12;
      const nearJump = track.jumps.some(
        (jump) => a > jump.takeoff - 105 && a < jump.landingEnd + 18,
      );
      const membrane = submerged && !nearJump;
      const rowLength = membrane
        ? 23
        : section.id === 'breaker'
          ? 14
          : ['storm', 'abyss'].includes(section.id)
            ? 26
            : 20;
      const b = Math.min(end, section.end, a + rowLength);
      const dryGlass = !submerged && !nearJump;
      const layout = membrane
        ? [-14.5, -11, 11, 14.5]
        : dryGlass && section.id === 'grid'
          ? [-14.5, -11, -5, 5, 11, 14.5]
          : dryGlass && section.id === 'breaker'
            ? [-14.5, -8, 8, 14.5]
            : dryGlass && section.id === 'ascent'
              ? [-14.5, -9, 9, 14.5]
              : ['storm', 'abyss'].includes(section.id)
                ? [-14.5, 0, 14.5]
                : [-14.5, -4.84, 4.84, 14.5];
      const bounds = layout.map((x) => (x * (track.width / 2 - 0.5)) / 14.5);
      for (let column = 0; column < bounds.length - 1; column += 1) {
        // Internal joins stay physically flush. A 150 mm opening made hull
        // corners switch to the analytic road frame on banked panels; gasket
        // lines and fitted relief belong to the existing surface shader.
        const x0 = bounds[column] + (column === 0 ? 0.075 : 0);
        const x1 =
          bounds[column + 1] - (column === bounds.length - 2 ? 0.075 : 0);
        const glazed =
          dryGlass &&
          ((section.id === 'grid' && (column === 1 || column === 3)) ||
            (section.id === 'breaker' &&
              column === 1 &&
              Math.floor(a / 28) % 2 === 0) ||
            (section.id === 'ascent' && column === 1));
        const channel =
          membrane && column === 1 ? 'membrane' : glazed ? 'glaze' : 'ceramic';
        const color = new THREE.Color(
          channel === 'membrane'
            ? 0x9cbac9
            : channel === 'glaze'
              ? section.id === 'ascent'
                ? 0x375e73
                : 0x417476
              : submerged
                ? 0x9eb4b4
                : section.id === 'breaker' && column === 1
                  ? 0x526963
                  : section.id === 'return'
                    ? 0x8b99ad
                    : 0xc6c0ad,
        );
        color.multiplyScalar(
          0.88 + ((column * 7 + Math.floor(a / 20) * 3) % 5) * 0.035,
        );
        const across = Math.ceil((x1 - x0) / 3);
        const along = Math.ceil((b - a) / 2);
        const vertices = [];
        const scallopAt = (distance, u) =>
          Math.sin(u * Math.PI) *
          (channel === 'ceramic' ? 1.3 : 0.25) *
          Math.min(1, (distance - start) / 5, (end - distance) / 5);
        for (let v = 0; v <= along; v += 1)
          for (let u = 0; u <= across; u += 1) {
            const x = THREE.MathUtils.lerp(x0, x1, u / across);
            const distance = THREE.MathUtils.lerp(a, b, v / along);
            const clipped = THREE.MathUtils.clamp(distance, start, end);
            const frame = track.sample(clipped);
            const fv = v / along;
            const position = point(frame, x, 0);
            vertices.push({
              // Keep the real running skin flush with the route, including at
              // panel gaps. Fitted rims and seals retain their shader relief.
              position,
              light: lightAt(position),
              up: frame.up,
              x,
              distance: clipped,
              // Scalloped joins remain a fitted surface finish. Moving the
              // top rows themselves left holes when adjacent channels used
              // different scallop depths or changed their column layout.
              panel: [
                (u / across) * (x1 - x0),
                fv * (b - a) -
                  THREE.MathUtils.lerp(
                    scallopAt(a, u / across),
                    scallopAt(b, u / across),
                    fv,
                  ),
                x1 - x0,
                b - a,
              ],
            });
          }
        for (let v = 0; v < along; v += 1)
          for (let u = 0; u < across; u += 1) {
            const i = v * (across + 1) + u;
            addTriangle(
              channel,
              [vertices[i], vertices[i + across + 1], vertices[i + 1]],
              color,
            );
            addTriangle(
              channel,
              [
                vertices[i + 1],
                vertices[i + across + 1],
                vertices[i + across + 2],
              ],
              color,
            );
          }
        for (const row of [0, along])
          for (let u = 0; u < across; u += 1) {
            const first = vertices[row * (across + 1) + u];
            const second = vertices[row * (across + 1) + u + 1];
            const lowered = (vertex) => ({
              ...vertex,
              position: vertex.position
                .clone()
                .addScaledVector(vertex.up, -0.26),
            });
            const lowerFirst = lowered(first),
              lowerSecond = lowered(second);
            const normal = second.position
              .clone()
              .sub(first.position)
              .cross(lowerFirst.position.clone().sub(first.position))
              .normalize();
            const side = (vertex) => ({ ...vertex, up: normal });
            addTriangle(
              'reveal',
              [side(first), side(second), side(lowerFirst)],
              new THREE.Color(0x5c817c),
            );
            addTriangle(
              'reveal',
              [side(second), side(lowerSecond), side(lowerFirst)],
              new THREE.Color(0x5c817c),
            );
          }
      }
      a = b;
    }
  }
  return Object.fromEntries(
    Object.entries(channels).map(([name, data]) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(data.positions, 3),
      );
      geometry.setAttribute(
        'normal',
        new THREE.Float32BufferAttribute(data.normals, 3),
      );
      geometry.setAttribute(
        'color',
        new THREE.Float32BufferAttribute(data.colors, 3),
      );
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2));
      if (name !== 'reveal') {
        geometry.setAttribute(
          'nacreLight',
          new THREE.Uint8BufferAttribute(data.light, 1, true),
        );
        geometry.setAttribute(
          'nacrePanel',
          new THREE.Float32BufferAttribute(data.panel, 4),
        );
        geometry.setAttribute(
          'roadCoord',
          new THREE.Float32BufferAttribute(data.roadCoord, 2),
        );
      }
      geometry.computeBoundingSphere();
      return [name, geometry];
    }),
  );
}

// The perimeter and the lip of the open vent share stations (z, y).
// Roll the pearl skin around the opening and darken the return inside it.
// The origin is the centre of the rail shoe, not the middle of the sail.
const gillContours = [
  [-3.0, -0.09, -1.72, 0.83],
  [-1.3, -0.09, -0.9, 0.68],
  [1.27, -0.09, 0.12, 0.82],
  [1.52, 0.43, 0.86, 1.24],
  [2.31, 1.48, 1.75, 1.94],
  [3.35, 2.62, 2.61, 2.86],
  [5.18, 4.01, 3.43, 3.5],
  [7.52, 5.32, 3.96, 3.94],
  [7.73, 5.51, 3.98, 4.13],
  [6.92, 5.43, 3.46, 4.08],
  [4.77, 4.94, 2.12, 3.67],
  [2.15, 4.07, 0.66, 3.09],
  [-0.14, 3.08, -0.71, 2.41],
  [-1.93, 2.07, -1.59, 1.8],
  [-2.91, 1.31, -1.95, 1.33],
  [-3.24, 0.7, -1.98, 1.05],
];
function sculptedGill() {
  const section = [
    [0, 0, 0xa8bfd0],
    [0.14, 0.48, 0xfff7e4],
    [0.81, 0.39, 0xe2edea],
    [1, 0, 0x324a61],
    [0.81, -0.39, 0xe2edea],
    [0.14, -0.48, 0xfff7e4],
  ];
  const positions = [],
    colors = [],
    uvs = [],
    indices = [];
  const n = section.length;
  gillContours.forEach(([z, y, iz, iy], i) => {
    section.forEach(([t, x, color], j) => {
      const h = THREE.MathUtils.lerp(y, iy, t);
      const length = THREE.MathUtils.lerp(z, iz, t);
      positions.push(x * (1.2 - h * 0.18), h, length);
      colors.push(
        ...new THREE.Color(color)
          .multiplyScalar(0.5 + 0.5 * THREE.MathUtils.smoothstep(h, 0, 0.64))
          .toArray(),
      );
      uvs.push(length * 0.21, h * 0.21);
      const a = i * n,
        b = ((i + 1) % gillContours.length) * n,
        k = (j + 1) % n;
      indices.push(a + j, a + k, b + j, b + j, a + k, b + k);
    });
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function railShoe() {
  // A gasket extends down through the sloping fairing. The machined cap
  // carries the full root, with room along the inboard face for a lamp.
  const seat = new THREE.BoxGeometry(1.84, 0.6, 6.35).translate(
    0,
    -0.42,
    -0.61,
  );
  const cap = new THREE.CylinderGeometry(
    0.82,
    1,
    8 / 25,
    8,
    1,
    false,
    Math.PI / 8,
  )
    .scale(1.01, 1, 4.04)
    .translate(0, -0.13, -0.64);
  return mergeGeometries([seat, cap]);
}

export function buildNacreTrack(track, renderer, skyTexture) {
  const group = new THREE.Group();
  group.name = 'Nacre Tempest / pressure ceramic causeway';
  const geometries = new Set(),
    materials = new Set(),
    textures = new Set();
  const material = (params, physical = false) => {
    const result = physical
      ? new THREE.MeshPhysicalMaterial(params)
      : new THREE.MeshStandardMaterial(params);
    materials.add(result);
    return result;
  };
  const shellNormalMap = gillNormalMap();
  textures.add(shellNormalMap);
  const ceramic = material(
    {
      color: 0xffffff,
      vertexColors: true,
      metalness: 0.06,
      specularIntensity: 1,
      // Match the average mineral-map response before renderer maps arrive.
      roughness: 0.34,
      clearcoat: 1,
      envMapIntensity: 1.3,
      // A continuous top coat avoids a second correlated near-mirror lobe.
      clearcoatRoughness: 0.18,
      iridescence: 0.36,
      iridescenceIOR: 1.3,
      iridescenceThicknessRange: [240, 360],
    },
    true,
  );
  // Keep a uniform albedo within every physical panel. The growth response is
  // evaluated continuously per fragment, with derivative filtering at distance;
  // painting nonlinear bands at mesh vertices exposes the triangle diagonals.
  ceramic.onBeforeCompile = (shader) => {
    // The albedo's gentle growth tint has its own UV varying; it does not require
    // a normal map or modulate the physical lobe width.
    shader.vertexShader =
      'varying vec2 vNacreTintUv;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <uv_vertex>',
        '#include <uv_vertex>\nvNacreTintUv = uv;',
      );
    shader.fragmentShader =
      'varying vec2 vNacreTintUv;\n' +
      replaceShader(
        shader.fragmentShader,
        '#include <color_fragment>',
        `#include <color_fragment>
       vec2 nacreUV = vNacreTintUv;
       float nacreWarp = sin(nacreUV.y * 6.2831853) * 0.22 + sin(nacreUV.y * 2.0943951) * 0.08;
       float nacrePhase = 6.2831853 * (nacreUV.x * 1.6 + nacreWarp + nacreUV.y * 0.25);
       float nacreFilter = 1.0 - smoothstep(0.4, 1.8, fwidth(nacrePhase));
       float nacreGrowth = sin(nacrePhase) * nacreFilter;
       float nacreUndertone = sin(nacreUV.x * 8.0 + nacreUV.y * 5.0) * nacreFilter;
       diffuseColor.rgb *= vec3(1.0 + nacreGrowth * 0.035, 0.98 + nacreUndertone * 0.025, 1.03 - nacreGrowth * 0.06) * (0.96 + nacreGrowth * 0.035);`,
      );
  };
  ceramic.customProgramCacheKey = () => 'nacre-smooth-pearl-lamella-v2';
  const membraneMaterial = material({
    color: 0xffffff,
    vertexColors: true,
    metalness: 0.1,
    roughness: 0.22,
    transparent: true,
    opacity: 0.76,
    // The path doubles back in view on the bank before emergence. Retain
    // the front window's depth so distant panels cannot paint over it.
    depthWrite: true,
    emissive: 0x24544f,
    emissiveIntensity: 0.2,
    side: THREE.DoubleSide,
  });
  const pearl = material({ color: 0xc2cabb, metalness: 0.27, roughness: 0.31 });
  const deepTeal = material({
    color: 0x163f46,
    metalness: 0.42,
    roughness: 0.4,
  });
  const keel = material({ color: 0x253e43, metalness: 0.54, roughness: 0.54 });
  const seals = material({ color: 0x254c51, roughness: 0.62, metalness: 0.2 });
  const edge = material({
    color: 0xa6d2c1,
    emissive: 0x3c8174,
    emissiveIntensity: 0.27,
    metalness: 0.32,
    roughness: 0.33,
  });
  // Pearl sockets visually continue each fin down to the swept rail.
  // A continuous rubbing face keeps a wing from catching on a socket.
  const rail = material({
    color: 0x6a939b,
    metalness: 0.36,
    roughness: 0.34,
    emissive: 0x17444e,
    emissiveIntensity: 0.32,
  });
  rail.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 socket;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n socket=uv;',
      );
    shader.fragmentShader =
      'varying vec2 socket;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `float along = socket.y * 16. - ${firstGill}.;
       float bay = abs(mod(along + ${gillPitch / 2}, ${gillPitch}.) - ${gillPitch / 2});
       float band = abs(socket.x - .5);
       float end = 1.-smoothstep(2.9,3.2, bay + band*1.7);
       float recess = (1.-smoothstep(1.8,2.1,bay+band))*(1.-smoothstep(.21,.27,band));
       float lamp = 1.-smoothstep(.038,.084, band);
       outgoingLight = outgoingLight*(.56+end*.5)
                     + vec3(.24,.26,.22)*end*(1.-recess*.96)
                     + vec3(.11,.41,.52)*lamp*(1.-end+recess);
       #include <opaque_fragment>`,
      );
  };
  const trim = material({
    color: 0xb5ced5,
    roughness: 0.27,
    metalness: 0.57,
    emissive: 0x224456,
    emissiveIntensity: 0.48,
  });
  const cyan = material({
    color: 0x71a9a0,
    emissive: 0x287f80,
    emissiveIntensity: 0.48,
    roughness: 0.27,
    metalness: 0.32,
  });
  const amber = material({
    color: 0xeebd77,
    emissive: 0xb96927,
    emissiveIntensity: 0.45,
    roughness: 0.35,
    metalness: 0.2,
  });
  const pressureGlass = material(
    {
      color: 0xffffff,
      vertexColors: true,
      metalness: 0.08,
      roughness: 0.16,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      side: THREE.DoubleSide,
      envMapIntensity: 1.5,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
      iridescence: 0.24,
      iridescenceIOR: 1.42,
    },
    true,
  );
  const ceramicMaps = createCeramicMaps(renderer, ceramic);
  const finishTime = { value: 0 };
  group.userData.finishTime = finishTime;
  // Borrow the existing above-water district capture for exposed coated panels.
  // Submerged membranes keep the backdrop response; no reflected dry dock there.
  group.userData.setReflection = (texture) => {
    for (const surface of [ceramic, pressureGlass]) {
      surface.envMap = texture;
      surface.envMapIntensity = 1.5;
      surface.needsUpdate = true;
    }
  };
  const gillShell = material(
    {
      color: 0xffffff,
      vertexColors: true,
      metalness: 0.43,
      roughness: 0.24,
      normalMap: shellNormalMap,
      normalScale: new THREE.Vector2(0.13, 0.13),
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      iridescence: 0.35,
    },
    true,
  );
  const add = (name, geometry, mat) => {
    geometries.add(geometry);
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.name = name;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const runs = solidRuns(track);
  const sweep = (name, profile, mat, { step = 5, offset = 0 } = {}) => {
    const pieces = runs.map(([start, end]) =>
      sweepGeometry(track, profile, {
        start: start + offset,
        end: end - offset,
        step,
      }),
    );
    const combined = mergeGeometries(pieces);
    pieces.forEach((piece) => piece.dispose());
    return add(name, combined, mat);
  };
  const half = track.width / 2;
  const base = sweep(
    'Recessed pressure-seal running bed',
    [
      [-half, -0.95],
      [half, -0.95],
    ],
    seals,
    { step: 2.8 },
  );
  base.userData.substrate = true;
  const panels = ceramicPanels(track, runs);
  const scales = add(
    'Pearlescent scalloped ceramic running scales',
    panels.ceramic,
    ceramic,
  );
  scales.userData.drivingSurface = true;
  scales.userData.roadSurface = true;
  const membraneSurface = add(
    'Broad submerged luminous pressure membrane',
    panels.membrane,
    membraneMaterial,
  );
  membraneSurface.userData.drivingSurface = true;
  membraneSurface.userData.roadSurface = true;
  const glassSurface = add(
    'Broad smoked-glass pressure bays',
    panels.glaze,
    pressureGlass,
  );
  glassSurface.userData.drivingSurface = true;
  glassSurface.userData.roadSurface = true;
  add(
    'Layered nacre lap joints and pressure reveal walls',
    panels.reveal,
    deepTeal,
  );
  group.userData.pressureBedDepth = 0.95;
  group.userData.surfaceTreatments = [
    'Champagne / violet nacre lamellae and flush fitted lap joints',
    'Twin smoked pressure bays across the grid',
    'Alternating dark-glazed breaker induction bays',
    'Broad ascent pressure glazing',
    'Open gill-rib exposed spans',
    'Broad submerged translucent pressure membranes',
    'Solid amber-marked jump aprons',
  ];
  sweep(
    'Folded ceramic hull cheeks',
    [
      [half, 0],
      [half + 1.1, -0.7],
      [half - 0.5, -2.6],
      [9, -4.2],
      [5, -4.6],
    ],
    pearl,
  );
  sweep(
    'Folded ceramic hull cheeks',
    [
      [-5, -4.6],
      [-9, -4.2],
      [-half + 0.5, -2.6],
      [-half - 1.1, -0.7],
      [-half, 0],
    ],
    pearl,
  );
  sweep(
    'Pressure-rated deep keel',
    [
      [5, -4.6],
      [3.7, -6],
      [-3.7, -6],
      [-5, -4.6],
    ],
    keel,
  );
  for (const side of [-1, 1]) {
    // Opposite winding keeps both edges facing the driver on the wall.
    const mirror = (profile) => (side === 1 ? profile : profile.reverse());
    // Run a continuous rub rail inboard of the machined shoes. A wing
    // grazing the bank or receiver glides past each exposed fin root.
    sweep(
      'Sculpted fin footing',
      mirror([
        [side * (half - 0.25), 0.04],
        [side * (half - 0.25), 1.82],
        [side * (half + 0.2), 1.8],
        [side * (half + 0.26), 0.65],
        [side * (half + 1.8), 0.5],
        [side * (half + 1.7), -1.3],
      ]),
      rail,
      { step: 5.9 },
    );
    sweep(
      'Undercut pressure rail lip',
      mirror([
        [side * (half - 0.27), 1.79],
        [side * (half - 0.14), 1.93],
        [side * (half + 0.23), 1.79],
      ]),
      trim,
    );
    sweep(
      'Continuous readable pearl curb',
      boxProfile(side * (half - 0.35), 0.12, 0.45, 0.25),
      edge,
      { step: 2.8 },
    );
    sweep(
      'Recessed submerged guidance conduit',
      boxProfile(side * (half - 0.95), -1.65, 0.36, 0.4),
      cyan,
    );
    sweep(
      'Exposed lower pressure pipe',
      boxProfile(side * 7.2, -4.4, 0.8, 0.6),
      deepTeal,
    );
  }
  const instance = (name, geometry, mat, entries) => {
    geometries.add(geometry);
    const mesh = new THREE.InstancedMesh(geometry, mat, entries.length);
    mesh.name = name;
    mesh.receiveShadow = true;
    const transform = new THREE.Object3D();
    entries.forEach((entry, i) => {
      if (entry.from) {
        const beam = beamTransform(
          entry.from,
          entry.to,
          entry.width,
          entry.depth,
        );
        transform.position.copy(beam.position);
        transform.quaternion.copy(beam.quaternion);
        transform.scale.copy(beam.scale);
      } else {
        const frame = track.sample(entry.distance);
        transform.position.copy(
          point(frame, entry.x ?? 0, entry.y ?? 0, entry.z ?? 0),
        );
        transform.quaternion.copy(frame.quaternion);
        if (entry.rotation)
          transform.quaternion.multiply(
            new THREE.Quaternion().setFromAxisAngle(
              new THREE.Vector3(0, 1, 0),
              entry.rotation,
            ),
          );
        transform.scale.fromArray(entry.scale ?? [1, 1, 1]);
      }
      transform.updateMatrix();
      mesh.setMatrixAt(i, transform.matrix);
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
    return mesh;
  };
  const fins = [],
    shoes = [],
    lamps = [],
    membraneRibs = [],
    pressurePorts = [];
  const railX = half + 0.86;
  for (
    let distance = firstGill;
    distance < track.length;
    distance += gillPitch
  ) {
    if (
      track.isGap(distance) ||
      track.jumps.some(
        (jump) =>
          distance > jump.takeoff - 8 && distance < jump.landingStart + 8,
      )
    )
      continue;
    const frame = track.sample(distance);
    const submerged = frame.position.y < track.waterY;
    const section = track.sections.find(
      (entry) => distance >= entry.start && distance < entry.end,
    );
    const exposed = ['breaker', 'storm', 'ascent'].includes(section.id);
    const height =
      (submerged ? 0.91 : exposed ? 0.62 : 0.8) * (fins.length % 6 ? 0.8 : 1);
    for (const side of [-1, 1]) {
      const root = { distance, x: side * railX, y: 1.04 };
      fins.push({ ...root, scale: [1, height, 1] });
      shoes.push(root);
      lamps.push({ distance, x: side * (half - 0.28), y: 0.75, z: -0.75 });
      pressurePorts.push({
        distance,
        x: side * 11,
        y: -3.2,
        scale: [1.7, 0.7, 2.1],
      });
    }
  }
  for (const [start, end] of runs)
    for (let distance = start + 8; distance < end - 8; distance += 18) {
      membraneRibs.push({
        distance,
        y: -0.58,
        scale: [track.width - 4, 0.13, 0.32],
      });
    }
  instance(
    'Swept pearl gill containment fins',
    sculptedGill(),
    gillShell,
    fins,
  );
  instance(
    'Titanium gill rail shoes',
    railShoe(),
    material({
      color: 0x527280,
      roughness: 0.31,
      metalness: 0.61,
    }),
    shoes,
  );
  instance(
    'Recessed pressure markers',
    new THREE.BoxGeometry(0.12, 0.13, 3.84),
    material({ color: 0x95faff, emissive: 0x38cfff, emissiveIntensity: 1.75 }),
    lamps,
  );
  instance(
    'Visible pressure membrane under-ribs',
    new THREE.BoxGeometry(1, 1, 1),
    cyan,
    membraneRibs,
  );
  instance(
    'Dark pressure service ports',
    new THREE.BoxGeometry(1, 1, 1),
    deepTeal,
    pressurePorts,
  );
  const metalwork = material({
    color: 0xffffff,
    vertexColors: true,
    metalness: 0.36,
    roughness: 0.38,
    emissive: 0x133347,
    emissiveIntensity: 0.28,
  });
  applyTidalMetal(metalwork, finishTime);
  const { geometry: piers, pads, landings } = createTidalPiers(track);
  add('Splayed tidal supports and forked ceramic shoulders', piers, metalwork);
  instance(
    'Seabed pressure foundations',
    new THREE.BoxGeometry(1, 1, 1),
    keel,
    pads,
  );
  // The takeoffs and aprons have visible end diaphragms, cantilever braces and
  // graduated approach marks. All their support geometry stays behind the lip.
  const ends = [],
    beacons = [],
    warnings = [],
    arrows = [];
  for (const jump of track.jumps) {
    for (const [distance, inward] of [
      [jump.takeoff - 1.5, -1],
      [jump.landingStart + 1.5, 1],
    ]) {
      ends.push({
        distance,
        scale: [track.width / 30, 1, 1],
        rotation: inward < 0 ? Math.PI : 0,
      });
      for (const side of [-1, 1]) {
        beacons.push({
          distance: distance + inward * 3,
          x: side * (half + 1.3),
          y: 0.36,
          scale: [1.35, 7.2, 1.35],
        });
        beacons.push({
          distance: distance + inward * 8,
          x: side * (half + 1.3),
          y: 0.36,
          scale: [1, 4.2, 1],
        });
      }
    }
    for (let i = 0; i < 7; i += 1) {
      const distance = jump.takeoff - 9 - i * 8;
      for (const side of [-1, 1])
        warnings.push({
          distance,
          x: side * (half - 2.5),
          y: 0.045,
          scale: [2.2, 0.025, 1.6 + i * 0.2],
          rotation: side * 0.32,
        });
      arrows.push({
        distance,
        x: -0.7,
        y: 0.045,
        scale: [0.32, 0.025, 2.1],
        rotation: 0.5,
      });
      arrows.push({
        distance,
        x: 0.7,
        y: 0.045,
        scale: [0.32, 0.025, 2.1],
        rotation: -0.5,
      });
    }
    for (const distance of [jump.landingEnd - 8, jump.recovery])
      for (const side of [-1, 1])
        beacons.push({
          distance,
          x: side * (half + 1.5),
          y: 0.36,
          scale: [1, 3.4, 1],
        });
  }
  instance(
    'Authored takeoff and landing end diaphragms',
    createReceiver(),
    metalwork,
    ends,
  );
  instance(
    'Recessed pressure seal lights',
    createReceiverLenses(),
    material({ color: 0xb2fff1, emissive: 0x62eee3, emissiveIntensity: 1.65 }),
    ends,
  );
  instance(
    'Cantilever approach and catch engineering',
    new THREE.BoxGeometry(1, 1, 1),
    pearl,
    landings,
  );
  instance(
    'Jump approach amber scale markings',
    new THREE.BoxGeometry(1, 1, 1),
    amber,
    warnings,
  );
  instance(
    'Takeoff alignment arrows',
    new THREE.BoxGeometry(1, 1, 1),
    amber,
    arrows,
  );
  instance(
    'Landing and recovery pearl beacons',
    createBeacon(),
    metalwork,
    beacons,
  );
  instance(
    'Amber pressure marker cells',
    createBeacon(true),
    material({ color: 0xffbd59, emissive: 0xff7f0b, emissiveIntensity: 1.85 }),
    beacons,
  );
  const railMap = createRailMap(gillContours, fins, beacons);
  textures.add(railMap);
  group.userData.getOwnedTextures = () => textures;
  const aprons = new THREE.Vector4(
    ...track.jumps.flatMap((jump) => [jump.takeoff, jump.landingStart]),
  );
  const coat = { skyTexture, railMap, railX, length: track.length, aprons };
  applyNacreSurfaceFinish(ceramic, 'ceramic', finishTime, coat);
  applyNacreSurfaceFinish(pressureGlass, 'glaze', finishTime, coat);
  applyNacreSurfaceFinish(membraneMaterial, 'membrane', finishTime, coat);
  group.userData.surfaceCoverage = track.surfaceCoverage;
  group.userData.openSpans = track.jumps.map(
    ({ id, takeoff, landingStart }) => ({
      id,
      start: takeoff,
      end: landingStart,
    }),
  );
  group.userData.kind = 'nacre-production';
  group.userData.foundations = pads.map(({ from, to }) => ({
    x: from.x,
    z: from.z,
    bottom: from.y,
    top: to.y,
    seabed: nacreSeabedHeight(track, from.x, from.z),
  }));
  group.userData.sourceBudgets = {
    calls: group.children.length,
    triangles: 0,
    textures: textures.size,
    textureBytes: [...textures].reduce(
      (sum, map) => sum + (map.image.data.byteLength * 4) / 3,
      0,
    ),
    parts: 0,
  };
  group.traverse((object) => {
    if (!object.geometry) return;
    group.userData.sourceBudgets.triangles +=
      ((object.geometry.index?.count ??
        object.geometry.attributes.position.count) /
        3) *
      (object.count ?? 1);
    group.userData.sourceBudgets.parts += object.count ?? 1;
  });
  group.userData.provenance =
    'Original source-authored ceramic geometry, coated Physical pearl, metric fitted rims, CC0 ambientCG mineral-composite PBR maps and growth tint, gill fins, pressure windows, support engineering and deterministic gill normal and rail reflection maps. The finish uses vented swept hydrofoils in titanium rail shoes, stepped pressure-joint reveals and broad smoked-glass running bays. Road finish combines source-authored shaders, licensed Terrazzo019S maps and the borrowed district reflection and sky panorama. Provenance is retained in assets/levels/nacre/ceramic.';
  group.userData.ready = ceramicMaps.ready.then(() => {
    group.userData.sourceBudgets.textures += ceramicMaps.count;
    group.userData.sourceBudgets.textureBytes += ceramicMaps.bytes;
  });
  group.userData.dispose = () => {
    ceramicMaps.dispose();
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((mat) => mat.dispose());
    textures.forEach((texture) => texture.dispose());
    geometries.clear();
    materials.clear();
    textures.clear();
  };
  return group;
}
