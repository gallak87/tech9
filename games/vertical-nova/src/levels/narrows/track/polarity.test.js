import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Matrix4 } from 'three';
import { createPolarityField } from './polarity.js';

test('magnetic coils follow each hull and expire on its own clock', (t) => {
  const field = createPolarityField();
  const { mesh } = field;
  t.after(() => field.dispose());
  assert.equal(mesh.count, 0);
  const ship = { group: new Group() };
  ship.group.position.set(7, 3, 1);
  ship.group.rotateZ(Math.PI / 2);
  ship.group.updateMatrix();
  const polarity = { shift: { elapsed: 0.25, duration: 0.5, upper: true } };
  const rival = {
    ship: { group: new Group() },
    motion: { polarity: { upper: false, lockedAt: 12 } },
    state: { time: 12.125 },
  };
  const frame = {
    mode: 'racing',
    state: { time: 5 },
    motion: { polarity },
    ship,
    rivals: [rival],
  };
  field.update(frame);
  assert.equal(mesh.count, 2);
  const matrix = new Matrix4();
  mesh.getMatrixAt(0, matrix);
  assert.deepEqual(
    matrix.elements,
    ship.group.matrix.elements.map(Math.fround),
  );
  const data = mesh.geometry.getAttribute('signalData');
  assert.equal(data.getX(0), 0.5);
  assert.equal(data.getY(0), -1);
  assert.equal(data.getZ(0), 1);
  assert.equal(data.getY(1), 0.125);
  assert.equal(data.getZ(1), 0);
  assert.ok(data.getW(1) < data.getW(0));

  rival.state.time += 1;
  Object.assign(polarity, { shift: null, upper: true, lockedAt: 4.875 });
  frame.settings = { quality: 'low', reducedMotion: true };
  field.update({ ...frame, mode: 'paused', cockpit: true });
  assert.equal(mesh.count, 1);
  assert.equal(data.getY(0), 0.125);
  for (const uniform of Object.values(mesh.material.uniforms))
    assert.equal(uniform.value, true);
  field.update({ ...frame, reviewing: true });
  assert.equal(mesh.visible, false);
  frame.state.time += 0.3;
  field.update(frame);
  assert.equal(mesh.count, 0);
  assert.equal(mesh.visible, false);
});
