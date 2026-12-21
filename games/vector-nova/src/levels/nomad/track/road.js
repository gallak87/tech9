import { bindApron, bakeHoldShade } from './apron.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  bakeConvoyWorkLights,
  createIndustrialFinish,
  createConvoyDeckMaterials,
  createConvoyGuardGeometry,
  createConvoyThresholdGeometry,
} from '@worldkit/environment/industrial';
import { sweepGeometry } from '../../../track/geometry.js';
import { sampleCarrierMotion } from '../motion.js';

function shapeMaterials() {
  return {
    steel: new T.MeshStandardMaterial({
      name: 'Nomad / worn load-deck steel plates',
      color: '#87969c',
      roughness: 0.56,
      metalness: 0.1,
    }),
    keel: new T.MeshStandardMaterial({
      color: '#1a2830',
      roughness: 0.76,
      metalness: 0.52,
    }),
    armor: new T.MeshStandardMaterial({
      color: '#a99c83',
      roughness: 0.64,
      metalness: 0.35,
    }),
    amber: new T.MeshStandardMaterial({
      color: '#d89638',
      roughness: 0.66,
      metalness: 0.12,
    }),
    fixture: new T.MeshStandardMaterial({
      color: '#ffda9b',
      emissive: '#ffd291',
      emissiveIntensity: 1.1,
      roughness: 0.42,
    }),
  };
}

// Use the actual swept vertices. Each face has its own hard-normal strip,
// so the first and last columns describe the two outside edges of a profile.
function profilePoint(geometry, row, corner) {
  const { rows, columns } = geometry.userData.sweep;
  const face = Math.min(corner, columns.length - 1);
  const offset = columns.slice(0, face).reduce((sum, n) => sum + n * rows, 0);
  const at =
    offset + row * columns[face] + (corner === face ? 0 : columns[face] - 1);
  return new T.Vector3().fromBufferAttribute(geometry.attributes.position, at);
}

