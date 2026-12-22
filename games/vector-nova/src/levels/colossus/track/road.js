import * as T from 'three';
import {
  bindWorksDeck,
  createIndustrialFinish,
} from '@worldkit/environment/industrial';
import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';
import { sheetGeometry, rimGeometry } from './surface.js';
import { createColossusPaint } from './presentation.js';

// Encode the spatially broad process footprints once. These are continuous
// across chunk boundaries and leave per-pixel work to the actual steel finish.
function workingCycle(track) {
  const zones = Object.fromEntries(
    track.sections.map((zone) => [zone.id, zone]),
  );
  const smooth = T.MathUtils.smoothstep;
  const stampingLip = track.jumps.find(
    (jump) => jump.id === 'die-transfer',
  ).takeoff;
  const cooling = [];
  for (let d = zones.cooling.start + 85; d < zones.cooling.end - 80; d += 190) {
    const frame = track.sample(d);
    const flow = new T.Vector2(-frame.tangent.y, -frame.right.y);
    if (flow.lengthSq() < 0.0001) flow.set(-1, 0);
    cooling.push({ distance: d, flow: flow.normalize() });
  }
  const light = (x, y) => Math.exp(-(x * x + y * y));
  return (geometry) => {
    const coord = geometry.attributes.roadCoord;
    const values = new Uint8Array(coord.count * 4);
    let station, mill, forge, head, bank, returned, task;
    for (let i = 0; i < coord.count; i++) {
      const d = coord.getX(i),
        x = coord.getY(i),
        side = Math.abs(x);
      if (d !== station) {
        station = d;
        const zone = (a, b = a) =>
          smooth(d, zones[a].start, zones[a].start + 38) *
          (1 - smooth(d, zones[b].end - 38, zones[b].end));
        // Through the grid seam the rubbed finish runs continuously.
        mill =
          1 -
          smooth(d, zones.screw.end - 38, zones.screw.end) +
          zone('crossfeed', 'auger');
        forge = zone('die', 'press');
        head = smooth(d, zones.crown.start, zones.crown.start + 38);
        bank = zone('cooling');
        returned = zone('return');
        task = 0;
        for (const press of track.presses)
          task = Math.max(
            task,
            light((Math.abs(d - press.distance) - 24) / 20, 0),
          );
      }
      let wash = 0;
      if (bank > 0)
        for (const { distance, flow } of cooling) {
          // Match both cooling banks and drain down the real sheet gradient.
          const along = (d - distance) * flow.x + x * flow.y;
          const across = x * flow.x - (d - distance) * flow.y;
          wash = Math.max(
            wash,
            light(along / 46, across / 28),
            0.65 *
              light((along - 43) / 68, across / (8 + 9 * smooth(along, 0, 90))),
          );
        }
      const margin = smooth(side, 14, 33);
      const polish =
        (1 - margin) *
        (0.39 + 0.5 * mill + 0.19 * returned + 0.16 * head - 0.13 * forge);
      const oxide =
        0.05 + margin * (0.34 + 0.38 * forge + 0.19 * mill) + 0.1 * forge;
      // The hearth and die cast a low amber wash onto the near shoulder.
      // Bake it with the existing work light, clear of the induction plate.
      const glow = forge * light((d - stampingLip + 56) / 115, (x - 31) / 13);
      const spill =
        task * light((side - 22) / 13, 0) + wash * 0.28 * margin + glow;
      values[i * 4] = Math.round(polish * 255);
      values[i * 4 + 1] = Math.round(oxide * 255);
      values[i * 4 + 2] = Math.round(wash * bank * 255);
      values[i * 4 + 3] = Math.round(Math.min(1, spill) * 255);
    }
    geometry.setAttribute(
      'processFinish',
      new T.Uint8BufferAttribute(values, 4, true),
    );
  };
}

// The folded rim uses a separate, continuous coordinate measured around its
// shaped cross-section. Its geometry and collision keep the original profile.
function fitRim(geometry, start, end) {
  const count = geometry.attributes.position.count;
  const coords = new Float32Array(count * 2);
  const section = [
    0,
    Math.hypot(0.8, 1.25),
    Math.hypot(0.8, 1.25) + 1.4,
    Math.hypot(0.8, 1.25) + 5.45,
  ];
  for (let i = 0; i < count; i++) {
    coords[i * 2] = T.MathUtils.lerp(
      start,
      end,
      Math.floor(i / 4) / (count / 4 - 1),
    );
    coords[i * 2 + 1] = section[i % 4];
  }
  geometry.setAttribute('roadCoord', new T.BufferAttribute(coords, 2));
}

