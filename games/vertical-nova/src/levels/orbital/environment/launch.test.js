import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Matrix4, Triangle, Vector3 } from 'three';
import { createLevel2Track } from '../track/model.js';
import { createLaunchYard } from './launch.js';
import { createOrbitalMaterials } from './materials.js';

function launch(t) {
  const materials = createOrbitalMaterials();
  const yard = createLaunchYard(materials);
  t.after(() => {
    yard.group.traverse((node) => node.geometry?.dispose());
    const maps = new Set();
    for (const material of Object.values(materials)) {
      for (const property of Object.values(material))
        if (property?.isTexture) maps.add(property);
      material.dispose();
    }
    for (const map of maps) map.dispose();
  });
  return yard;
}

test('clamps release before lift and the same clock restores the keel on retry', (t) => {
  const { group, update } = launch(t);
  const ship = group.getObjectByName('Asterion / capital ship');
  const shoes = group.getObjectByName('Asterion / release clamps');
  const jets = group.getObjectByName('Asterion / launch exhaust');
  const at = (time, reducedMotion = false) =>
    update({ state: { time }, settings: { reducedMotion } });
  const start = ship.position.clone();
  at(0.29);
  assert.equal(Math.abs(shoes.position.y), 0);
  at(0.44);
  assert.ok(shoes.position.y < 0);
  assert.deepEqual(ship.position, start);
  at(2);
  assert.ok(ship.position.y > start.y);
  assert.ok(jets.visible);
  at(2, true);
  assert.equal(jets.visible, false);
  at(42);
  const home = ship.position.clone();
  assert.ok(home.y > start.y + 100 && Math.abs(home.x) < 1);
  assert.ok(ship.rotation.z !== 0);
  assert.equal(jets.visible, false);
  at(0);
  assert.deepEqual(ship.position, start);
  at(42, true);
  assert.deepEqual(ship.position, home);
  assert.equal(ship.rotation.z, 0);
});

test('rendered cradle, clamps and moving hull clear both shoulders and the flight corridor', (t) => {
  const track = createLevel2Track();
  const { group, update } = launch(t);
  const samples = [];
  for (let s = 0; s < track.length; s += 8) {
    const { position, quaternion, tangent } = track.sample(s);
    const flying = track.isGap(s);
    const width = track.width / 2 + (flying ? 60 : 10);
    const box = new Box3(
      new Vector3(-width, -14, -6),
      new Vector3(width, flying ? 340 : 22, 6),
    );
    // Airborne gravity acts along world Y, independent of the grade of
    // the unsupported guide curve between the lips.
    const basis = flying
      ? new Matrix4().makeRotationY(Math.atan2(tangent.x, tangent.z))
      : new Matrix4().makeRotationFromQuaternion(quaternion);
    box.applyMatrix4(basis.setPosition(position));
    samples.push({ s, box });
  }
  const face = new Triangle(),
    bounds = new Box3();
  for (const time of [0, 0.65, 1.15, 1.7, 2.5, 4, 6, 9, 12, 16, 28, 42, 61]) {
    update({ state: { time } });
    group.updateMatrixWorld(true);
    group.traverse((node) => {
      if (!node.isMesh || node.material.transparent) return;
      bounds.setFromObject(node);
      const near = samples.filter(({ box }) => box.intersectsBox(bounds));
      if (!near.length) return;
      const points = node.geometry.attributes.position;
      assert.equal(node.geometry.index, null);
      for (let i = 0; i < points.count; i += 3) {
        face.a.fromBufferAttribute(points, i).applyMatrix4(node.matrixWorld);
        face.b
          .fromBufferAttribute(points, i + 1)
          .applyMatrix4(node.matrixWorld);
        face.c
          .fromBufferAttribute(points, i + 2)
          .applyMatrix4(node.matrixWorld);
        bounds.setFromPoints([face.a, face.b, face.c]);
        for (const { s, box } of near) {
          if (bounds.intersectsBox(box) && box.intersectsTriangle(face))
            assert.fail(`${node.name} at ${time}s intersects station ${s}`);
        }
      }
    });
  }
});
