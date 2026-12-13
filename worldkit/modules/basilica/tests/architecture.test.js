import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {
  createAbbeyUndercroft,
  createAisleShoe,
  createCragBindings,
  createRoseTracery,
  finishLeadedGlass,
  createHangingGarden,
} from '@worldkit/environment/basilica';

test('rose surrounds retain the full authored flight opening and glass lighting', (t) => {
  const g = createRoseTracery();
  const m = finishLeadedGlass(
    new T.MeshStandardMaterial({ name: 'blue rose glass' }),
  );
  t.after(() => {
    g.dispose();
    m.dispose();
  });
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++)
    assert.ok(Math.hypot(p.getX(i), p.getY(i) - 8) > 50);
  const s = { ...T.ShaderLib.standard };
  m.onBeforeCompile(s);
  assert.match(s.vertexShader, /lancet/);
  assert.match(s.fragmentShader, /fwidth\(pane\)/);
  assert.equal(m.side, T.DoubleSide);
});
test('abbey and pier courses reach the terrace below their attachment shoulders', (t) => {
  const crypt = createAbbeyUndercroft(),
    pier = createAisleShoe(),
    caps = createCragBindings(143, 120);
  t.after(() => [crypt, pier, caps].forEach((g) => g.dispose()));
  for (const g of [crypt, pier, caps]) {
    g.computeBoundingBox();
    assert.equal(g.attributes.position.count, g.attributes.color.count);
    assert.ok(g.attributes.position.array.every(Number.isFinite));
  }
  assert.ok(crypt.boundingBox.min.y <= -22 && crypt.boundingBox.max.y >= 0);
  assert.ok(pier.boundingBox.min.y <= -50 && pier.boundingBox.max.y >= 22);
  assert.ok(caps.boundingBox.max.y < 0);
});
test('shelf gardens sample the stone without changing the host geometry', (t) => {
  const rock = new T.CylinderGeometry(12, 10, 6, 48);
  const before = rock.attributes.position.array.slice();
  const options = { radiusX: 12, radiusZ: 12, depth: 25 };
  const a = createHangingGarden(rock, options),
    b = createHangingGarden(rock, options);
  t.after(() => [a, b, rock].forEach((g) => g.dispose()));
  assert.ok(a.index.count > 0);
  assert.deepEqual(a.attributes.position.array, b.attributes.position.array);
  assert.deepEqual(rock.attributes.position.array, before);
});