// Join each guard to the keel top and bottom. Close the transverse openings
// at the ends of the carrier, without adding a strip across the flying gap.
function deckReturns(deck, keel, guards, receiver) {
  const { rows } = keel.userData.sweep;
  const positions = [],
    coord = [],
    lights = [],
    indices = [];
  const put = (point, s, h, lit = 0) => {
    positions.push(point.x, point.y, point.z);
    coord.push(s, h);
    lights.push(lit);
  };
  for (const [side, guard] of guards.entries()) {
    for (let row = 0; row < rows; row++) {
      const s = guard.attributes.roadCoord.getX(row * 2);
      const n = lights.length;
      put(profilePoint(keel, row, side ? 3 : 0), s, 0);
      put(profilePoint(guard, row, 5), s, -0.6);
      put(profilePoint(guard, row, 0), s, -0.6);
      put(profilePoint(keel, row, side ? 2 : 1), s, -1.4);
      if (row > 0) {
        for (const j of [n, n + 2])
          indices.push(j - 4, j - 3, j, j, j - 3, j + 1);
      }
    }
  }
  for (const row of [0, rows - 1]) {
    // Match all transverse splits of the retained deck. A single wide cap
    // leaves T-junctions when far-away world coordinates round to float32.
    const columns = deck.userData.sweep.columns[0];
    const bottom = rows * keel.userData.sweep.columns[0];
    for (let i = 0; i < columns; i++) {
      const at = row * columns + i;
      const x = deck.attributes.roadCoord.getY(at);
      const n = lights.length;
      put(
        new T.Vector3().fromBufferAttribute(deck.attributes.position, at),
        x,
        0,
        1,
      );
      put(
        new T.Vector3().fromBufferAttribute(
          keel.attributes.position,
          bottom + at,
        ),
        x,
        -1.4,
        1,
      );
      if (i) indices.push(n - 2, n - 1, n, n, n - 1, n + 1);
    }
    for (const [side, guard] of guards.entries()) {
      const j = lights.length;
      for (const [i, h] of [-0.6, 1.05, 1.35, 1.35, 1.05, -0.6].entries()) {
        put(profilePoint(guard, row, i), i / 5, h);
        if (i > 1) indices.push(j, j + i - 1, j + i);
      }
      put(profilePoint(keel, row, side ? 3 : 0), 1.2, 0);
      put(profilePoint(keel, row, side ? 2 : 1), 1.2, -1.4);
      indices.push(j, j + 5, j + 7, j + 5, j + 6, j + 7);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('roadCoord', new T.Float32BufferAttribute(coord, 2));
  geometry.setAttribute('deckMetric', new T.Float32BufferAttribute(lights, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  if (receiver) {
    const beam = createConvoyThresholdGeometry({
      width: 2 * Math.abs(deck.attributes.roadCoord.getY(0)),
    });
    try {
      beam.applyQuaternion(receiver.quaternion);
      beam.translate(
        receiver.position.x,
        receiver.position.y,
        receiver.position.z,
      );
      return mergeGeometries([geometry, beam]);
    } finally {
      beam.dispose();
      geometry.dispose();
    }
  }
  geometry.computeBoundingSphere();
  return geometry;
}

// Align to the chord of a real rail segment, including the changing width
// of a receiver, instead of continuing on the track centreline tangent.
function guardSocket(guard, s, side) {
  const { start, end, rows } = guard.userData.sweep;
  const row = Math.floor(((s - start) / (end - start)) * (rows - 1));
  const foot = (i) =>
    profilePoint(guard, i, 0).lerp(profilePoint(guard, i, 5), 0.5);
  const a = foot(row),
    b = foot(row + 1);
  const up = profilePoint(guard, row, 1)
    .sub(profilePoint(guard, row, 0))
    .add(profilePoint(guard, row + 1, 1).sub(profilePoint(guard, row + 1, 0)))
    .normalize();
  const center = a.clone().lerp(b, 0.5).addScaledVector(up, 0.6);
  const along = b.sub(a);
  const width = new T.Vector3().crossVectors(up, along).normalize();
  // Allow for the inward sweep of a flared receiver on a steep bank.
  center.addScaledVector(width, side * 0.08);
  const scale = Math.min(1, along.length() / 4);
  along.normalize();
  up.crossVectors(along, width);
  return new T.Matrix4()
    .makeBasis(width, up, along.multiplyScalar(scale))
    .setPosition(center);
}

/** Nominal rigid deck buffers are translated by their owning carrier each frame. */
export function createNomadRoad({
  track,
  shape = false,
  collisionOnly = false,
  view = null,
}) {
  const group = new T.Group();
  group.name = 'Nomad / carrier-owned racing decks';
  const geometries = new Set(),
    instances = [];
  const finish = createIndustrialFinish(
    !shape && !collisionOnly ? view?.renderer : null,
  );
  const detailed = !shape && !collisionOnly;
  const materials = detailed
    ? createConvoyDeckMaterials({ finish })
    : shapeMaterials();
  if (detailed) bindApron(materials.steel);
  const owners = new Map();
  const sockets = detailed
    ? createConvoyGuardGeometry()
    : new T.BoxGeometry(0.35, 0.16, 1.7);
  geometries.add(sockets);
  const owner = (id) => {
    if (!owners.has(id)) {
      const child = new T.Group();
      child.name = `Nomad / ${id} road support`;
      child.userData.motionGroup = id;
      owners.set(id, child);
      group.add(child);
    }
    return owners.get(id);
  };
  const add = (parent, name, geometry, material, info = {}) => {
    geometries.add(geometry);
    const mesh = new T.Mesh(geometry, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.castShadow = !info.drivingSurface;
    mesh.userData = {
      ...info,
      motionGroup: parent.userData.motionGroup,
      nominalMatrixWorld: new T.Matrix4(),
    };
    parent.add(mesh);
    return mesh;
  };
  const variableSweep = (profile, span, kind = 'deck') => {
    const geometry = sweepGeometry(track, profile, span);
    const positions = geometry.attributes.position,
      coords = geometry.attributes.roadCoord;
    const point = new T.Vector3();
    const metric = detailed ? new Float32Array(positions.count) : null;
    for (let index = 0; index < positions.count; index++) {
      // Float32 road coordinates can round a boundary row into the gap,
      // collapsing a wide deck and both guardrails to the default width.
      const s = T.MathUtils.clamp(coords.getX(index), span.start, span.end),
        x = coords.getY(index);
      const frame = track.sample(s);
      const height = point
        .fromBufferAttribute(positions, index)
        .sub(frame.position)
        .dot(frame.up);
      const half = track.halfWidthAt?.(s) ?? track.width / 2;
      const lateral =
        kind === 'edge'
          ? x + Math.sign(x) * (half - track.width / 2)
          : (x * half) / (track.width / 2);
      point
        .copy(frame.position)
        .addScaledVector(frame.right, lateral)
        .addScaledVector(frame.up, height);
      positions.setXYZ(index, point.x, point.y, point.z);
      coords.setY(index, lateral);
      if (metric)
        metric[index] = kind === 'edge' ? height : half - Math.abs(lateral);
    }
    if (metric)
      geometry.setAttribute('deckMetric', new T.BufferAttribute(metric, 1));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  };
  for (const [index, run] of track.roadRuns.entries()) {
    const parent = owner(run.carrierId);
    const half = track.width / 2;
    const span = { start: run.start, end: run.end, step: 4, transverseStep: 4 };
    const deck = add(
      parent,
      `Nomad deck ${index}`,
      variableSweep(
        [
          [-half, 0],
          [half, 0],
        ],
        span,
      ),
      materials.steel,
      { drivingSurface: true, roadSurface: true, collisionKind: 'deck' },
    );
    if (detailed) {
      const carrier = track.carriers.find((c) => c.id === run.carrierId);
      const matrix = new T.Matrix4().compose(
        carrier.origin,
        carrier.quaternion,
        carrier.scale,
      );
      bakeConvoyWorkLights(deck.geometry, matrix, carrier.portalRole);
      bakeHoldShade(deck.geometry, matrix);
    }
    const keel = add(
      parent,
      `Nomad deck keel ${index}`,
      variableSweep(
        [
          [-half, 0],
          [-half, -1.4],
          [half, -1.4],
          [half, 0],
        ],
        span,
      ),
      materials.keel,
      { collisionKind: 'structure' },
    );
    const guards = [],
      matrices = [];
    for (const side of [-1, 1]) {
      const x = side * (half + 0.8);
      const profile = [
        [x - 0.55, -0.6],
        [x - 0.55, 1.05],
        [x - 0.22, 1.35],
        [x + 0.42, 1.35],
        [x + 0.65, 1.05],
        [x + 0.65, -0.6],
      ];
      if (side > 0) profile.reverse();
      const guard = add(
        parent,
        `Nomad ${index} carrier guard ${side}`,
        variableSweep(profile, span, 'edge'),
        materials.armor,
        { collisionKind: 'rail', roadBoundary: true },
      );
      guards.push(guard.geometry);
      if (!detailed)
        add(
          parent,
          `Nomad ${index} inset guidance ${side}`,
          variableSweep(
            [
              [side * (half - 1.35), 0.035],
              [side * (half - 0.65), 0.035],
            ],
            span,
            'edge',
          ),
          materials.amber,
        );
      if (!collisionOnly)
        for (let s = run.start + 12; s < run.end - 10; s += 32) {
          if (detailed) {
            matrices.push(guardSocket(guard.geometry, s, side));
            continue;
          }
          const f = track.sample(s);
          matrices.push(
            new T.Matrix4().compose(
              f.position
                .clone()
                .addScaledVector(
                  f.right,
                  side * ((track.halfWidthAt?.(s) ?? half) + 0.2),
                )
                .addScaledVector(f.up, 1.45),
              f.quaternion,
              new T.Vector3(1, 1, 1),
            ),
          );
        }
    }
    if (detailed)
      add(
        parent,
        `Nomad ${index} guard returns and bulkheads`,
        deckReturns(
          deck.geometry,
          keel.geometry,
          guards,
          index > 0 ? track.sample(run.start) : null,
        ),
        materials.fascia,
      );
    if (!matrices.length) continue;
    const pins = new T.InstancedMesh(
      sockets,
      materials.fixture,
      matrices.length,
    );
    pins.name = 'Nomad / seated amber navigation pins';
    matrices.forEach((matrix, index) => pins.setMatrixAt(index, matrix));
    pins.computeBoundingSphere();
    instances.push(pins);
    parent.add(pins);
  }
  let disposed = false;
  return {
    group,
    finish,
    owners,
    ready: finish.ready,
    update() {
      for (const carrier of track.carriers) {
        const child = owners.get(carrier.id);
        if (child)
          child.position.copy(
            sampleCarrierMotion(carrier, track.presentationTime).translation,
          );
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      group.clear();
      for (const geometry of geometries) geometry.dispose();
      for (const mesh of instances) mesh.dispose();
      for (const material of Object.values(materials)) material.dispose();
      finish.dispose();
    },
  };
}
