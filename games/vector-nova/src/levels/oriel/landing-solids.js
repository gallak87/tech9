import * as T from 'three';
import field from '../../../assets/levels/oriel/blender/ground/height-field.json' with { type: 'json' };
import { indexedTriangles } from '../../physics/collision-world.js';
import { landingZoneEnd } from '../../physics/landing-zone.js';
import { ORIEL_FLIGHT_RULES } from './runtime.js';
import { HABITAT, shellPoint } from './environment/habitat.js';
import { visitOrielSupports } from './environment/structure.js';

// Leave another miss-width of drift and allow 200 m/s (above stock boost)
// through recovery. The district bake uses the same range as the live road.
export function orielLandingSpan(track, jump) {
  return {
    start: jump.takeoff - 70,
    end: landingZoneEnd(track, jump) + ORIEL_FLIGHT_RULES.missBeyond,
    coast: 200 * jump.recoveryDelay,
    margin: 2 * ORIEL_FLIGHT_RULES.missLateral,
  };
}

// A miss falls radially outward toward the cylinder wall. Cover the
// boosted runout and keep colliding while the recovery timer is ticking.
export function orielLandingCorridors(track) {
  return track.jumps.map((jump) => {
    const bounds = new T.Box3();
    const include = (p) => {
      bounds.expandByPoint(p);
      bounds.expandByPoint(
        shellPoint(Math.atan2(p.x, HABITAT.centerY - p.y), p.z),
      );
    };
    const { start, end, coast, margin } = orielLandingSpan(track, jump);
    for (let s = start; s < end; s += 10) include(track.sample(s).position);
    const { position, tangent } = track.sample(end);
    include(position);
    include(position.clone().addScaledVector(tangent, coast));
    return bounds.expandByScalar(margin);
  });
}

// Use the exported Blender grid, including its cell diagonal. A radial
// height query alone would leave gaps between the curved and faceted skins.
export function orielLandingTerrain(corridors) {
  const triangles = [];
  const bounds = new T.Box3();
  let previous;
  for (const [j, z] of field.zCoordinates.entries()) {
    const row = field.thetaCoordinates.map((angle, i) =>
      shellPoint(angle, z, field.heights[j][i]),
    );
    if (previous) {
      for (let i = 0; i < field.thetaSegments; i++) {
        const corners = [previous[i], previous[i + 1], row[i], row[i + 1]];
        bounds.setFromPoints(corners);
        if (!corridors.some((box) => box.intersectsBox(bounds))) continue;
        const [a, b, c, d] = corners.map((point) =>
          point.toArray().map(Math.fround),
        );
        triangles.push(
          { id: 'oriel-ground', kind: 'terrain', points: [a, c, b] },
          { id: 'oriel-ground', kind: 'terrain', points: [b, c, d] },
        );
      }
    }
    previous = row;
  }
  return triangles;
}

export function orielLandingSolids(track, corridors) {
  const triangles = orielLandingTerrain(corridors);
  visitOrielSupports(track, (geometry, id) => {
    geometry.computeBoundingBox();
    if (!corridors.some((box) => box.intersectsBox(geometry.boundingBox)))
      return;
    const faces = indexedTriangles(
      geometry.attributes.position.array,
      geometry.index.array,
      { id, kind: 'structure' },
    );
    for (const face of faces) triangles.push(face);
  });
  return triangles;
}
