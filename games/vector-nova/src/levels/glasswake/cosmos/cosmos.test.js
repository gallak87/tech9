import assert from 'node:assert/strict';
import test from 'node:test';
import { createLifetime } from '../../../core/lifecycle.js';
import { createGlasswakeCosmos } from './index.js';

test('Glasswake crosses the ring plane once, rewinds at retry and holds under reduced motion', () => {
  const sky = createGlasswakeCosmos();
  const { planet, pole, clock } = sky.group.children[0].material.uniforms;
  const center = planet.value.clone();
  const before = center.dot(pole.value);
  assert.ok(before > 0);
  sky.update({ time: 55 });
  assert.ok(Math.abs(planet.value.dot(pole.value)) < 1e-6);
  sky.update({ time: 110 });
  assert.ok(planet.value.dot(pole.value) < 0);
  const after = planet.value.clone();
  sky.update({ time: 110, mode: 'paused' });
  assert.deepEqual(planet.value, after);
  sky.update({ time: 0, reset: true });
  assert.deepEqual(planet.value, center);
  sky.update({ time: 95, settings: { reducedMotion: true } });
  assert.deepEqual(planet.value, center);
  assert.equal(clock.value, 0);
  const counts = new Map();
  for (const resource of [
    ...sky.ownedTextures,
    ...sky.group.children.flatMap((mesh) => [mesh.geometry, mesh.material]),
  ]) {
    counts.set(resource, 0);
    resource.addEventListener('dispose', () =>
      counts.set(resource, counts.get(resource) + 1),
    );
  }
  sky.dispose();
  sky.dispose();
  assert.equal(sky.group.children.length, 0);
  for (const count of counts.values()) assert.equal(count, 1);
});

test('Glasswake flyby timing is independent of the race length and countdown', (t) => {
  const sky = createGlasswakeCosmos({ yaw: 45, duration: 80 });
  t.after(() => sky.dispose());
  const { planet, pole } = sky.group.children[0].material.uniforms;
  const start = planet.value.clone();
  sky.update({ time: 0, mode: 'countdown' });
  assert.deepEqual(planet.value, start);
  sky.update({ time: 40, mode: 'racing' });
  assert.ok(Math.abs(planet.value.dot(pole.value)) < 1e-6);
});

test('Glasswake neutral shape backdrop has no borrowed assets or sky layers', () => {
  const lifetime = createLifetime();
  const sky = lifetime.own(createGlasswakeCosmos({ shape: true }));
  assert.equal(sky.ownedTextures.length, 0);
  assert.equal(sky.group.children.length, 0);
  lifetime.dispose();
});
