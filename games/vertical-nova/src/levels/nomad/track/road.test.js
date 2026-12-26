import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import * as T from 'three';
import { createNomadTrack } from './model.js';
import { installNomadMotion } from '../motion.js';
import { createNomadRoad } from './road.js';

const track = installNomadMotion(createNomadTrack());
const road = createNomadRoad({ track });
after(() => road.dispose());

test('Nomad carrier contacts and riding coordinates match the physical and shape-only builds', (t) => {
  for (const mode of [{ collisionOnly: true }, { shape: true }]) {
    const simple = createNomadRoad({ track, ...mode });
    t.after(() => simple.dispose());
    road.group.traverse((mesh) => {
      if (!mesh.userData.collisionKind) return;
      const other = simple.group.getObjectByName(mesh.name);
      assert.equal(other.userData.motionGroup, mesh.userData.motionGroup);
      assert.equal(other.userData.collisionKind, mesh.userData.collisionKind);
      for (const field of ['position', 'roadCoord'])
        assert.deepEqual(
          mesh.geometry.attributes[field].array,
          other.geometry.attributes[field].array,
        );
      assert.deepEqual(mesh.geometry.index.array, other.geometry.index.array);
      assert.equal(other.geometry.attributes.deckMetric, undefined);
    });
  }
});

test('every Nomad deck, guard, return and receiver face has closed edges', () => {
  for (const parent of road.owners.values()) {
    // Hash exact retained coordinates across separate draw buffers. A face
    // edge used only once exposes sky, including at a transverse T-junction.
    const edges = new Map();
    for (const mesh of parent.children) {
      if (mesh.isInstancedMesh) continue;
      const p = mesh.geometry.attributes.position;
      const key = Array.from({ length: p.count }, (_, i) =>
        [p.getX(i), p.getY(i), p.getZ(i)].join(','),
      );
      const ix = mesh.geometry.index.array;
      for (let k = 0; k < ix.length; k += 3) {
        for (let z = 0; z < 3; z++) {
          const a = key[ix[k + z]],
            b = key[ix[k + ((z + 1) % 3)]];
          const pair = a < b ? a + '/' + b : b + '/' + a;
          edges.set(pair, (edges.get(pair) ?? 0) + 1);
        }
      }
    }
    assert.ok(
      [...edges.values()].every((count) => count > 1),
      parent.name,
    );
  }
});

test('all amber housings sit on their own guard and stay outside the full swept deck', () => {
  const matrix = new T.Matrix4(),
    ray = new T.Raycaster(),
    point = new T.Vector3();
  for (const [i, run] of track.roadRuns.entries()) {
    const parent = road.owners.get(run.carrierId);
    const deck = parent.getObjectByName('Nomad deck ' + i).geometry;
    const pins = parent.getObjectByName('Nomad / seated amber navigation pins');
    const {
      rows,
      columns: [cols],
    } = deck.userData.sweep;
    const p = deck.attributes.position;
    const housing = pins.geometry.attributes.position;
    let index = 0;
    for (const side of [-1, 1]) {
      const guard = parent.getObjectByName(
        'Nomad ' + i + ' carrier guard ' + side,
      );
      for (let s = run.start + 12; s < run.end - 10; s += 32) {
        const row = Math.floor(
          ((s - run.start) / (run.end - run.start)) * (rows - 1),
        );
        const edge = row * cols + (side === 1 ? cols - 1 : 0);
        const a = new T.Vector3().fromBufferAttribute(p, edge);
        const b = new T.Vector3().fromBufferAttribute(p, edge + cols);
        const outward = new T.Vector3()
          .crossVectors(track.sample(s).up, b.sub(a))
          .normalize()
          .multiplyScalar(side);
        pins.getMatrixAt(index++, matrix);
        ray.ray.origin.set(0, 1.53, 0).applyMatrix4(matrix);
        ray.ray.direction.set(0, -1, 0).transformDirection(matrix);
        const hit = ray.intersectObject(guard, false)[0];
        assert.ok(hit && hit.distance < 0.5, 'unseated fixture at ' + s);
        for (let j = 0; j < housing.count; j++) {
          point.fromBufferAttribute(housing, j).applyMatrix4(matrix);
          assert.ok(point.sub(a).dot(outward) > 0, 'inward fixture at ' + s);
        }
      }
    }
    assert.equal(index, pins.count);
  }
});
