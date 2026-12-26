import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { mock } from 'node:test';
import * as T from 'three';
import { mockLevelModelFetch } from './level-model-files.mjs';
import { createOrielTrack } from '../src/levels/oriel/track/model.js';
import { createOrielEnvironment } from '../src/levels/oriel/environment/index.js';
import {
  orielLandingCorridors,
  orielLandingSpan,
} from '../src/levels/oriel/landing-solids.js';

// World bounds include whole towns far below the high Sunline span.
// Limit each district to the receiving frame used by flightFailure, with
// room for a second miss width and the full unsupported recovery interval.
function transfers(track) {
  return orielLandingCorridors(track).map((world, i) => {
    const jump = track.jumps[i];
    const { position, quaternion } = track.sample(jump.landingStart);
    const inverse = new T.Matrix4()
      .makeRotationFromQuaternion(quaternion)
      .setPosition(position)
      .invert();
    const { start, end, coast, margin } = orielLandingSpan(track, jump);
    const local = new T.Box3(
      new T.Vector3(-margin, -325, start - jump.landingStart),
      new T.Vector3(margin, 120, end + coast - jump.landingStart),
    );
    return { world, local, inverse };
  });
}

const districts = new Map([
  ['gardenCourtFar', 'oriel-garden-court'],
  ['waterfrontFar', 'oriel-waterfront'],
  ['towerFar', 'oriel-tower'],
  ['pavilion', 'oriel-pavilion'],
  ['sunBracket', 'oriel-sunline-gate'],
]);

// Store each authored mass once. Weld only identical local positions across
// face normals, UV seams and material draws. Preserve openings and winding.
function pack(id, { parts, instances }) {
  const vertices = new Map(),
    positions = [],
    indices = [];
  for (const geometry of parts) {
    const p = geometry.attributes.position;
    for (const i of geometry.index.array) {
      const xyz = [p.getX(i), p.getY(i), p.getZ(i)],
        key = xyz.join();
      if (!vertices.has(key)) {
        vertices.set(key, positions.length / 3);
        positions.push(...xyz);
      }
      indices.push(vertices.get(key));
    }
  }
  if (vertices.size > 65536)
    throw new Error('District exceeds 16-bit index range');
  return {
    id,
    positions: Buffer.from(new Float32Array(positions).buffer).toString(
      'base64',
    ),
    indices: Buffer.from(new Uint16Array(indices).buffer).toString('base64'),
    matrices: [...instances.values()],
  };
}

export function extractOrielDistricts(track, group) {
  const corridors = transfers(track),
    blocks = new Map();
  group.updateWorldMatrix(true, true);
  // Traverse both LOD branches to include the canonical low-detail shell
  // fitted at each near block. Exclude decorative gate relief.
  group.traverse((mesh) => {
    if (!mesh.isInstancedMesh) return;
    const category = /^Oriel \/ (\w+) civic streets$/.exec(mesh.name)?.[1];
    const id = districts.get(category);
    if (!id || mesh.material.name.includes('carved Sunline capitals')) return;
    if (!blocks.has(id))
      blocks.set(id, { parts: new Set(), instances: new Map() });
    const { parts, instances } = blocks.get(id);
    const g = mesh.geometry;
    parts.add(g);
    if (!g.boundingBox) g.computeBoundingBox();
    for (let i = 0; i < mesh.count; i++) {
      const m = new T.Matrix4();
      mesh.getMatrixAt(i, m);
      m.premultiply(mesh.matrixWorld);
      const bounds = g.boundingBox.clone().applyMatrix4(m);
      if (
        corridors.some(
          ({ world, local, inverse }) =>
            world.intersectsBox(bounds) &&
            local.intersectsBox(
              g.boundingBox
                .clone()
                .applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, m)),
            ),
        )
      )
        instances.set(m.elements.join(), m.toArray());
    }
  });
  const kit = {
    geometryVersion: track.geometryVersion,
    blocks: [...blocks]
      .filter(([, block]) => block.instances.size)
      .map(([id, block]) => pack(id, block)),
  };
  return {
    ...kit,
    fingerprint: createHash('sha256').update(JSON.stringify(kit)).digest('hex'),
  };
}

if (resolve(process.argv[1] ?? '') === import.meta.filename) {
  const track = createOrielTrack();
  mockLevelModelFetch({ mock });
  mock.method(
    T.TextureLoader.prototype,
    'loadAsync',
    async () => new T.Texture(),
  );
  let scene;
  try {
    scene = await createOrielEnvironment({ track });
    const kit = extractOrielDistricts(track, scene.group);
    await writeFile(
      new URL('../src/levels/oriel/district-solids.json', import.meta.url),
      JSON.stringify(kit, null, 2) + '\n',
    );
    for (const block of kit.blocks)
      console.log(block.id, block.matrices.length, 'instances');
  } finally {
    scene?.dispose();
    mock.restoreAll();
  }
}
