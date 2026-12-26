import * as T from 'three';
import kit from './collision-kit.json' with { type: 'json' };
import {
  createCollisionWorld,
  indexedTriangles,
} from '../../physics/collision-world.js';
import { sweepGeometry } from '../../track/geometry.js';
import { createLandformSurvey } from './environment/terrain.js';
import { buildFossilPlacements } from './environment/placements.js';
import { jumpSupportPlan } from './track/supports.js';
import {
  SAFFRON_SOLIDS,
  roadRuns,
  roadSweepOptions,
  toeProfile,
  receiverProfile,
  deckEndGeometry,
} from './track/solids.js';

const worlds = new WeakMap();
const decode = (encoded, Type) =>
  new Type(
    Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0))
      .buffer,
  );
const modules = Object.fromEntries(
  Object.entries(kit.modules).map(([name, parts]) => [
    name,
    parts.map((part) => ({
      positions: decode(part.positions, Float32Array),
      indices: decode(part.indices, Uint32Array),
    })),
  ]),
);
export function createSaffronCollisionWorld({ track }) {
  if (worlds.has(track)) return worlds.get(track);
  const survey = createLandformSurvey(track);
  const triangles = [];
  function geometry(data, info, matrix) {
    const positions = data.attributes.position.array;
    const indices =
      data.index?.array ??
      Array.from({ length: positions.length / 3 }, (_, i) => i);
    for (const triangle of indexedTriangles(
      positions,
      indices,
      info,
      matrix,
      data.attributes.roadCoord,
    ))
      triangles.push(triangle);
  }
  function sweep(kind, profile, start, end, prefix = 'road') {
    const data = sweepGeometry(
      track,
      profile,
      roadSweepOptions(start, end, kind === 'deck'),
    );
    geometry(data, {
      id: `${prefix}-${start}-${kind}`,
      kind,
      start,
      end,
      ...(kind === 'rail' ? { roadBoundary: true } : {}),
    });
    data.dispose();
  }
  for (const [start, end] of roadRuns(track)) {
    sweep('deck', SAFFRON_SOLIDS.top, start, end);
    sweep('structure', SAFFRON_SOLIDS.underside, start, end);
    const receiver = track.jumps.find((jump) => jump.landingStart === start);
    for (const side of [-1, 1]) {
      sweep('rail', toeProfile(side), start, end);
      // Continue the smooth landing glass along the entire road. The visible
      // vanes, clamps and beacons would catch a hull on their end faces.
      const wall = receiverProfile(side);
      if (receiver) sweep('rail', wall, start, receiver.landingEnd, 'receiver');
      sweep('rail', wall, receiver?.landingEnd ?? start, end, 'guard');
    }
  }
  const ends = deckEndGeometry(track);
  geometry(ends, { id: 'ramp-faces', kind: 'structure' });
  ends.dispose();
  for (const triangle of indexedTriangles(
    survey.meshData.positions,
    survey.meshData.indices,
    {
      id: 'desert',
      kind: 'terrain',
    },
  ))
    triangles.push(triangle);
  const placements = buildFossilPlacements(track, survey);
  const fossilTriangles = [];
  // The first instance of each vertebral family per jump is a load-bearing
  // section of the spine. Beyond these, distant beds are scenery only.
  for (const name of Object.keys(kit.modules)) {
    const entries = placements[name].slice(
      0,
      name.startsWith('vertebra') ? track.jumps.length : 5,
    );
    for (const [i, matrix] of entries.entries())
      for (const part of modules[name])
        fossilTriangles.push(
          ...indexedTriangles(
            part.positions,
            part.indices,
            { id: `${name}-${i}`, kind: 'structure' },
            matrix,
          ),
        );
  }
  // Detailed porous anatomy can exceed the engine's function-argument limit.
  // Append iteratively while preserving the authored triangle order.
  for (const triangle of fossilTriangles) triangles.push(triangle);
  const supports = jumpSupportPlan(track, survey, fossilTriangles);
  const leg = new T.BoxGeometry(1, 1, 1),
    shoe = new T.CylinderGeometry(0.38, 0.7, 1, 6),
    collar = new T.TorusGeometry(0.5, 0.13, 4, 8).rotateX(Math.PI / 2);
  for (const [i, support] of supports)
    for (const [part, data] of [
      ['leg', leg],
      ['shoe', shoe],
      ['collar', collar],
    ])
      geometry(
        data,
        { id: `support-${i}-${part}`, kind: 'structure' },
        support[part],
      );
  leg.dispose();
  shoe.dispose();
  collar.dispose();
  const world = createCollisionWorld({
    id: 'saffron-solids',
    version: 4,
    adoptTriangles: true,
    geometryId: `${track.geometryVersion}:${SAFFRON_SOLIDS.version}:desert204-v5:fossils-${kit.sourceHash}:placements-v4:jump-supports-v3:road-boundaries-v2`,
    triangles,
  });
  const boundsById = new Map();
  for (const triangle of world.triangles) {
    if (!boundsById.has(triangle.id))
      boundsById.set(triangle.id, {
        kind: triangle.kind,
        bounds: new T.Box3(),
      });
    const entry = boundsById.get(triangle.id);
    for (const point of triangle.points)
      entry.bounds.expandByPoint(new T.Vector3(...point));
  }
  const targets = [...boundsById].map(([id, { kind, bounds }]) => ({
    id,
    name: id,
    kind,
    min: bounds.min.toArray(),
    max: bounds.max.toArray(),
  }));
  // The factory cache belongs to the level/track, while core owns disposal.
  const owner = Object.freeze({
    ...world,
    survey,
    supports,
    targets: Object.freeze(targets),
    dispose() {
      if (worlds.get(track) === owner) worlds.delete(track);
      world.dispose();
    },
  });
  worlds.set(track, owner);
  return owner;
}
