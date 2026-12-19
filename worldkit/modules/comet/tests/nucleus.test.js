import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {
  createCometNucleus,
  createCometMineralMap,
  createCometIce,
  createCometDeck,
} from '@worldkit/environment/comet';

test('a bounded nucleus accepts a carved passage and provides the ice lighting attributes', (t) => {
  const sun = new T.Vector3(1, 2, -1).normalize();
  const extent = new T.Vector3(460, 460, 460);
  const stone = createCometMineralMap();
  const material = createCometIce(stone, sun);
  const geometry = createCometNucleus({
    bounds: new T.Box3(extent.clone().negate(), extent),
    sun,
    deposit(rock) {
      rock(new T.Vector3(), 312, 324, 333, 0.12, -0.03);
    },
    carve(clear) {
      for (let z = -390; z <= 390; z += 16)
        clear(new T.Vector3(0, 0, z), 105, 110);
    },
  });
  t.after(() => {
    geometry.dispose();
    material.dispose();
    stone.dispose();
  });
  const { position, exposure, sunlight } = geometry.attributes;
  assert.ok(geometry.index.count > 0);
  for (const attr of [exposure, sunlight]) {
    assert.equal(attr.count, position.count);
    assert.ok(attr.array.every((x) => x >= 0 && x <= 1));
  }
  const shell = new T.Mesh(geometry, material);
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, 0, 1));
  assert.equal(ray.intersectObject(shell).length, 0);
  ray.ray.direction.set(0, 1, 0);
  const [roof] = ray.intersectObject(shell);
  assert.ok(roof.distance > 60 && roof.distance < 160);
});

test('continuous decks omit gaps and current markings, including their shader uniforms', (t) => {
  for (const count of [0, 1, 3]) {
    const options = {
      width: 48,
      jumps: Array.from({ length: count }, (_, i) => ({
        takeoff: i * 800 + 130,
        landingStart: i * 800 + 470,
      })),
    };
    const { deck, rail, minerals } = createCometDeck(options);
    t.after(() => {
      deck.dispose();
      rail.dispose();
      minerals.dispose();
    });
    const shader = { ...T.ShaderLib.standard, uniforms: {} };
    deck.onBeforeCompile(shader);
    assert.equal(shader.uniforms.breaksAt?.value.length ?? 0, count);
    assert.equal(deck.defines.COMET_BREAKS ?? 0, count);
    assert.equal(shader.uniforms.channels, undefined);
    assert.equal(shader.uniforms.halfSpan.value, 24);
  }
});
