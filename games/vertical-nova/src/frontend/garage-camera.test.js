import { strict as assert } from 'node:assert';
import test from 'node:test';
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { createGarageCamera } from './garage-camera.js';

test('reversing a canopy move keeps the original angle and reduced motion skips the arc', () => {
  const camera = new PerspectiveCamera(17, 1.4);
  const controls = { target: new Vector3(0, 0.4, 0.2), update() {} };
  const home = new Vector3(-10, 5, -8);
  camera.position.copy(home);
  let lift;
  const rear = new Vector3(0.59, 0.3, -1).normalize();
  const view = createGarageCamera(camera, controls, () => {}, rear);
  view.attach({
    driver: { group: new Group() },
    canopy: { setOpen: (amount) => (lift = amount) },
  });
  view.show('helmet', false);
  assert.equal(view.step(performance.now() + 300), true);
  assert.ok(lift > 0 && lift < 1);
  const mid = camera.position.clone();
  view.show(null, false);
  assert.ok(camera.position.distanceTo(mid) < 1e-8);
  view.show('suit', false);
  view.step(performance.now() + 2000);
  assert.equal(lift, 1);
  assert.equal(controls.enabled, true);
  view.show(null, true);
  assert.equal(lift, 0);
  assert.equal(view.step(performance.now()), false);
  assert.ok(camera.position.distanceTo(home) < 1e-8);
  view.show('suit', true);
  assert.equal(lift, 1);
  view.show(null, true, rear);
  assert.ok(camera.position.sub(controls.target).distanceTo(rear) < 1e-8);
});
