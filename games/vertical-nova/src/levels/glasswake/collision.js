import * as T from 'three';
import { collectProductionSolids } from '../../physics/production-solids.js';
import { declareCollisionSolid } from '../../physics/solid-metadata.js';
import { getCometTerrain } from './environment/nucleus.js';
import { buildGlasswakeRoad } from './track/production.js';

// Include the entire recoverable flight and some room for off-axis misses.
// Reuse these boxes when trimming the nucleus and collecting the bridge.
function transferBounds(track) {
  return track.jumps.map(({ takeoff, landingEnd }) => {
    const bounds = new T.Box3();
    for (let s = takeoff - 70; s <= landingEnd + 50; s += 5)
      bounds.expandByPoint(track.sample(s).position);
    bounds.min.add(new T.Vector3(-96, -160, -96));
    bounds.max.add(new T.Vector3(96, 55, 96));
    return bounds;
  });
}

// Keep the exact original vertices and winding. Skip the back of the comet
// before allocating JS vertices and collision triangles for the shared builder.
function cliffFaces(geometry, corridors) {
  const { position } = geometry.attributes;
  const index = geometry.index.array;
  const remap = new Int32Array(position.count).fill(-1);
  const points = [],
    indices = [];
  const box = new T.Box3(),
    v = new T.Vector3();
  for (let i = 0; i < index.length; i += 3) {
    box.makeEmpty();
    for (let j = i; j < i + 3; j++)
      box.expandByPoint(v.fromBufferAttribute(position, index[j]));
    if (!corridors.some((bounds) => bounds.intersectsBox(box))) continue;
    for (let j = i; j < i + 3; j++) {
      const id = index[j];
      if (remap[id] === -1) {
        remap[id] = points.length / 3;
        points.push(position.getX(id), position.getY(id), position.getZ(id));
      }
      indices.push(remap[id]);
    }
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  out.setIndex(indices);
  return out;
}

export function createGlasswakeCollisionWorld({ track }) {
  const terrain = getCometTerrain(track);
  const road = buildGlasswakeRoad(track, { collisionOnly: true });
  const source = terrain.geometry;
  try {
    road.anchorToTerrain(terrain);
    const corridors = transferBounds(track);
    terrain.geometry = cliffFaces(source, corridors);
    declareCollisionSolid(terrain, { id: 'nucleus', kind: 'structure' });
    road.group.add(terrain);
    return collectProductionSolids({
      track,
      id: 'glasswake-expedition-solids',
      geometryId: 'glasswake-spans-v1',
      fullDeck: true,
      corridors,
      road,
    });
  } finally {
    terrain.material.dispose();
    if (terrain.geometry !== source) terrain.geometry.dispose();
    source.dispose();
  }
}
