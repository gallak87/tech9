import * as T from 'three';
import { collectProductionSolids } from '../../physics/production-solids.js';
import { createCalderaTerrainGeometry } from './environment/geometry.js';
import { createCindercoilRoad } from './track/production.js';

// The vent has a straight receiver followed by a rising hook. Include the
// first bend and the ground below the whole crossing for boosted misses.
function flightCorridor(track) {
  const { takeoff } = track.jumps[0];
  const bounds = new T.Box3();
  for (let s = takeoff - 80; s <= takeoff + 950; s += 5)
    bounds.expandByPoint(track.sample(s).position);
  bounds.min.add(new T.Vector3(-75, -250, -75));
  bounds.max.add(new T.Vector3(75, 80, 75));
  return bounds;
}

// Retain the exact triangles under the flight path without sending the
// entire mountain range through the rigid-body mesh builder.
function terrainFaces(track, corridor) {
  const geometry = createCalderaTerrainGeometry(track);
  const { position } = geometry.attributes;
  const index = geometry.index.array;
  const box = new T.Box3(),
    v = new T.Vector3();
  const faces = [];
  for (let i = 0; i < index.length; i += 3) {
    box.makeEmpty();
    for (let j = i; j < i + 3; j++)
      box.expandByPoint(v.fromBufferAttribute(position, index[j]));
    if (!box.intersectsBox(corridor)) continue;
    faces.push({
      id: 'vent-basalt',
      kind: 'terrain',
      points: [0, 1, 2].map((n) =>
        v.fromBufferAttribute(position, index[i + n]).toArray(),
      ),
    });
  }
  geometry.dispose();
  return faces;
}

export function createCindercoilCollisionWorld({ track }) {
  const corridor = flightCorridor(track);
  return collectProductionSolids({
    track,
    id: 'cindercoil-vent-solids',
    geometryId: 'kiln-viaduct-v3',
    fullDeck: true,
    corridors: [corridor],
    additionalTriangles: terrainFaces(track, corridor),
    road: createCindercoilRoad({ track, collisionOnly: true }),
    select(mesh) {
      if (mesh.userData.drivingSurface) return { kind: 'deck' };
      if (/curb|continuous edge cap/.test(mesh.name))
        return { kind: 'rail', roadBoundary: true };
      if (
        /upper wall masses|wall caps|wall replacement ends|wall cantilever brackets/.test(
          mesh.name,
        )
      )
        return { kind: 'structure', roadBoundary: true };
      return { kind: 'structure' };
    },
  });
}
