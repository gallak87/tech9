import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createGlasswakeTrack } from '../track/model.js';
import { createGlasswakeEnvironment } from './index.js';
import { getCometTerrain } from './nucleus.js';

test('nucleus, instruments and drifters clear the course and share one terrain with the pier probes', (t) => {
  const track = createGlasswakeTrack();
  const route = [];
  for (let s = 0; s < track.length; s += 8)
    route.push(track.sample(s).position);
  const physical = getCometTerrain(track);
  let pierMesh;
  const road = {
    anchorToTerrain(mesh) {
      pierMesh = mesh;
    },
  };
  const scene = createGlasswakeEnvironment({ track, road });
  t.after(() => {
    scene.dispose();
    physical.material.dispose();
  });
  assert.equal(pierMesh.geometry, physical.geometry);
  const samples = physical.geometry.attributes.position;
  const sunlight = physical.geometry.attributes.sunlight;
  assert.equal(sunlight.count, samples.count);
  assert.ok(sunlight.array.every((light) => light >= 0 && light <= 1));
  assert.ok(sunlight.array.includes(0), 'the ridges cast shadows');
  assert.ok(sunlight.array.includes(1), 'unobstructed faces see the sun');
  const near = new Map();
  const cell = (x) => Math.floor(x / 48);
  for (const p of route) {
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) {
        const id = (cell(p.x) + dx) * 1000 + cell(p.z) + dz;
        if (!near.has(id)) near.set(id, []);
        near.get(id).push(p);
      }
  }
  const pos = new T.Vector3();
  let clearance = Infinity;
  for (let i = 0; i < samples.count; i++) {
    pos.fromBufferAttribute(samples, i);
    const id = cell(pos.x) * 1000 + cell(pos.z);
    for (const p of near.get(id) ?? [])
      clearance = Math.min(clearance, pos.distanceTo(p));
  }
  assert.ok(clearance > track.width / 2 + 15, 'cliff clearance ' + clearance);
  const survey = scene.group.getObjectByName(
    'Glasswake / nucleus observatories',
  );
  const matrix = new T.Matrix4();
  const corner = new T.Vector3();
  let margin = Infinity;
  for (const mesh of survey.children) {
    const vertices = mesh.geometry.attributes.position;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      for (let j = 0; j < vertices.count; j++) {
        corner.fromBufferAttribute(vertices, j).applyMatrix4(matrix);
        const id = cell(corner.x) * 1000 + cell(corner.z);
        for (const p of near.get(id) ?? [])
          margin = Math.min(margin, p.distanceTo(corner));
      }
    }
  }
  assert.ok(margin > track.width / 2 - 3, 'studs and sockets ' + margin);
  const belt = scene.group.getObjectByName('Glasswake / orbiting fragments 0');
  const visit = (time, reducedMotion = false) => {
    scene.update({ state: { speed: 150 }, time, settings: { reducedMotion } });
    return belt.instanceMatrix.array.slice();
  };
  const first = visit(0);
  assert.notDeepEqual(visit(13), first);
  assert.deepEqual(visit(21, true), first);
  assert.deepEqual(visit(0), first);
  const disposed = new Map();
  scene.group.traverse((node) => {
    for (const resource of [
      node.geometry,
      node.material,
      node.isInstancedMesh && node,
    ]) {
      if (!resource || disposed.has(resource)) continue;
      disposed.set(resource, 0);
      resource.addEventListener('dispose', () =>
        disposed.set(resource, disposed.get(resource) + 1),
      );
    }
  });
  scene.dispose();
  scene.dispose();
  for (const [resource, count] of disposed)
    assert.equal(count, 1, resource.name);
  assert.equal(scene.group.children.length, 0);
  assert.equal(
    createGlasswakeEnvironment({ track, road, shape: true }).group.children
      .length,
    0,
  );
});
