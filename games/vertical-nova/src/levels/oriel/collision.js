import { collectProductionSolids } from '../../physics/production-solids.js';
import {
  createCollisionWorld,
  indexedTriangles,
} from '../../physics/collision-world.js';
import ground from '../../../assets/levels/oriel/blender/ground/ground-provenance.json' with { type: 'json' };
import {
  orielLandingCorridors,
  orielLandingSolids,
  orielSunSolids,
} from './landing-solids.js';
import {
  ORIEL_DISTRICT_FINGERPRINT,
  orielDistrictSolids,
} from './district-solids.js';
import { createOrielRoad } from './track/index.js';

export function createOrielCollisionWorld({ track }) {
  const road = createOrielRoad(track);
  const barriers = [];
  const inChallenge = (distance) =>
    track.challenges.some(
      (island) => distance >= island.start - 12 && distance <= island.end + 12,
    );
  road.group.updateWorldMatrix(true, true);
  road.group.traverse((object) => {
    const divider = object.userData.challengeBarrier;
    const parapet = /limestone parapet|parapet cap/i.test(object.name);
    if (!divider && !parapet) return;
    const geometry = object.geometry;
    const faces = indexedTriangles(
      geometry.attributes.position.array,
      geometry.index.array,
      {
        id: divider
          ? 'oriel-civic-chicane-dividers'
          : 'oriel-civic-outer-parapets',
        kind: 'rail',
        roadBoundary: true,
      },
      object.matrixWorld,
      geometry.attributes.roadCoord,
    );
    barriers.push(
      ...faces.filter((face) => divider || inChallenge(face.distance)),
    );
  });
  const corridors = orielLandingCorridors(track);
  const base = collectProductionSolids({
    corridors,
    additionalTriangles: [
      ...orielLandingSolids(track, corridors),
      ...orielDistrictSolids(track),
    ],
    track,
    id: 'oriel-civic-road-solids',
    geometryId: `oriel-v5-sun-and-bearings:${track.challengeVersion}:${ground.hashes['height-field.json']}:${ORIEL_DISTRICT_FINGERPRINT}`,
    fullDeck: true,
    deferSweepIndex: true,
    road,
    uvScale: 1,
    select(object) {
      if (object.userData.drivingSurface) return { kind: 'deck' };
      if (/limestone parapet|parapet cap/i.test(object.name))
        return { kind: 'rail', roadBoundary: true };
      if (
        /load-bearing bed|bridge keel|load arm|receiving beacon|transfer beacon|parapet foundation joint/i.test(
          object.name,
        )
      )
        return { kind: 'structure' };
      return null;
    },
  });
  // Production collection intentionally limits scenery to transfer corridors.
  // The civic dividers and axial sun span the whole lap. Retain their exact
  // rendered faces outside the transfer corridors too.
  const globalSolids = [...barriers, ...orielSunSolids()];
  const world = createCollisionWorld({
    id: base.id,
    version: 4,
    geometryId: base.rulesId,
    triangles: [
      ...base.triangles.filter(
        (face) =>
          !(
            /formed-limestone-parapet|bronze-parapet-cap/.test(face.id) &&
            inChallenge(face.distance)
          ),
      ),
      ...globalSolids,
    ],
  });
  base.dispose();
  const targets = [...base.targets];
  for (const id of new Set(globalSolids.map((triangle) => triangle.id))) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    const faces = globalSolids.filter((triangle) => triangle.id === id);
    for (const face of faces)
      for (const point of face.points)
        for (let axis = 0; axis < 3; axis++) {
          min[axis] = Math.min(min[axis], point[axis]);
          max[axis] = Math.max(max[axis], point[axis]);
        }
    targets.push(
      Object.freeze({ id, name: id, kind: faces[0].kind, min, max }),
    );
  }
  return Object.freeze({ ...world, targets: Object.freeze(targets) });
}
