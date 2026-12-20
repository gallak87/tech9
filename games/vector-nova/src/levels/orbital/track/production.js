import { containmentBays, foot } from './containment.js';
import * as THREE from 'three';
import { framePoint } from '../../../track/frames.js';
import { boxProfile, beamTransform } from '../../../track/geometry.js';
import { selectPracticalFixtures } from '../../../track/lighting.js';
import {
  orbitalSignsTexture,
  orbitalGuidanceTexture,
  bindContainmentLens,
  bindRunnerWall,
  roadNeonSections,
  applyRoadNeon,
  fullRoadNeonMaterial,
} from './materials.js';
import {
  LATTICE_REFERENCE_WIDTH,
  createLatticeLayout,
  latticeRunningGeometry,
  maskedSweepGeometry,
  solidRoadSeals,
  latticeApertureWalls,
  createMovingLatticeSurfaces,
} from './lattice.js';
import { orbitalStructure, orbitalTrusses } from './solids.js';
import { orbitalGuidance, orbitalPortals, portalBatches } from './portals.js';
import { deckStep, orbitalSweep, orbitalRuns } from './sweep.js';
import { runwayMarkings } from './transfer.js';
import { createDeckFinish } from './deck-finish.js';
import { createInductionSweep } from './induction-sweep.js';
import { createMovingLattice } from './moving-lattice.js';
import { createDevices } from '../devices.js';

