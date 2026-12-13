import * as T from 'three';
import {
  createCollisionWorld,
  indexedTriangles,
} from '../../physics/collision-world.js';
import { createColossusRoad } from './track/road.js';
import { createColossusEnvironment } from './environment/index.js';
import { buildQuarrySurface } from './environment/quarry.js';
import { COLOSSUS_FLIGHT_RULES } from './runtime.js';
import { DEFAULT_FLIGHT_RULES } from '../../physics/flight.js';
import { landingZoneEnd } from '../../physics/landing-zone.js';

const worlds = new WeakMap();
const STRUCTURE_VERSION = 'jump-machinery-quarry-v2';

// A missed hull coasts past the receiving road while the recovery clock
// runs. Follow the launch heading even where the road itself turns away.
function collectQuarry(track, triangles, targets) {
  // Leave room for boosted forward travel and a 75 m/s lateral deflection.
  const coast = 220 * DEFAULT_FLIGHT_RULES.recoveryDelay;
  const width =
    COLOSSUS_FLIGHT_RULES.missLateral + 75 * DEFAULT_FLIGHT_RULES.recoveryDelay;
  const spans = track.jumps.map((jump) => {
    const origin = track.sample(jump.takeoff).position;
    const axis = track
      .sample(jump.landingStart)
      .tangent.clone()
      .setY(0)
      .normalize();
    const end =
      landingZoneEnd(track, jump) -
      jump.takeoff +
      COLOSSUS_FLIGHT_RULES.missBeyond +
      coast;
    return { origin, axis, end };
  });
  const { terrainTriangles: points } = buildQuarrySurface(
    track,
    (x, z, radius) =>
      spans.some(({ origin, axis, end }) => {
        const dx = x - origin.x,
          dz = z - origin.z;
        const along = axis.x * dx + axis.z * dz;
        return (
          along >= -100 - radius &&
          along <= end + radius &&
          Math.abs(dx * axis.z - dz * axis.x) <= width + radius
        );
      }),
  );
  const id = 'colossus-quarry',
    kind = 'terrain';
  const bounds = new T.Box3().setFromArray(points);
  const point = (offset) => [
    points[offset],
    points[offset + 1],
    points[offset + 2],
  ];
  for (let i = 0; i < points.length; i += 9) {
    triangles.push({
      id,
      kind,
      points: [point(i), point(i + 3), point(i + 6)],
    });
  }
  targets.push(
    Object.freeze({
      id,
      kind,
      name: 'Colossus / excavated mountain shoulder',
      jumps: track.jumps.map(({ id }) => id),
      min: bounds.min.toArray(),
      max: bounds.max.toArray(),
      triangles: points.length / 9,
    }),
  );
}

// Only the launch/receiving neighbourhoods need scenery contacts. These bounds
// select existing authored solids; they never become invisible collision walls.
function jumpNeighbourhoods(track) {
  return track.jumps.map((jump) => {
    const bounds = new T.Box3();
    for (let s = jump.takeoff - 100; s <= jump.landingEnd + 100; s += 8)
      bounds.expandByPoint(track.sample(s).position);
    bounds.min.add(new T.Vector3(-180, -140, -180));
    bounds.max.add(new T.Vector3(180, 160, 180));
    return { id: jump.id, bounds };
  });
}

export function createColossusCollisionWorld({ track }) {
  if (worlds.has(track)) return worlds.get(track);
  const triangles = [],
    targets = [],
    neighbourhoods = jumpNeighbourhoods(track);
  const road = createColossusRoad({
    track,
    shape: true,
    collectSolid({ name, geometry, ...info }) {
      triangles.push(
        ...indexedTriangles(
          geometry.attributes.position.array,
          geometry.index.array,
          { id: name, ...info },
          undefined,
          geometry.attributes.roadCoord,
        ),
      );
    },
  });
  road.dispose();
  const scenery = createColossusEnvironment({
    track,
    shape: true,
    collisionOnly: true,
    collectSolid({ name, geometry, matrix, boxSize }) {
      // Tiny fittings and paint do not warrant a separate broad-phase body.
      // Large shells remain exact triangle shells, retaining openings and bevels.
      geometry.computeBoundingBox();
      const local = geometry.boundingBox,
        dimensions = local
          .getSize(new T.Vector3())
          .toArray()
          .sort((a, b) => b - a);
      const beacon = name === 'Transfer / landing beacon';
      if (!beacon && (dimensions[0] < 16 || dimensions[1] < 6)) return;
      const majorKit =
        /^Worldkit \/ (dieJaw|gantry|serviceTower|counterweightGuide) \/ (shell|cast|dark)$/;
      const exposedSteel = /^Worldkit \/ (dieJaw|gantry) \/ steel$/;
      const majorStructure =
        /load bed|outer casing|carrying flange|receiver|receiving|^District \/|^Dispatch \/|production wing|payload|bearing deck|side wall|cladding|floor|crane runway|main bearing|deep bearing|powerhouse/i;
      if (name.startsWith('Worldkit /')) {
        if (
          !majorKit.test(name) &&
          !exposedSteel.test(name) &&
          name !== 'Worldkit / channelCassette / shell'
        )
          return;
      } else if (
        !beacon &&
        !majorStructure.test(name) &&
        !(
          name === 'machine structure' &&
          dimensions[0] >= 32 &&
          dimensions[1] >= 20
        )
      )
        return;
      const bounds = local.clone();
      if (matrix) bounds.applyMatrix4(matrix);
      const jumps = neighbourhoods.filter((area) =>
        area.bounds.intersectsBox(bounds),
      );
      if (!jumps.length) return;
      // A solid formed box uses its inset core, wholly inside the visible bevel.
      // Swept casings, cast openings and kit shells keep their authored faces.
      const inset = boxSize ? Math.min(0.8, Math.min(...boxSize) * 0.12) : 0,
        proxy = boxSize
          ? new T.BoxGeometry(...boxSize.map((size) => size - 2 * inset))
          : geometry,
        positions = proxy.attributes.position.array,
        indices =
          proxy.index?.array ??
          Array.from({ length: proxy.attributes.position.count }, (_, i) => i),
        id = 'colossus-structure-' + targets.length;
      const source = indexedTriangles(
        positions,
        indices,
        { id, kind: 'structure' },
        matrix,
      );
      if (proxy !== geometry) proxy.dispose();
      triangles.push(...source);
      targets.push(
        Object.freeze({
          id,
          name,
          kind: 'structure',
          jumps: jumps.map((jump) => jump.id),
          min: bounds.min.toArray(),
          max: bounds.max.toArray(),
          triangles: source.length,
        }),
      );
    },
  });
  scenery.dispose();
  collectQuarry(track, triangles, targets);
  const world = createCollisionWorld({
    id: 'colossus-machine-surfaces',
    version: 3,
    geometryId: `${track.geometryVersion}:${STRUCTURE_VERSION}`,
    triangles,
  });
  const owner = Object.freeze({
    ...world,
    targets: Object.freeze(targets),
    dispose() {
      if (worlds.get(track) === owner) worlds.delete(track);
      world.dispose();
    },
  });
  worlds.set(track, owner);
  return owner;
}
