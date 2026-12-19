import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createCometSky, createCometSnow } from '@worldkit/environment/comet';

test('planet orientation, turbulence and flyby are independent and replayable', (t) => {
  const sun = new Vector3(2, 1, 0);
  const base = createCometSky({ yaw: 0, sun });
  t.after(() => base.dispose());
  const sky = createCometSky({ yaw: 90, sun });
  t.after(() => sky.dispose());
  const { planet, pole, clock } = sky.stars.material.uniforms;
  const start = planet.value.clone();
  const rotated = base.stars.material.uniforms.planet.value
    .clone()
    .applyAxisAngle(new Vector3(0, 1, 0), -Math.PI / 2);
  assert.ok(rotated.distanceTo(start) < 1e-8);
  assert.deepEqual(sun.toArray(), [2, 1, 0]);
  sky.update({ time: 12, phase: 0 });
  assert.deepEqual(planet.value, start);
  assert.equal(clock.value, 12);
  sky.update({ time: 12, phase: 1 });
  assert.ok(planet.value.dot(pole.value) < 0);
  sky.update({ time: 0, phase: 0 });
  assert.deepEqual(planet.value, start);
});

test('the snow volume follows the eye, caps instance counts and thins without changing opacity', (t) => {
  const snow = createCometSnow();
  t.after(() => snow.dispose());
  const eye = new Vector3(100, 220, -350);
  const frame = { eye, intensity: 0.3, time: 16, windX: 15, windZ: -7 };
  const full = snow.update(frame);
  const { uniforms } = snow.group.children[0].material;
  const strength = uniforms.strength.value;
  const half = snow.update({ ...frame, density: 0.5 });
  assert.ok(half > 0 && half < full);
  assert.equal(uniforms.strength.value, strength);
  assert.equal(snow.update({ ...frame, density: 5 }), full);
  for (const mesh of snow.group.children) {
    const u = mesh.material.uniforms;
    assert.deepEqual(u.eye.value, eye);
    assert.equal(u.clock.value, 16);
    assert.deepEqual(u.wind.value.toArray(), [15, -7]);
  }
  assert.equal(snow.update({ ...frame, intensity: 0 }), 0);
  assert.ok(snow.group.children.every((mesh) => !mesh.visible));
  snow.dispose();
  assert.equal(snow.group.children.length, 0);
  assert.equal(snow.update(frame), 0);
});