export function buildOrbitalTrack(track, renderer = null) {
  const group = new THREE.Group();
  group.name = 'Asterion Orbital / engineered transit circuit';
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  const structuralSegments = [];
  const half = track.width / 2;
  const slotScale = track.width / LATTICE_REFERENCE_WIDTH;
  const lattice = createLatticeLayout(track);
  const neonSections = roadNeonSections(lattice);
  const inductionSweep = createInductionSweep(track.length, slotScale);
  const movingLattice = createMovingLattice(track, {
    raceDeck: true,
    protectedSpans: [
      ...lattice.spans,
      ...track.jumps.map(({ takeoff, landingEnd }) => ({
        start: takeoff - 105,
        end: landingEnd,
      })),
      ...createDevices(track).map(({ distance, length }) => ({
        start: distance - length / 2 - 5,
        end: distance + length / 2 + 5,
      })),
    ],
  });
  group.userData.updateRoadAnimation = (frame) => {
    inductionSweep.update(frame);
    movingLattice.update(frame);
  };
  const practicalFixtures = [];
  const material = (parameters) => {
    const result = new THREE.MeshStandardMaterial(parameters);
    materials.add(result);
    return result;
  };
  const texture = (value) => {
    textures.add(value);
    return value;
  };
  const deckFinish = createDeckFinish(renderer);
  const graphite = material({});
  deckFinish.bind(graphite);
  group.userData.ready = deckFinish.ready;
  group.userData.setReflection = deckFinish.setReflection;
  const ivory = material({ color: 0x9eafb7, roughness: 0.59, metalness: 0.2 });
  const portalFinish = new THREE.MeshPhysicalMaterial({
    color: 0xcbd0c8,
    roughness: 0.34,
    metalness: 0.14,
    clearcoat: 0.32,
    clearcoatRoughness: 0.24,
  });
  materials.add(portalFinish);
  const portalHardware = material({
    color: 0x8b9ca3,
    roughness: 0.38,
    metalness: 0.62,
  });
  const titanium = material({
    color: 0x718d99,
    roughness: 0.72,
    metalness: 0.26,
  });
  const dark = material({ color: 0x293e49, roughness: 0.78, metalness: 0.2 });
  const underframe = material({
    color: 0x4b6370,
    roughness: 0.83,
    metalness: 0.18,
  });
  const cavity = material({ color: 0x152730, roughness: 0.9, metalness: 0.12 });
  const amber = material({ color: 0xc79d63, roughness: 0.56, metalness: 0.35 });
  const vermilion = material({
    color: 0xb7563d,
    roughness: 0.61,
    metalness: 0.2,
  });
  const optics = material({
    color: 0xffe4bc,
    emissive: 0xffd19a,
    emissiveIntensity: 1.9,
    roughness: 0.32,
  });
  const cyan = material({
    color: 0x0e97b7,
    emissive: 0x04bedf,
    emissiveIntensity: 2.45,
    roughness: 0.37,
    metalness: 0.12,
  });
  const violet = material({
    color: 0x7761bf,
    emissive: 0x7850ed,
    emissiveIntensity: 1.75,
    roughness: 0.4,
    metalness: 0.16,
  });
  const seals = material({
    color: 0x203139,
    roughness: 0.96,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    depthWrite: false,
  });
  const add = (name, geometry, surface, castShadow = false) => {
    geometries.add(geometry);
    const mesh = new THREE.Mesh(geometry, surface);
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const addMovingSurface = (name, geometry, base, part, castShadow = false) => {
    const surface = base.clone();
    materials.add(surface);
    const mesh = add(name, geometry, surface, castShadow);
    const depth = movingLattice.bindMesh(mesh, part);
    if (depth) materials.add(depth);
    return mesh;
  };
  const neonMaterials = new Map();
  const addNeon = (
    name,
    geometry,
    surface,
    uvScale = 16,
    castShadow = false,
  ) => {
    let coatings = neonMaterials.get(uvScale);
    if (!coatings) neonMaterials.set(uvScale, (coatings = new Map()));
    let coating = coatings.get(surface);
    if (!coating) {
      coating = fullRoadNeonMaterial(surface);
      const deck = surface === graphite;
      if (deck) deckFinish.bind(coating);
      inductionSweep.bind(coating, { deck, uvScale });
      coatings.set(surface, coating);
      materials.add(coating);
    }
    return add(
      name,
      applyRoadNeon(geometry, neonSections, uvScale),
      coating,
      castShadow,
    );
  };
  const instances = (name, geometry, surface, entries, castShadow = false) => {
    geometries.add(geometry);
    const mesh = new THREE.InstancedMesh(geometry, surface, entries.length);
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    const matrix = new THREE.Matrix4();
    const unit = new THREE.Vector3(1, 1, 1);
    entries.forEach((entry, index) =>
      mesh.setMatrixAt(
        index,
        matrix.compose(
          entry.position,
          entry.quaternion ?? new THREE.Quaternion(),
          entry.scale ?? unit,
        ),
      ),
    );
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
    return mesh;
  };
  const local = (distance, x, y, z = 0, scale) => {
    const frame = track.sample(distance);
    return {
      position: framePoint(frame, x, y, z),
      quaternion: frame.quaternion,
      scale,
      distance,
      x,
      y,
      z,
    };
  };
  // Shoulder panels follow separate road frames at both longitudinal ends.
  // Rigid tangent-plane boxes would cut through the bank transitions.
  const conformPanels = (name, size, surface, entries) => {
    const corners = [
      [
        [-1, -1, 1],
        [1, -1, 1],
        [1, 1, 1],
        [-1, 1, 1],
      ],
      [
        [1, -1, -1],
        [-1, -1, -1],
        [-1, 1, -1],
        [1, 1, -1],
      ],
      [
        [-1, 1, -1],
        [-1, 1, 1],
        [1, 1, 1],
        [1, 1, -1],
      ],
      [
        [-1, -1, 1],
        [-1, -1, -1],
        [1, -1, -1],
        [1, -1, 1],
      ],
      [
        [1, -1, 1],
        [1, -1, -1],
        [1, 1, -1],
        [1, 1, 1],
      ],
      [
        [-1, -1, -1],
        [-1, -1, 1],
        [-1, 1, 1],
        [-1, 1, -1],
      ],
    ];
    const positions = [];
    const indices = [];
    // Paint and flush trim only need the exposed upper face. Keep full
    // depth on the raised fittings and structural members.
    const faces = size[1] <= 0.06 ? [corners[2]] : corners;
    for (const entry of entries)
      for (const face of faces) {
        const base = positions.length / 3;
        for (const [x, y, z] of face) {
          const frame = track.sample(
            entry.distance + entry.z + (z * size[2]) / 2,
          );
          const point = framePoint(
            frame,
            entry.x + (x * size[0]) / 2,
            entry.y + (y * size[1]) / 2,
          );
          positions.push(point.x, point.y, point.z);
        }
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return add(name, geometry, surface);
  };
  const sweep = (name, profile, surface, options = {}, shadows = false) =>
    add(name, orbitalSweep(track, profile, options), surface, shadows);
  const neonSweep = (name, profile, surface, options = {}, shadows = false) =>
    addNeon(
      name,
      orbitalSweep(track, profile, options),
      surface,
      options.uvScale ?? 16,
      shadows,
    );
  const beam = (from, to, thickness, depth = thickness) => {
    structuralSegments.push({
      from,
      to,
      radius: Math.hypot(thickness, depth) / 2,
    });
    return beamTransform(from, to, thickness, depth);
  };

  const structure = orbitalStructure(track, lattice);
  const baseSurface = structure.deck;
  // Photoluminescent runway paint retains a cool white in the ring shadow.
  const ceramic = material({
    color: 0xd4dedf,
    emissive: 0xcde9f9,
    emissiveIntensity: 0.25,
    roughness: 0.64,
  });
  const finishes = {
    dark,
    cavity,
    portalFinish,
    portalHardware,
    cyan,
    vermilion,
    launchAmber: material({
      color: 0xc77526,
      emissive: 0xff850d,
      emissiveIntensity: 1.55,
      roughness: 0.54,
    }),
    optics,
    ceramic,
  };
  for (const { name, geometry, finish } of structure.terminal)
    add(
      name,
      geometry,
      finishes[finish],
      finish !== 'cyan' && finish !== 'optics',
    );
  for (const [finish, geometry] of Object.entries(
    runwayMarkings(track, baseSurface),
  ))
    add('Transfer / launch and catch / ' + finish, geometry, finishes[finish]);
  const runningSurface = addNeon(
    'Blue graphite running panels and magnetic runners / launch deck',
    latticeRunningGeometry(track, baseSurface, lattice),
    graphite,
    12,
  );
  runningSurface.userData.drivingSurface = true;
  runningSurface.userData.roadSurface = true;
  movingLattice.bindMesh(runningSurface, 'road', { roadNeon: true });
  addMovingSurface(
    'Folded alloy deck shell / solid districts only',
    structure.shell,
    ivory,
    'shell',
    true,
  );
  addMovingSurface(
    'Graphite keel enclosure / solid districts only',
    structure.keel,
    dark,
    'shell',
  );
  const beamDepth = 1.21;
  const latticeLining = material({
    color: 0x426879,
    roughness: 0.53,
    metalness: 0.3,
    emissive: 0x0c5679,
    emissiveIntensity: 0.65,
  });
  const movingSurfaces = createMovingLatticeSurfaces(track, {
    permanentLayout: lattice,
    depth: beamDepth,
    runs: orbitalRuns(track).map((run) => ({
      ...run,
      transverseStep: deckStep,
    })),
  });
  const wall = addMovingSurface(
    'Traveling lattice / recessed aperture walls',
    movingSurfaces.walls,
    latticeLining,
    'wall',
  );
  bindRunnerWall(wall.material);
  addMovingSurface(
    'Traveling lattice / runner and crossbar undersides',
    movingSurfaces.bottom,
    latticeLining,
    'bottom',
  );
  addMovingSurface(
    'Traveling lattice / transverse magnetic rib faces',
    movingSurfaces.ribs,
    underframe,
    'rib',
  );
  for (const { side, shoulder, curb, longeron } of structure.sides) {
    addNeon('Inset ivory service shoulder', shoulder, ivory);
    neonSweep(
      'Cyan magnetic race boundary',
      [
        [side * (half - 0.35) - 0.1, 0.026],
        [side * (half - 0.35) + 0.1, 0.026],
      ],
      cyan,
    );
    sweep(
      'Shoulder graphite expansion groove',
      [
        [side * (half + 2.0) - 0.07, 0.036],
        [side * (half + 2.0) + 0.07, 0.036],
      ],
      cavity,
    );
    addNeon('Titanium low curb', curb, titanium);
    addNeon(
      'Lattice outer service sill',
      maskedSweepGeometry(
        track,
        [
          [side * half, -0.025],
          [side * half, -1.35],
          [side * (half + 3.4), -1.35],
          [side * (half + 3.4), -0.025],
        ],
        lattice,
        true,
      ),
      titanium,
    );
    sweep(
      'External service conduit',
      [
        [side * (half + 3.43), -1.04 - side * 0.12],
        [side * (half + 3.43), -1.04 + side * 0.12],
      ],
      dark,
    );
    add('Exposed underside longeron', longeron, underframe);
  }
  const joints = addMovingSurface(
    'Surface-conforming module seals',
    solidRoadSeals(track, baseSurface, lattice),
    seals,
    'seal',
  );
  baseSurface.dispose();
  joints.renderOrder = 1;
  const reveal = addNeon(
    'Open lattice aperture reveals / tapered mouths',
    latticeApertureWalls(track, lattice, beamDepth),
    latticeLining,
    16,
    true,
  );
  bindRunnerWall(reveal.material);
  const latticeRibs = [],
    ribFlanges = [],
    ribCouplings = [],
    locks = [],
    inductionCases = [],
    inductionLenses = [],
    runnerSaddles = [],
    entranceCouplers = [];
  for (const distance of lattice.ribs) {
    latticeRibs.push(local(distance, 0, -(beamDepth + 0.06) / 2));
    ribFlanges.push(local(distance, 0, -beamDepth));
    for (const x of [-20, -12, -5, 5, 12, 20])
      ribCouplings.push(local(distance, x, -0.59, -0.58));
    for (const side of [-1, 1]) {
      runnerSaddles.push(local(distance, side * 4.8 * slotScale, -1.04));
      locks.push(local(distance, side * 4.8 * slotScale, -0.91, -1.05));
      inductionCases.push(local(distance, side * (half + 2.15), 0.15));
      inductionLenses.push(local(distance, side * (half + 2.15), 0.29));
    }
  }
  for (const span of lattice.spans)
    for (const distance of [span.start, span.end])
      for (const side of [-1, 1])
        entranceCouplers.push(local(distance, side * (half + 1.7), -1.2));
  conformPanels(
    'Lattice transverse magnetic ribs',
    [track.width, beamDepth - 0.06, 1.15],
    underframe,
    latticeRibs,
  );
  conformPanels(
    'Recessed transverse rib couplers',
    [1.16, 0.65, 0.15],
    amber,
    ribCouplings,
  );
  conformPanels(
    'Rib lower flanges',
    [track.width, 0.16, 1.46],
    titanium,
    ribFlanges,
  );
  conformPanels('Runner socket locks', [2.36, 0.27, 0.32], amber, locks);
  conformPanels(
    'Lattice runner attachment saddles',
    [4.15, 1.66, 2.06],
    titanium,
    runnerSaddles,
  );
  conformPanels(
    'Violet induction hardware enclosures',
    [2.4, 0.24, 2.6],
    cavity,
    inductionCases,
  );
  conformPanels(
    'Violet induction coil lenses',
    [1.72, 0.055, 1.8],
    violet,
    inductionLenses,
  );
  conformPanels(
    'Lattice entry load couplers',
    [3.4, 1.7, 4.8],
    underframe,
    entranceCouplers,
  );
  for (const side of [-1, 1])
    for (const x of [3.93, 5.67, 11.72])
      addNeon(
        'Cyan induction runner edge',
        maskedSweepGeometry(
          track,
          boxProfile(side * x * slotScale, -0.115, 0.09, 0.16),
          lattice,
          true,
        ),
        cyan,
      );
  group.userData.openSpans = lattice.spans.map((span) => ({ ...span }));
  group.userData.surfaceCoverage = renderer
    ? (distance, lateral) =>
        Math.min(
          lattice.surfaceCoverage(distance, lateral),
          movingLattice.coverage(distance, lateral),
        )
    : lattice.surfaceCoverage;
  group.userData.surfaceStep = lattice.step;
  group.userData.neonSections = neonSections;
  const guards = addNeon(
    'Orbital U containment frames / outward-canted alloy',
    structure.guards,
    material({ color: 0xc5cbcc, roughness: 0.71, metalness: 0.28 }),
    16,
    true,
  );
  guards.material.vertexColors = true;
  const lenses = addNeon(
    'Inset U containment emitter faces',
    structure.lenses,
    material({
      color: cyan.color,
      emissive: cyan.emissive,
      emissiveIntensity: cyan.emissiveIntensity,
      roughness: 0.48,
    }),
    16,
    true,
  );
  bindContainmentLens(lenses.material);

  const containmentFeet = [],
    reflectors = [],
    sockets = [],
    shoulderLids = [],
    lidInsets = [],
    lidHandles = [],
    ventRecesses = [],
    ventSlats = [],
    flankPlates = [],
    flankRecesses = [],
    flankLocks = [],
    upperTrusses = orbitalTrusses(track, beam),
    keelCrossheads = [],
    undersideJoints = [],
    curbIntervals = [],
    lampBodies = [],
    lampFaces = [],
    directionArrows = [];
  const bays = containmentBays(track);
  for (const [bay, s] of bays.entries()) {
    for (const side of [-1, 1]) {
      for (const end of [-1, 1])
        containmentFeet.push(
          local(s + end * foot, side * (half + 0.845), 0.17),
        );
      // Stagger insulated socket covers and index lights in groups of three.
      sockets.push(local(s - foot, side * (half + 0.935), 0.87));
      if (bay % 3 === 0)
        reflectors.push(local(s - foot, side * (half + 0.935), 1.32));
      if (bay % 2 === 0) {
        shoulderLids.push(local(s + 5, side * (half + 2.3), 0.037));
        lidInsets.push(local(s + 5, side * (half + 2.3), 0.072));
        lidHandles.push(local(s + 5, side * (half + 2.3), 0.095, 0.8));
      }
      if (bay % 4 === 0) {
        ventRecesses.push(local(s + 9, side * (half + 2.18), 0.048));
        for (let blade = -2; blade <= 2; blade += 1)
          ventSlats.push(
            local(s + 9, side * (half + 2.18), 0.079, blade * 0.39),
          );
        flankRecesses.push(local(s + 4, side * (half + 3.47), -0.74));
        flankPlates.push(local(s + 4, side * (half + 3.52), -0.74));
        for (const z of [-1.95, 1.95])
          flankLocks.push(local(s + 4, side * (half + 3.6), -0.74, z));
      }
      if (bay % 3 === 0 && Math.abs(track.sample(s).curvature) > 0.003)
        curbIntervals.push(local(s + 1.5, side * (half + 0.34), 0.44));
    }
  }
  for (let s = 0; s < Math.round(track.length); s += 30) {
    if (
      lattice.spanAt(s) ||
      track.isGap(s) ||
      track.isGap(s - 0.6) ||
      track.isGap(s + 0.6)
    )
      continue;
    keelCrossheads.push(local(s, 0, -7.4));
    undersideJoints.push(local(s, 0, -7.16));
  }
  for (const [index, fixtureDistance] of bays.entries()) {
    if (index % 5 !== 0) continue;
    const side = index % 2 ? -1 : 1;
    const frame = track.sample(fixtureDistance);
    lampBodies.push(local(fixtureDistance, side * (half + 1.62), 4.8));
    lampFaces.push(local(fixtureDistance, side * (half + 1.2), 4.75));
    practicalFixtures.push({
      distance: fixtureDistance,
      position: framePoint(frame, side * (half + 1.2), 4.75),
      target: framePoint(frame, side * (half - 8), 0.4),
      intensity: 180,
      color: 0xffd5a6,
    });
    if (index % 2 === 0)
      directionArrows.push(local(fixtureDistance, side * (half + 2.2), 0.125));
  }
  instances(
    'Containment frame mounting cassettes',
    new THREE.BoxGeometry(1.09, 0.57, 1.48),
    dark,
    containmentFeet,
  );
  instances(
    'Containment insulated cable glands',
    new THREE.BoxGeometry(0.93, 1.12, 1.02),
    underframe,
    sockets,
  );
  instances(
    'Containment frame amber locator tabs',
    new THREE.BoxGeometry(0.97, 0.19, 1.06),
    optics,
    reflectors,
  );
  conformPanels(
    'Removable shoulder panel frames',
    [1.45, 0.057, 3.3],
    dark,
    shoulderLids,
  );
  conformPanels(
    'Brushed shoulder access lids',
    [1.29, 0.02, 3.13],
    titanium,
    lidInsets,
  );
  conformPanels('Flush access latch', [0.45, 0.028, 0.12], cavity, lidHandles);
  conformPanels(
    'Recessed service ventilation pockets',
    [1.67, 0.055, 2.38],
    cavity,
    ventRecesses,
  );
  conformPanels(
    'Shielded ventilation blades',
    [1.47, 0.025, 0.14],
    titanium,
    ventSlats,
  );
  instances(
    'Side access dark seals',
    new THREE.BoxGeometry(0.055, 1.08, 4.4),
    cavity,
    flankRecesses,
  );
  instances(
    'External ivory side panels',
    new THREE.BoxGeometry(0.04, 0.9, 4.2),
    ivory,
    flankPlates,
  );
  instances(
    'Panel captive lock bars',
    new THREE.BoxGeometry(0.032, 0.45, 0.07),
    dark,
    flankLocks,
  );
  instances(
    'Exposed triangulated underside frame',
    new THREE.BoxGeometry(1, 1, 1),
    underframe,
    upperTrusses,
    true,
  );
  instances(
    'Load-bearing transverse keel ribs',
    new THREE.BoxGeometry(20.7, 0.45, 1.15),
    dark,
    keelCrossheads,
    true,
  );
  instances(
    'Underside module breaks',
    new THREE.BoxGeometry(17.6, 0.035, 0.12),
    cavity,
    undersideJoints,
  );
  conformPanels(
    'Corner curb vermilion intervals',
    [0.42, 0.019, 2.4],
    vermilion,
    curbIntervals,
  );
  instances(
    'Containment-integrated practical light housings',
    new THREE.BoxGeometry(0.8, 0.42, 1.8),
    ivory,
    lampBodies,
  );
  instances(
    'Containment-integrated warm optics',
    new THREE.BoxGeometry(0.035, 0.24, 1.45),
    optics,
    lampFaces,
  );
  const arrowGeometry = new THREE.BufferGeometry();
  arrowGeometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [-0.48, 0, -0.75, 0, 0, 0.85, 0.48, 0, -0.75],
      3,
    ),
  );
  arrowGeometry.computeVertexNormals();
  instances(
    'Service shoulder travel arrows',
    arrowGeometry,
    amber,
    directionArrows,
  );

  const signPositions = [],
    signUvs = [],
    signIndices = [];
  const atlas = texture(orbitalSignsTexture(track.sections));
  const signMaterial = material({
    color: 0xffffff,
    map: atlas,
    roughness: 0.62,
    metalness: 0.12,
    emissive: 0xc6d7df,
    emissiveMap: atlas,
    emissiveIntensity: 0.56,
  });
  const portals = orbitalPortals(track);
  for (const { distance, preview } of portals) {
    const frame = track.sample(distance);
    const sectionIndex = Math.max(
      0,
      track.sections.findIndex(
        (section) => preview >= section.start && preview < section.end,
      ),
    );
    const vertexOffset = signPositions.length / 3;
    for (const [x, y, u, v] of [
      [12, 18.1, 0, 0],
      [-12, 18.1, 1, 0],
      [12, 22.46, 0, 1],
      [-12, 22.46, 1, 1],
    ]) {
      const point = framePoint(frame, x, y, -1.43);
      signPositions.push(point.x, point.y, point.z);
      signUvs.push(u, 1 - (sectionIndex + 1 - v) / track.sections.length);
    }
    signIndices.push(
      vertexOffset,
      vertexOffset + 1,
      vertexOffset + 2,
      vertexOffset + 1,
      vertexOffset + 3,
      vertexOffset + 2,
    );
  }
  const portalFinishes = {
    dark,
    underframe,
    portalFinish,
    portalHardware,
    titanium,
    ivory,
  };
  for (const part of portalBatches(track, beam)) {
    instances(
      part.name,
      part.geometry,
      portalFinishes[part.finish],
      part.entries,
      part.cast,
    );
  }
  const signGeometry = new THREE.BufferGeometry();
  signGeometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(signPositions, 3),
  );
  signGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(signUvs, 2));
  signGeometry.setIndex(signIndices);
  signGeometry.computeVertexNormals();
  add('Authored section advisories', signGeometry, signMaterial);

  // Advance advisories announce demands before turn-in. These are physical
  // shoulder boards and edge-only paint, never an ideal racing-line overlay.
  const guidance = orbitalGuidance(track);
  const guidanceMap = texture(orbitalGuidanceTexture());
  const guidanceMaterial = material({
    color: 0xffffff,
    map: guidanceMap,
    roughness: 0.9,
    metalness: 0,
    emissive: 0x9f7543,
    emissiveMap: guidanceMap,
    emissiveIntensity: 0.065,
  });
  const guidancePositions = [],
    guidanceUvs = [],
    guidanceIndices = [],
    brakingMarks = [];
  for (const board of guidance) {
    const frame = track.sample(board.distance);
    const { lateral } = board;
    const offset = guidancePositions.length / 3;
    for (const [x, y, u, v] of [
      [board.width / 2, -board.height / 2, 0, 0],
      [-board.width / 2, -board.height / 2, 1, 0],
      [board.width / 2, board.height / 2, 0, 1],
      [-board.width / 2, board.height / 2, 1, 1],
    ]) {
      const point = framePoint(frame, lateral + x, board.up + y, -0.19);
      guidancePositions.push(point.x, point.y, point.z);
      guidanceUvs.push(u, 1 - (board.row + 1 - v) / 4);
    }
    guidanceIndices.push(
      offset,
      offset + 1,
      offset + 2,
      offset + 1,
      offset + 3,
      offset + 2,
    );
  }
  for (const [distance, count] of [
    [7500, 3],
    [7580, 2],
    [7660, 1],
  ]) {
    for (const side of [-1, 1])
      for (let index = 0; index < count; index += 1)
        brakingMarks.push(
          local(distance + index * 3, side * (half - 2.1), 0.064),
        );
  }
  conformPanels(
    'Three two one / edge-only braking paint',
    [2.6, 0.017, 0.58],
    amber,
    brakingMarks,
  );
  const guidanceGeometry = new THREE.BufferGeometry();
  guidanceGeometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(guidancePositions, 3),
  );
  guidanceGeometry.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute(guidanceUvs, 2),
  );
  guidanceGeometry.setIndex(guidanceIndices);
  guidanceGeometry.computeVertexNormals();
  add(
    'Advance braking and transition guidance',
    guidanceGeometry,
    guidanceMaterial,
  );
  group.userData.guidance = guidance;

  const practicalLights = Array.from({ length: 3 }, () => {
    const light = new THREE.SpotLight(0xffd5a6, 0, 52, 0.94, 0.78, 1.8);
    light.castShadow = false;
    group.add(light, light.target);
    return light;
  });
  const lightAssignments = Array(practicalLights.length).fill(-1);
  group.userData.update = (distance) => {
    const selection = selectPracticalFixtures(
      practicalFixtures,
      track.length,
      distance,
      18,
    );
    const selectedIndices = new Set(selection.map(({ index }) => index));
    const claimed = new Set();
    for (const { index, fixture, weight } of selection) {
      let slot = lightAssignments.indexOf(index);
      if (slot < 0)
        slot = lightAssignments.findIndex(
          (assigned, candidate) =>
            !selectedIndices.has(assigned) && !claimed.has(candidate),
        );
      claimed.add(slot);
      const light = practicalLights[slot];
      if (lightAssignments[slot] !== index) {
        light.intensity = 0;
        light.position.copy(fixture.position);
        light.target.position.copy(fixture.target);
        lightAssignments[slot] = index;
      }
      light.intensity = fixture.intensity * weight;
    }
  };
  group.userData.update(0);
  group.userData.practicalFixtures = practicalFixtures;
  group.userData.structuralSegments = structuralSegments;
  group.userData.portalDistances = portals.map(({ distance }) => distance);
  group.userData.engineeringEnvelope = {
    lateral: half + 9,
    below: 11.5,
    above: 22.6,
  };
  let disposed = false;
  group.userData.dispose = () => {
    if (disposed) return;
    disposed = true;
    deckFinish.dispose();
    for (const mesh of group.children) if (mesh.isInstancedMesh) mesh.dispose();
    for (const geometry of geometries) geometry.dispose();
    for (const surface of materials) surface.dispose();
    for (const map of textures) map.dispose();
    for (const light of practicalLights) light.dispose();
    geometries.clear();
    materials.clear();
    textures.clear();
  };
  return group;
}