export function createColossusRoad({
  track,
  shape = false,
  collectSolid = null,
  view = null,
}) {
  const group = new T.Group();
  group.name = 'Colossus / continuous machine working surfaces';
  const geometries = new Set(),
    materials = new Set();
  const finish = createIndustrialFinish(
    !shape && !collectSolid ? view?.renderer : null,
    { maxAnisotropy: 4 },
  );
  const steel = new T.MeshStandardMaterial({
    name: 'Colossus / process-finished working-channel steel',
    color: shape ? '#a0a7ac' : '#92969a',
    roughness: shape ? 0.68 : 0.57,
    metalness: shape ? 0.1 : 0.58,
  });
  const bake = !shape && !collectSolid ? workingCycle(track) : null;
  materials.add(steel);
  const dark = new T.MeshStandardMaterial({
    color: '#28363d',
    roughness: 0.75,
    metalness: 0.45,
  });
  materials.add(dark);
  const rim = new T.MeshStandardMaterial({
    color: '#a89e78',
    roughness: 0.435,
    metalness: 0.4,
  });
  if (bake) {
    bindWorksDeck(steel, finish, { halfWidth: track.width / 2 });
    bindWorksDeck(rim, finish, { rim: true });
    // Keep the specular streak off the live arrows on both flat launch beds.
    group.userData.finishDevice = (device, materials) => {
      if (device.type !== 'vector') return;
      materials.case.roughness = 0.66;
      materials.case.metalness = 0.32;
    };
  }
  materials.add(rim);
  const amber = new T.MeshStandardMaterial({
    color: '#e8b04b',
    emissive: '#8b5015',
    emissiveIntensity: 0.25,
    roughness: 0.8,
  });
  materials.add(amber);
  const sides = new Map(),
    batches = [];
  const add = (name, geometry, material, info) => {
    if (bake && material === steel) bake(geometry);
    if (bake && material === rim) fitRim(geometry, info.start, info.end);
    // The top sheets remain individually addressable for paint and pickups.
    // Collision and shape inspection still receive every original chunk.
    if (bake && (info?.kind === 'structure' || info?.kind === 'rail')) {
      if (!sides.has(material)) sides.set(material, []);
      sides.get(material).push({ name, geometry });
      return;
    }
    geometries.add(geometry);
    const mesh = new T.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = info?.kind !== 'deck';
    mesh.receiveShadow = true;
    mesh.userData.drivingSurface = info?.kind === 'deck';
    mesh.userData.roadSurface = info?.kind === 'deck';
    group.add(mesh);
    if (info) collectSolid?.({ name, geometry, ...info });
  };
  for (const [i, run] of track.runs.entries()) {
    for (let start = run.start; start < run.end - 0.01; start += 150) {
      const end = Math.min(run.end, start + 150),
        info = { start: Math.max(0, start), end };
      add(
        'working-sheet-' + i + '-' + start,
        sheetGeometry(track, start, end),
        steel,
        // The nose can touch the next render chunk before the hull centre
        // crosses its seam. Only actual transfer gaps split the deck.
        { kind: 'deck', start: run.start, end: run.end },
      );
      add(
        'channel-backing-' + i + '-' + start,
        sheetGeometry(track, start, end, { lift: -3 }),
        dark,
        { kind: 'structure', ...info },
      );
      const cuts = [
        start,
        end,
        ...track.ejectors
          .flatMap((e) => [e.openingStart, e.openingEnd])
          .filter((s) => s > start && s < end),
      ].sort((a, b) => a - b);
      for (let n = 0; n < cuts.length - 1; n++) {
        const a = cuts[n],
          b = cuts[n + 1],
          mid = (a + b) / 2;
        if (
          track.ejectors.some(
            (e) => mid >= e.openingStart && mid <= e.openingEnd,
          )
        )
          continue;
        for (const side of [-1, 1])
          add(
            'formed-rim-' + side + '-' + a,
            rimGeometry(track, a, b, side),
            rim,
            { kind: 'rail', roadBoundary: true, start: a, end: b },
          );
      }
    }
  }
  // Chunk vertices are already in world space. Use identity instances so
  // beauty and shadow cameras can cull each original 150 m span separately.
  for (const [material, pieces] of sides) {
    const vertices = pieces.reduce(
      (n, p) => n + p.geometry.attributes.position.count,
      0,
    );
    const indices = pieces.reduce((n, p) => n + p.geometry.index.count, 0);
    const batch = new T.BatchedMesh(pieces.length, vertices, indices, material);
    batch.name =
      material === rim
        ? 'Colossus / formed rims'
        : 'Colossus / channel backing';
    batch.sortObjects = false;
    batch.castShadow = batch.receiveShadow = true;
    const names = pieces.map((p) => p.name);
    batch.userData = {
      sourceNames: names,
      geometryNames: names,
      drivingSurface: false,
      roadSurface: false,
    };
    for (const { geometry } of pieces) {
      batch.addInstance(batch.addGeometry(geometry));
      geometry.dispose();
    }
    batch.computeBoundingSphere();
    batches.push(batch);
    group.add(batch);
  }
  sides.clear();
  if (!collectSolid) {
    const paint = createColossusPaint(track);
    for (const jump of track.jumps)
      for (let i = 0; i < 3; i++) {
        const end = jump.takeoff - 12 - i * 20;
        add(
          'launch-lip-warning',
          paint.rectangle(end - 2, end, {
            min: -32,
            max: 32,
            lift: 0.035,
          }),
          amber,
        );
      }
    // Continue the sightline between the two columns as the ship drops
    // below them. Keep the landing target clear through full-width contact.
    for (const jump of track.jumps)
      for (const side of [-1, 1])
        for (const offset of [4, 24, 44, 64]) {
          const start = jump.landingStart + offset;
          const edge = side * 32;
          add(
            'receiver-edge',
            paint.rectangle(start, start + 13, {
              min: edge - 1.7,
              max: edge + 1.7,
              lift: 0.04,
            }),
            amber,
          );
        }
    paint.dispose();
  }
  if (bake) fadeSunShadowEdges(group);
  let disposed = false;
  return {
    group,
    finish,
    ready: finish.ready,
    ownedTextures: finish.ownedTextures,
    setReflection(texture) {
      for (const m of materials) {
        m.envMap = texture;
        m.envMapIntensity = m === steel ? 0.69 : 0.5;
        m.needsUpdate = true;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      finish.dispose();
      batches.forEach((batch) => batch.dispose());
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      group.clear();
    },
  };
}
