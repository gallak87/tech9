import assert from 'node:assert/strict';
import test from 'node:test';
import { ShaderLib } from 'three';
import { createLevel2Track } from '../levels/orbital/track/model.js';
import {
  createDeviceGeometry,
  createRoadProjector,
  disposeGroup,
} from './geometry.js';

test('Vector exhaust channels share the strip clock, ignition and availability', (t) => {
  const track = createLevel2Track();
  const projector = createRoadProjector(track);
  t.after(() => projector.dispose());
  const pad = createDeviceGeometry(
    track,
    {
      id: 'launch',
      type: 'vector',
      distance: 85,
      lateral: 2,
      width: 14,
      length: 20,
    },
    projector,
  );
  t.after(() => disposeGroup(pad.group));
  const shader = { ...ShaderLib.standard, uniforms: {} };
  pad.materials.case.onBeforeCompile(shader);
  const { pickupTime, pickupMotion, pickupPop, deckIntensity } =
    shader.uniforms;
  pad.update({ time: 3, running: true });
  const lit = deckIntensity.value.x;
  assert.equal(pickupPop.value, 0);
  pad.activate(3);
  pad.update({ time: 3, running: true });
  assert.equal(pickupPop.value, 1);
  pad.update({ time: 3, running: false });
  assert.equal(pickupTime.value, 3);
  assert.equal(pickupPop.value, 1);
  pad.update({ time: 4, running: true, reducedMotion: true });
  assert.equal(pickupMotion.value, 0);
  assert.equal(pickupPop.value, 0);
  pad.setAvailable(false);
  assert.ok(deckIntensity.value.x < lit * 0.1);
  pad.setAvailable(true);
  pad.activate(4);
  pad.reset();
  pad.update({ time: 0, running: true });
  assert.equal(pickupMotion.value, 1);
  assert.equal(pickupPop.value, 0);
  assert.ok(deckIntensity.value.x > 1);
});
