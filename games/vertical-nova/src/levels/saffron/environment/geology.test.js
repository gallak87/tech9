import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createResources } from './geometry.js';
import { createSaffronMaterials } from './materials.js';
import { createLandformSurvey, createTerrain } from './terrain.js';
import { createSaffronTrack } from '../track/model.js';

test('Saffron scree and drift skirts are buried on the rendered terrain outside the raceway', (t) => {
  const track = createSaffronTrack();
  const survey = createLandformSurvey(track);
  const resources = createResources();
  t.after(() => resources.dispose());
  const materials = createSaffronMaterials(resources, true);
  const { group, nearPropCount } = createTerrain(
    track,
    survey,
    materials,
    resources,
    true,
  );
  const p = new T.Vector3(),
    transform = new T.Matrix4();
  const height = () => p.y - survey.heightAt(p.x, p.z);
  const rocks = group.children.filter((mesh) => mesh.isInstancedMesh);
  assert.equal(rocks.length, 3);
  let count = 0;
  for (const mesh of rocks) {
    const vertices = mesh.geometry.attributes.position;
    const feet = [];
    for (let i = 0; i < vertices.count; i++) {
      if (vertices.getY(i) === -1) feet.push(i);
    }
    assert.ok(feet.length);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, transform);
      for (const index of feet) {
        p.fromBufferAttribute(vertices, index).applyMatrix4(transform);
        assert.ok(height() < 0, `${mesh.name} #${i} has an exposed base`);
        assert.ok(survey.clears(p, 0));
      }
      count++;
    }
  }
  assert.equal(count, nearPropCount);

  const drift = group.getObjectByName(
    'Saffron / lee drifts and curved slip faces',
  );
  const { index, attributes } = drift.geometry;
  // Paired, oppositely wound edges cancel. Every unpaired edge is a seam
  // between the lifted sand and its underlying surveyed triangle.
  const edges = new Set();
  const n = attributes.position.count;
  for (let i = 0; i < index.count; i++) {
    const a = index.getX(i);
    const b = index.getX(i % 3 === 2 ? i - 2 : i + 1);
    if (!edges.delete(b * n + a)) edges.add(a * n + b);
  }
  assert.ok(edges.size);
  for (const edge of edges) {
    p.fromBufferAttribute(attributes.position, edge % n);
    assert.ok(height() < 0, 'exposed drift edge');
  }
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(attributes.position, i);
    assert.ok(survey.clears(p, 0));
  }
});
