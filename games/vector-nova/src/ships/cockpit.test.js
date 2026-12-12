import test from 'node:test';
import assert from 'node:assert/strict';
import { DirectionalLight, PerspectiveCamera, Texture } from 'three';
import { SHIPS } from './catalog.js';
import { createCockpit } from './cockpit/index.js';

test('all cabins batch finite meshes, update instruments and release only owned resources', (t) => {
  const labels = [];
  const ctx = {
    createLinearGradient: () => ({ addColorStop() {} }),
    fillRect() {},
    beginPath() {},
    arc() {},
    stroke() {},
    fillText(value) {
      labels.push(value);
    },
  };
  const previous = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  t.after(() => {
    if (previous) globalThis.document = previous;
    else delete globalThis.document;
  });
  const reflection = new Texture();
  reflection.addEventListener('dispose', () => assert.fail('borrowed probe'));
  const camera = new PerspectiveCamera(66, 16 / 9);
  const sun = new DirectionalLight();
  for (const spec of SHIPS) {
    const cabin = createCockpit(spec, reflection);
    const renderer = {
      autoClear: true,
      clearDepth() {},
      render(scene, eye) {
        assert.equal(this.autoClear, false);
        assert.equal(scene, cabin.scene);
        assert.equal(eye.aspect, camera.aspect);
        scene.updateMatrixWorld();
      },
    };
    const resources = new Set();
    let meshes = 0,
      triangles = 0;
    cabin.scene.traverse((o) => {
      if (!o.isMesh) return;
      meshes++;
      triangles += o.geometry.index.count / 3;
      for (const attribute of Object.values(o.geometry.attributes))
        assert.ok(attribute.array.every(Number.isFinite), spec.id);
      resources.add(o.geometry);
      resources.add(o.material);
      if (o.material.map) resources.add(o.material.map);
    });
    assert.ok(meshes > 0 && meshes <= 30, spec.id + ' batches ' + meshes);
    assert.ok(
      triangles > 0 && triangles < 55000,
      spec.id + ' triangles ' + triangles,
    );
    const state = { speed: 100, energy: 71, steer: 0.6, boosting: true };
    const frame = {
      camera,
      state,
      settings: {},
      motion: { motion: { mode: 'flight' } },
    };
    labels.length = 0;
    cabin.render(renderer, frame, sun);
    assert.ok(renderer.autoClear);
    for (const label of [spec.name.toUpperCase(), '360', '71%', 'AIR BOOST'])
      assert.ok(
        labels.some((value) => value.includes(label)),
        spec.id + ' ' + label,
      );
    const yoke = cabin.scene.getObjectByName('Steering yoke');
    assert.ok(yoke.rotation.z < 0);
    labels.length = 0;
    frame.settings.reducedMotion = true;
    cabin.render(renderer, frame, sun);
    assert.ok(yoke.rotation.z === 0);
    assert.equal(labels.length, 0, 'unchanged readout');
    state.energy = 50;
    frame.motion = { motion: { mode: 'magnetic' }, vectorActive: true };
    cabin.render(renderer, frame, sun);
    assert.ok(labels.includes('50%'));
    assert.ok(labels.some((label) => label.includes('VECTOR')));
    for (const object of resources)
      object.addEventListener('dispose', () => resources.delete(object));
    cabin.dispose();
    cabin.dispose();
    assert.equal(resources.size, 0);
  }
});
