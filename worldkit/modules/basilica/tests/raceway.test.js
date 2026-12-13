import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {
  createBasilicaShoeGeometry,
  createMineralBeacon,
  finishMineralBridge,
  finishBasilicaRaceway,
} from '@worldkit/environment/basilica';

test('deck masks use metric coordinates, distinguish route stations and compose with existing hooks', (t) => {
  const finish = (takeoffs, curtains) => {
    const graphite = new T.MeshStandardMaterial();
    const induction = new T.MeshStandardMaterial();
    const silk = new T.MeshStandardMaterial();
    t.after(() => [graphite, induction, silk].forEach((m) => m.dispose()));
    graphite.onBeforeCompile = (shader) => {
      shader.uniforms.previous = { value: 3 };
    };
    finishBasilicaRaceway({
      graphite,
      induction,
      silk,
      curtains,
      takeoffs,
      halo: { start: 500, end: 720 },
      ascent: { start: 220, end: 390 },
    });
    return { graphite, induction, silk };
  };
  const { graphite, induction, silk } = finish([155], [175]);
  for (const material of [graphite, induction, silk]) {
    const shader = { ...T.ShaderLib.standard, uniforms: {} };
    material.onBeforeCompile(shader, null);
    assert.match(shader.fragmentShader, /fwidth\(bridgeP/);
    assert.match(shader.fragmentShader, /#include <map_fragment>/);
    if (material === graphite) assert.equal(shader.uniforms.previous.value, 3);
    if (material === silk) {
      assert.match(shader.vertexShader, /bridgeP=uv/);
      assert.doesNotMatch(shader.vertexShader, /roadCoord/);
    } else {
      assert.match(shader.vertexShader, /attribute vec2 roadCoord/);
      assert.match(shader.fragmentShader, /dFdx\(height\)/);
      assert.match(shader.fragmentShader, /175\.000/);
      assert.match(shader.fragmentShader, /94\.000/); // middle of five arrows
    }
  }
  const key = graphite.customProgramCacheKey();
  assert.notEqual(key, finish([155], []).graphite.customProgramCacheKey());
  assert.notEqual(key, finish([156], [175]).graphite.customProgramCacheKey());
});

test('bronze sockets face outwards and return into the outer curb', (t) => {
  const g = createBasilicaShoeGeometry();
  t.after(() => g.dispose());
  g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  assert.ok(min.x > 16 && min.x < 17.1 && max.x > 18.1);
  assert.ok(min.y < -1.85 && max.y > 0 && max.y < 0.3);
  const centre = g.boundingBox.getCenter(new T.Vector3());
  const { position, normal } = g.attributes;
  for (let i = 0; i < position.count; i++) {
    const p = new T.Vector3().fromBufferAttribute(position, i);
    const n = new T.Vector3().fromBufferAttribute(normal, i);
    assert.ok(n.dot(p.sub(centre)) > 0);
  }
});

test('mineral bridge sockets sit below the deck and the crystal sits within its crown', (t) => {
  const { housing, lens } = createMineralBeacon();
  for (const part of [housing, lens]) {
    t.after(() => part.dispose());
    part.computeBoundingBox();
    assert.equal(part.attributes.color.count, part.attributes.position.count);
  }
  assert.ok(housing.boundingBox.min.y < -1);
  assert.ok(lens.boundingBox.min.y > 0);
  assert.ok(lens.boundingBox.max.y <= housing.boundingBox.max.y);
  const deck = new T.MeshPhysicalMaterial(),
    coping = new T.MeshPhysicalMaterial();
  t.after(() => {
    deck.dispose();
    coping.dispose();
  });
  const previous = deck.onBeforeCompile;
  assert.throws(() => finishMineralBridge({ deck, coping }), /halfWidth/);
  assert.equal(deck.onBeforeCompile, previous);
  finishMineralBridge({ deck, coping, halfWidth: 25 });
  assert.notEqual(deck.customProgramCacheKey(), coping.customProgramCacheKey());
});
