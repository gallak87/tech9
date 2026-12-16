import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { framePoint } from '../../../track/frames.js';
import { boxProfile, sweepGeometry } from '../../../track/geometry.js';
import { createSupportLayout } from './supports.js';

export function roadBuilders(track, group, geometries) {
  function addMesh(name, geometry, surface, castShadow = false) {
    geometries.add(geometry);
    const mesh = new THREE.Mesh(geometry, surface ?? null);
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  function addInstances(
    name,
    geometry,
    surface,
    transforms,
    castShadow = false,
  ) {
    geometries.add(geometry);
    const mesh = new THREE.InstancedMesh(
      geometry,
      surface ?? null,
      transforms.length,
    );
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    const matrix = new THREE.Matrix4();
    const unit = new THREE.Vector3(1, 1, 1);
    transforms.forEach((entry, index) => {
      matrix.compose(
        entry.position,
        entry.quaternion ?? new THREE.Quaternion(),
        entry.scale ?? unit,
      );
      mesh.setMatrixAt(index, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
    return mesh;
  }
  function localTransform(s, x, y, z = 0, scale) {
    const frame = track.sample(s);
    return {
      position: framePoint(frame, x, y, z),
      quaternion: frame.quaternion,
      scale,
    };
  }
  return { addMesh, addInstances, localTransform };
}

// Production and collision share the exact same surfaces, including the closed
// girder ends. The CPU build needs no renderer, DOM, textures or shader hooks.
export function buildHalcyonSolids(
  track,
  {
    road,
    concrete,
    edgeConcrete,
    steel,
    darkSteel,
    stripe,
    lamp,
    blueLamp,
    vermilion,
  } = {},
) {
  const group = new THREE.Group();
  group.name = 'Halcyon / viaduct';
  const geometries = new Set();
  const { addMesh, addInstances, localTransform } = roadBuilders(
    track,
    group,
    geometries,
  );
  function sweep(name, profile, surface, options, shadows = false) {
    const parts = track.supportedRuns.map(([start, end]) =>
      sweepGeometry(track, profile, { ...options, start, end }),
    );
    const geometry = mergeGeometries(parts);
    parts.forEach((g) => g.dispose());
    return addMesh(name, geometry, surface, shadows);
  }

  const surfaceStep = 6;
  const runningSurface = sweep(
    'Asphalt running surface / 28 metres',
    [
      [-14, 0],
      [14, 0],
    ],
    road,
    { step: surfaceStep },
  );
  runningSurface.userData = {
    roadSurface: true,
    drivingSurface: true,
    kind: 'deck',
  };
  const girder = [
    [15.8, 0],
    [15.8, -1.35],
    [10.5, -2.7],
    [8.2, -5.5],
    [-8.2, -5.5],
    [-10.5, -2.7],
    [-15.8, -1.35],
    [-15.8, 0],
  ];
  sweep(
    'Precast segmented box girder / complete underside',
    girder,
    concrete,
    { uvScale: 12 },
    true,
  );
  for (const { takeoff, landingStart } of track.jumps) {
    for (const [at, sign] of [
      [takeoff, 1],
      [landingStart, -1],
    ]) {
      const frame = track.sample(at);
      const cap = new THREE.ShapeGeometry(
        new THREE.Shape(girder.map(([x, y]) => new THREE.Vector2(x, y))),
      );
      if (sign < 0) cap.rotateY(Math.PI);
      cap.applyQuaternion(frame.quaternion);
      // The return cap sits inside the beam. Keep the projecting sill at
      // the exact lip and the assembled bearing faces behind that plane.
      const origin = framePoint(frame, 0, 0, sign < 0 ? 0.48 : 0);
      cap.translate(...origin.toArray());
      addMesh('Foundry / closed girder end', cap, darkSteel, true);
    }
  }
  for (const side of [-1, 1]) {
    sweep(
      'Service shoulder with removable concrete panels',
      [
        [side * 14 - 0.001, 0.008],
        [side * 15.8, 0.008],
      ].sort((a, b) => a[0] - b[0]),
      edgeConcrete,
      { uvScale: 6 },
    );
    sweep(
      'Edge running boundary',
      [
        [side * 13.25 - 0.11, 0.025],
        [side * 13.25 + 0.11, 0.025],
      ],
      stripe,
    ).userData.kind = 'paint';
    sweep(
      'Concrete safety curb',
      boxProfile(side * 14.35, 0.2, 0.44, 0.4),
      edgeConcrete,
      { uvScale: 9 },
    ).userData.kind = 'rail';
    sweep(
      'Crash rail lower folded steel beam',
      [
        [side * 14.75 - 0.16, 0.63],
        [side * 14.75 + 0.19, 0.65],
        [side * 14.75 + 0.25, 0.92],
        [side * 14.75 + 0.16, 1.08],
        [side * 14.75 - 0.19, 1.06],
        [side * 14.75 - 0.25, 0.78],
        [side * 14.75 - 0.16, 0.63],
      ],
      steel,
    ).userData.kind = 'rail';
    sweep(
      'Upper safety handrail',
      boxProfile(side * 14.75, 1.66, 0.25, 0.22),
      steel,
    ).userData.kind = 'rail';
    sweep(
      'Concealed service duct',
      boxProfile(side * 15.55, -0.64, 0.34, 0.42),
      darkSteel,
    );
    sweep(
      'Underside utility trunk',
      boxProfile(side * 7.4, -5.57, 0.28, 0.2),
      darkSteel,
      { step: 8 },
    );
  }
  const crossheads = [],
    piers = [],
    footings = [],
    pierCaps = [],
    pierBands = [];
  const supportLayout = track.supportLayout ?? createSupportLayout(track);
  for (const { distance: s, tops } of supportLayout.standard) {
    crossheads.push(localTransform(s, 0, -6.15));
    for (const top of tops) {
      const height = top.y - track.groundY - 1.25;
      piers.push({
        position: new THREE.Vector3(
          top.x,
          track.groundY + 1.25 + height / 2,
          top.z,
        ),
        scale: new THREE.Vector3(3.3, height, 4.9),
      });
      footings.push({
        position: new THREE.Vector3(top.x, track.groundY + 0.65, top.z),
      });
      pierCaps.push({ position: new THREE.Vector3(top.x, top.y - 0.7, top.z) });
      for (let y = track.groundY + 14; y < top.y - 8; y += 24)
        pierBands.push({ position: new THREE.Vector3(top.x, y, top.z) });
    }
  }
  addInstances(
    'Concrete transverse pier heads',
    new THREE.BoxGeometry(20.7, 1.8, 5.6),
    concrete,
    crossheads,
    true,
  );
  addInstances(
    'Grounded vertical twin piers',
    new THREE.BoxGeometry(1, 1, 1),
    concrete,
    piers,
    true,
  );
  addInstances(
    'Grounded spread foundations',
    new THREE.BoxGeometry(8.1, 1.3, 9.3),
    concrete,
    footings,
    true,
  );
  addInstances(
    'Pier upper bearing collars',
    new THREE.BoxGeometry(4.1, 1.5, 5.6),
    edgeConcrete,
    pierCaps,
  );
  addInstances(
    'Pier formwork collars',
    new THREE.BoxGeometry(3.4, 0.17, 5.0),
    edgeConcrete,
    pierBands,
  );

  // The receiving viaduct bears directly on the Foundry roof. Bright
  // outriggers mark the real edges and remain solids on a wide miss.
  for (const jump of track.jumps) {
    foundryThresholds(jump, addInstances, localTransform, {
      steel,
      darkSteel,
      concrete,
      vermilion,
      lamp,
      blueLamp,
    });
  }
  for (const mesh of group.children) mesh.userData.kind ??= 'structure';
  let disposed = false;
  group.userData.dispose = () => {
    if (disposed) return;
    disposed = true;
    for (const geometry of geometries) geometry.dispose();
    for (const mesh of group.children) if (mesh.isInstancedMesh) mesh.dispose();
  };
  return group;
}

// Paired approach lights step up toward the lip. The higher, cool pair on
// the lower roof stays visible over the crest from the cockpit.
function foundryThresholds(
  { takeoff, landingStart },
  addInstances,
  localTransform,
  { steel, darkSteel, concrete, vermilion, lamp, blueLamp },
) {
  const foundations = [],
    casings = [],
    blades = [],
    bands = [],
    approach = [],
    receiver = [];
  function mount(batch, s, x, y, z, width, height, depth) {
    const transform = localTransform(
      s,
      x,
      y,
      z,
      new THREE.Vector3(width, height, depth),
    );
    batch.push(transform);
    return transform;
  }
  for (const offset of [10, 60, 110]) {
    const s = landingStart + offset;
    mount(foundations, s, 0, -7.37, 0, 21.4, 1.52, 4.5);
    for (const side of [-1, 1]) {
      mount(casings, s, side * 5.8, -6.04, 0, 3.8, 1.24, 3.5);
      mount(blades, s, side * 5.8, -6.13, 0, 4.1, 0.22, 3.7);
    }
  }
  for (const [s, h, lights] of [
    [takeoff - 57, 3.2, approach],
    [takeoff - 25, 4.5, approach],
    [takeoff - 2.8, 6.2, approach],
    [landingStart + 2.8, 13.2, receiver],
    [landingStart + 38, 9, receiver],
    [landingStart + 84, 5.8, receiver],
  ]) {
    for (const side of [-1, 1]) {
      const x = side * 16.85;
      mount(foundations, s, side * 16.32, -0.85, 0, 4.2, 1.35, 4.6);
      mount(casings, s, x, 0.22, 0, 2.13, 1.15, 2.9);
      // Split I-frame towers with a recessed optical spine between the
      // metal edge blades and a vermilion crown recognizable in silhouette.
      mount(casings, s, x, h * 0.5 + 0.4, 0, 1.22, h, 1.52);
      for (const edge of [-1, 1])
        mount(
          blades,
          s,
          x + edge * 0.68,
          h * 0.5 + 0.53,
          0.03,
          0.21,
          h + 0.39,
          2.43,
        );
      mount(bands, s, x, h + 0.62, 0.03, 1.64, 0.91, 2.48);
      mount(lights, s, x, h + 1.19, 0.04, 1.41, 0.24, 1.72);
      for (let row = 0; row < 3; row++) {
        const step = (h - 1.3) / 3;
        mount(
          lights,
          s,
          x,
          1.02 + (row + 0.5) * step,
          -0.87,
          1.03,
          step * 0.78,
          0.31,
        );
      }
      // A splayed outer brace runs from the bearing block to the blade.
      const height = Math.min(h * 0.6, 5);
      const brace = mount(
        blades,
        s,
        x + side * 0.99,
        height * 0.5 + 0.2,
        0,
        0.35,
        Math.hypot(height, 0.98),
        0.7,
      );
      brace.quaternion.multiply(
        new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 0, 1),
          side * Math.atan(0.98 / height),
        ),
      );
    }
  }
  // The receiver's end diaphragm is exposed in flight. The boxed sill
  // closes the asphalt edge; the bearings seat against the recessed cap.
  const lip = landingStart;
  mount(casings, lip, 0, -0.58, 0.34, 31.58, 1.1, 0.38);
  mount(blades, lip, 0, -0.13, 0.105, 31.56, 0.23, 0.21);
  mount(blades, lip, 0, -1.06, 0.175, 30.85, 0.17, 0.28);
  mount(blades, lip, 0, -5.24, 0.25, 16.28, 0.44, 0.42);
  for (const side of [-1, 1]) {
    mount(receiver, lip, side * 12.05, -0.63, 0.12, 4.35, 0.25, 0.11);
    for (const x of [1.28, 7.36]) {
      mount(blades, lip, side * x, -3.15, 0.28, 1.06, 3.85, 0.47);
      mount(bands, lip, side * x, -1.87, 0.22, 1.21, 0.96, 0.38);
      mount(casings, lip, side * x, -4.48, 0.27, 1.3, 1.14, 0.5);
    }
    const web = mount(blades, lip, side * 4.32, -3.15, 0.3, 0.58, 6.8, 0.39);
    web.quaternion.multiply(
      new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 0, 1),
        -side * 0.98,
      ),
    );
  }
  // Boxed rail terminations frame both edges of the crossing.
  for (const [s, lights] of [
    [takeoff - 1.1, approach],
    [landingStart + 1.1, receiver],
  ]) {
    for (const side of [-1, 1]) {
      mount(casings, s, side * 14.75, 0.93, 0, 1.11, 1.91, 1.71);
      mount(lights, s, side * 14.75, 1.95, 0, 0.87, 0.13, 1.43);
    }
  }
  const box = new THREE.BoxGeometry();
  for (const [name, finish, batch, cast] of [
    ['bearing pads', concrete, foundations, true],
    ['boxed sockets', darkSteel, casings, true],
    ['nickel blade pairs', steel, blades, true],
    ['vermilion caps', vermilion, bands, true],
    ['approach optics', lamp, approach, false],
    ['receiver optics', blueLamp, receiver, false],
  ])
    addInstances('Foundry / ' + name, box, finish, batch, cast);
}
