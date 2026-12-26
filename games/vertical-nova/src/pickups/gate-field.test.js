import assert from 'node:assert/strict';
import test from 'node:test';
import { Quaternion, Vector3 } from 'three';
import { createCombatDeviceGeometry } from './combat-geometry.js';
import {
  createDeviceGeometry,
  createRoadProjector,
  disposeGroup,
} from './geometry.js';
import { createLowDeviceGeometry } from './low-geometry.js';
import { DEVICE_COLORS } from './theme.js';

const roll = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.7);
const at = (x, y, z) => new Vector3(x, y, z).applyQuaternion(roll);
const track = {
  length: 1000,
  width: 50,
  sample: (distance) => ({
    position: at(0, 0, distance),
    right: at(1, 0, 0),
    up: at(0, 1, 0),
    tangent: at(0, 0, 1),
    quaternion: roll,
  }),
};

for (const type of ['aegis', 'repulsor', 'arc', 'ion']) {
  const device = {
    id: 'test-' + type,
    type,
    distance: 100,
    lateral: 2,
    width: 7,
    length: 10,
  };
  test(
    type + ' field follows a banked moving gate, discharges and rearms',
    (t) => {
      const projector = createRoadProjector(track);
      t.after(() => projector.dispose());
      const create =
        type === 'aegis' ? createDeviceGeometry : createCombatDeviceGeometry;
      const gate = create(track, device, projector, { mountHeight: 2 });
      t.after(() => disposeGroup(gate.group));
      const field = gate.group.getObjectByName(device.id + ' / transfer field');
      const u = field.material.uniforms;
      assert.equal(u.color.value.getHex(), DEVICE_COLORS[type]);
      assert.equal(field.material.depthWrite, false);
      assert.equal(field.material.forceSinglePass, true);
      const delta = at(0, 0, 25);
      gate.group.position.copy(delta);
      const bottom = field.localToWorld(new Vector3());
      assert.ok(bottom.distanceTo(at(2, 2, 125)) < 1e-5);
      const camera = { position: at(2, 5, 123.6) };
      const ship = at(2, 3, 123.6);
      gate.updateCamera(camera, ship, delta);
      gate.update({ time: 1 });
      assert.equal(field.visible, false, 'clear the cockpit');
      camera.position.z = 100;
      gate.updateCamera(camera, ship, delta);
      gate.update({ time: 2 });
      assert.equal(u.visibility.value, 1);
      assert.equal(field.visible, true);
      gate.setAvailable(false);
      gate.activate(2);
      gate.update({ time: 2.05 });
      const transfer = u.transfer.value;
      assert.ok(transfer > 0 && transfer < 1);
      gate.update({ time: 2.05 });
      assert.equal(u.transfer.value, transfer);
      gate.update({ time: 2.2 });
      assert.equal(field.visible, false);
      gate.reset();
      gate.setAvailable(true);
      gate.update({ time: 0, reducedMotion: true });
      assert.equal(u.motion.value, 0);
      assert.equal(u.transfer.value, 0);
      assert.equal(field.visible, true);
      gate.setAvailable(false);
      gate.activate(0);
      gate.update({ time: 0, reducedMotion: true });
      assert.equal(
        field.visible,
        false,
        'no discharge flash with reduced motion',
      );
    },
  );

  test(
    type + ' Low outline clears independently from the painted deck',
    (t) => {
      const projector = createRoadProjector(track);
      t.after(() => projector.dispose());
      const gate = createLowDeviceGeometry(track, device, projector);
      t.after(() => disposeGroup(gate.group));
      const { geometry } = gate.group.getObjectByName('Low pickup / symbol');
      const positions = geometry.attributes.position;
      const camera = { position: at(2, 4, 60) };
      const ship = at(2, 1, 80);
      gate.updateCamera(camera, ship);
      gate.update();
      const total = positions.count;
      assert.ok(geometry.drawRange.count >= total);
      gate.setAvailable(false);
      gate.update();
      const deck = geometry.drawRange.count;
      assert.ok(deck > 0 && deck < total);
      const point = new Vector3();
      for (let i = deck; i < total; i++)
        assert.ok(
          Math.abs(
            point.fromBufferAttribute(positions, i).z - device.distance,
          ) < 1e-4,
        );
      gate.setAvailable(true);
      camera.position.z = 99;
      gate.updateCamera(camera, ship);
      gate.update();
      assert.equal(geometry.drawRange.count, deck);
      camera.position.z = 60;
      gate.updateCamera(camera, ship);
      gate.update();
      assert.ok(geometry.drawRange.count >= total);
      assert.equal(geometry.attributes.position, positions);
    },
  );
}
