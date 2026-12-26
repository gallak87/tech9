import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { RACE_ORDER } from '../../../race/roster.js';
import { createSaffronScreenDust } from '../atmosphere.js';
import { createSaffronTrack } from '../track/model.js';
import { createResources } from './geometry.js';
import { createSandSpray } from './sand-spray.js';

function actor(id, index) {
  const group = new T.Group();
  group.position.set(index * 8, 15, 5);
  group.rotateZ(index / 10);
  group.userData.bounds = { min: [-2, 0, -3], max: [2, 1, 3] };
  if (index) group.userData.rivalId = id;
  return {
    ship: { group },
    state: { time: 2, speed: 85 },
    motion: { motion: { saffron: { sandExposure: 1 } } },
  };
}

test('one Saffron spray batch tracks each banked hull, only on its own active contact', (t) => {
  const resources = createResources();
  t.after(() => resources.dispose());
  const spray = createSandSpray(resources, null);
  const { geometry, material } = spray.mesh;
  const { emitter, orientation, hull } = geometry.attributes;
  const [player, ...rivals] = RACE_ORDER.map(actor);
  const frame = {
    ...player,
    rivals,
    mode: 'racing',
    camera: new T.Camera(),
    settings: { quality: 'high' },
  };
  spray.update(frame);
  assert.equal(geometry.instanceCount, 10);
  assert.equal(spray.mesh.visible, true);
  assert.equal(hull.getX(0), 2);
  assert.equal(hull.getY(0), 3);
  const high = geometry.drawRange.count;
  const times = new Set();
  for (let i = 0; i < 10; i++) {
    assert.equal(emitter.getX(i), 8 * i);
    assert.ok(Math.abs(orientation.getZ(i) - Math.sin(i / 20)) < 1e-6);
    times.add(emitter.getW(i));
  }
  assert.equal(times.size, 10, 'each hull emits at its own phase');

  const paused = emitter.array.slice();
  spray.update({ ...frame, mode: 'paused' });
  assert.deepEqual(emitter.array, paused);
  player.motion.motion.saffron.sandExposure = 0;
  rivals[0].motion.motion.saffron.sandExposure = 0;
  rivals[1].ship.group.visible = false;
  rivals[2].ship.group.position.z = 240;
  frame.settings.quality = 'low';
  spray.update(frame);
  assert.equal(geometry.instanceCount, 6);
  assert.equal(emitter.getX(0), 32);
  assert.ok(geometry.drawRange.count < high);
  frame.settings.reducedMotion = true;
  spray.update(frame);
  const frozen = emitter.getW(0);
  rivals[3].state.time += 1;
  spray.update(frame);
  assert.equal(emitter.getW(0), frozen);
  assert.equal(material.uniforms.reduced.value, true);
  spray.reset();
  assert.equal(spray.mesh.visible, false);
  spray.update({ ...frame, rivals: [] });
  assert.equal(geometry.instanceCount, 0);
  spray.update({ ...frame, mode: 'fly' });
  assert.equal(geometry.instanceCount, 0);
});

test('pilot canopy follows actual sand exposure even over a deposit during flight', (t) => {
  const track = createSaffronTrack();
  let veil = 0,
    grit = 0;
  const ctx = {
    save() {},
    restore() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    clearRect() {
      veil = grit = 0;
    },
    fillRect() {
      veil++;
    },
    stroke() {
      grit++;
    },
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  const canvas = {
    style: {},
    dataset: {},
    clientWidth: 1600,
    clientHeight: 900,
    getContext: () => ctx,
    remove() {},
  };
  const screen = createSaffronScreenDust(track, {
    ownerDocument: { createElement: () => canvas },
    append() {},
    clientHeight: 0,
  });
  t.after(() => screen.dispose());
  const frame = {
    mode: 'racing',
    cockpit: true,
    state: { ...track.scenarios['sand-deep'], time: 2 },
    motion: { saffron: { sandExposure: 1 } },
  };
  screen.update(frame);
  assert.equal(canvas.height, 900);
  assert.equal(veil, 2);
  assert.ok(grit > 32);
  frame.motion.saffron.sandExposure = 0;
  screen.update(frame);
  assert.equal(veil, 0);
  assert.equal(grit, 0);
  frame.motion.saffron.sandExposure = 1;
  screen.update({ ...frame, settings: { reducedMotion: true } });
  assert.equal(veil, 2);
  assert.equal(grit, 0);
  screen.update({ ...frame, cockpit: false });
  assert.equal(veil, 0);
  screen.reset();
  assert.equal(grit, 0);
});
