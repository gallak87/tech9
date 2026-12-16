import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import * as T from 'three';
import {
  loadPrairieKit,
  prairieURL,
  windRotorMount,
  trainLengths,
} from '../../../src/prairie.js';

const bytes = await readFile(new URL(prairieURL));
const data = bytes.buffer.slice(
  bytes.byteOffset,
  bytes.byteOffset + bytes.byteLength,
);
const names = [
  'Elevator',
  'Bin',
  'House',
  'Barn',
  'Wagon',
  'Engine',
  'Rail',
  'Rotor',
  'Turbine',
];
const hash = (x) => createHash('sha256').update(x).digest('hex');

test('paired Blender scenery and its builder match the engineering record', async () => {
  const file = new URL('../art/provenance.json', import.meta.url);
  const record = JSON.parse(await readFile(file, 'utf8'));
  assert.equal(record.sha256, hash(bytes));
  assert.equal(
    record.sourceSha256,
    hash(await readFile(new URL(record.source, file))),
  );
  const kit = await loadPrairieKit({
    capacity: Object.fromEntries(names.map((f) => [f, 1])),
    data,
  });
  try {
    assert.equal(kit.group.children.length, 18);
    const bounds = {};
    for (const mesh of kit.group.children) {
      const g = mesh.geometry;
      g.computeBoundingBox();
      bounds[mesh.name] = g.boundingBox;
      assert.ok(g.attributes.color.normalized);
      assert.equal(g.attributes.uv.count, g.attributes.position.count);
      assert.equal(g.index.count / 3, record.meshes[mesh.name].triangles);
      assert.ok(g.attributes.position.array.every(Number.isFinite));
    }
    for (const name of names) {
      const a = bounds[name],
        b = bounds[name + 'Far'];
      assert.ok(
        a.min.distanceTo(b.min) < 3 && a.max.distanceTo(b.max) < 5,
        name + ' silhouette',
      );
      assert.ok(
        record.meshes[name + 'Far'].triangles < record.meshes[name].triangles,
      );
    }
    assert.equal(bounds.Rail.max.y < 1, true);
    for (const [name, length] of Object.entries(trainLengths)) {
      assert.ok(Math.abs(bounds[name].min.y) < 0.05);
      assert.ok(
        Math.abs(bounds[name].getSize(new T.Vector3()).x - length) < 0.2,
      );
    }
    assert.ok(bounds.Turbine.containsPoint(new T.Vector3(...windRotorMount)));
    assert.ok(windRotorMount[1] - bounds.Rotor.max.y > 35);
  } finally {
    kit.dispose();
  }
});

test('rebuild only visible instances, switch LOD, guard capacity, and release once', async () => {
  const kit = await loadPrairieKit({ capacity: { Wagon: 1 }, data });
  const [wagon, distant] = kit.group.children;
  const matrix = new T.Matrix4().makeTranslation(0, 0, -188);
  const camera = new T.PerspectiveCamera(64, 1, 0.3, 1600);
  let calls = 0;
  for (const owned of [
    wagon,
    distant,
    wagon.material,
    wagon.geometry,
    distant.geometry,
  ]) {
    owned.addEventListener('dispose', () => calls++);
  }
  kit.begin(camera);
  kit.submit('Wagon', matrix);
  assert.throws(() => kit.submit('Wagon', matrix), RangeError);
  kit.end();
  assert.equal(distant.count, 1);
  matrix.makeTranslation(0, 0, -128);
  kit.begin(camera);
  kit.submit('Wagon', matrix);
  kit.end();
  assert.equal(wagon.count, 1);
  assert.equal(distant.visible, false);
  kit.begin(camera, true);
  kit.submit('Wagon', matrix);
  kit.end();
  assert.equal(distant.count, 1);
  kit.begin(camera);
  kit.submit('Wagon', matrix.makeTranslation(0, 0, 315));
  kit.end();
  assert.equal(wagon.visible || distant.visible, false);
  kit.dispose();
  kit.dispose();
  assert.equal(calls, 5);
  assert.equal(kit.group.children.length, 0);
});
