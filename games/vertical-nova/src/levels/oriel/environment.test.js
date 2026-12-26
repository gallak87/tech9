import { readModelFile } from '../../../tools/level-model-files.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createOrielTrack } from './track/model.js';
import {
  groundHeight,
  groundGuideVersion,
} from './environment/ground-field.js';
import {
  orielLandingCorridors,
  orielLandingTerrain,
} from './landing-solids.js';
import { loadOrielGround } from './environment/ground-loader.js';
import ground from '../../../assets/levels/oriel/blender/ground/ground-provenance.json' with { type: 'json' };

test('Oriel shell guides and retained ground match the current driving envelope', async () => {
  const track = createOrielTrack();
  const root = new URL(
    '../../../assets/levels/oriel/blender/ground/',
    import.meta.url,
  );
  const guides = await readFile(new URL('route-guides.json', root));
  const hash = (data) => createHash('sha256').update(data).digest('hex');
  assert.equal(hash(guides), ground.guideSHA256);
  const samples = JSON.parse(guides);
  assert.equal(samples.geometryVersion, track.geometryVersion);
  assert.equal(samples.points.length, Math.ceil(track.length / 12));
  for (const [index, point] of samples.points.entries()) {
    const frame = track.sample(index * 12);
    assert.equal(point.s, index * 12);
    for (const key of ['position', 'right', 'up'])
      for (const [axis, coordinate] of frame[key].toArray().entries())
        assert.ok(
          Math.abs(coordinate - point[key][axis]) < 1e-6,
          `Stale ${key} at ${point.s} m`,
        );
  }
  for (const [name, digest] of Object.entries(ground.hashes)) {
    const url = name.endsWith('.glb.gz')
      ? new URL(`../../../public/assets/levels/oriel/${name}`, import.meta.url)
      : new URL(name, root);
    assert.equal(hash(await readFile(url)), digest, name);
  }
});

test('Oriel authored ground and CPU seating share the current route and exported surface', async () => {
  const track = createOrielTrack();
  assert.equal(
    groundGuideVersion,
    track.geometryVersion,
    'regenerate the authored ground after changing its protected route',
  );
  const bytes = await readModelFile(
    new URL(
      '../../../public/assets/levels/oriel/oriel-ground.glb.gz',
      import.meta.url,
    ),
  );
  const kit = await loadOrielGround({
    loadAsset: () =>
      new GLTFLoader().parseAsync(
        bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength,
        ),
        '',
      ),
  });
  try {
    assert.equal(kit.geometries.length, 12);
    // Match every landing face to an actual exported triangle, including
    // the diagonal across each non-planar quad and the sector boundaries.
    const faceKey = (points) =>
      points
        .map((v) => v.join())
        .sort()
        .join('|');
    const missing = new Set(
      orielLandingTerrain(orielLandingCorridors(track)).map(({ points }) =>
        faceKey(points),
      ),
    );
    assert.ok(missing.size > 0);
    for (const geometry of kit.geometries) {
      const p = geometry.attributes.position;
      const vertices = Array.from({ length: p.count }, (_, i) => [
        p.getX(i),
        p.getY(i),
        p.getZ(i),
      ]);
      const index = geometry.index.array;
      for (let i = 0; i < index.length; i += 3)
        missing.delete(
          faceKey([
            vertices[index[i]],
            vertices[index[i + 1]],
            vertices[index[i + 2]],
          ]),
        );
      for (let i = 0; i < p.count; i += 97) {
        const radius = Math.hypot(p.getX(i), p.getY(i) - 1000);
        const angle = Math.atan2(p.getX(i), 1000 - p.getY(i));
        assert.ok(
          Math.abs(groundHeight(angle, p.getZ(i)) - (1000 - radius)) < 0.12,
          'city/tree seating must follow the rendered Blender surface',
        );
      }
    }
    assert.equal(
      missing.size,
      0,
      'landing terrain must match the visible ground',
    );
    for (let s = 0; s < track.length; s += 12) {
      const f = track.sample(s);
      for (const side of [-30, 0, 30]) {
        const p = f.position
          .clone()
          .addScaledVector(f.right, side)
          .addScaledVector(f.up, 8);
        const radius = Math.hypot(p.x, p.y - 1000),
          angle = Math.atan2(p.x, 1000 - p.y);
        assert.ok(
          1000 - groundHeight(angle, p.z) - radius > 34.5,
          'the authored ground must remain outside the road and camera corridor',
        );
      }
    }
  } finally {
    kit.dispose();
    kit.dispose();
  }
});
