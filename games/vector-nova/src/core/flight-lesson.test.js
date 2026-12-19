import assert from 'node:assert/strict';
import test from 'node:test';
import { flightLesson, heatDevices } from './flight-lesson.js';

const gate = {
  id: 'rise-aegis',
  distance: 245,
  lateral: 6,
  width: 7,
  type: 'aegis',
};
const target = { id: 'slipstream', remaining: 0, blocked: '' };
const blocked = { ...target, blocked: 'No target' };
function advance(lesson, seconds, distance, slot) {
  lesson.update(seconds, distance, slot);
  return lesson.rate;
}
test('shield and slipstream cues end on actual activations, using the current control binding', () => {
  const lesson = flightLesson(gate);
  const cue = (gamepad = false) =>
    lesson.hint({
      settings: { glyphStyle: 'xbox' },
      gamepad,
      state: { distance: 175 },
    });
  assert.equal(advance(lesson, 0.1, 0, target), 1);
  assert.ok(advance(lesson, 0.1, 145, target) < 1);
  assert.equal(cue().action, 'Get a shield');
  assert.ok(cue().progress > 0 && cue().progress < 1);
  advance(lesson, 0.1, 175, target);
  assert.equal(cue().action, 'Get a shield');
  lesson.event({ type: 'pickup-activate', payload: { deviceId: gate.id } });
  assert.equal(cue(), null);
  assert.equal(advance(lesson, 0.1, 246, target), 1);
  assert.equal(advance(lesson, 0.1, 310, blocked), 1);
  assert.equal(cue(), null);
  assert.equal(advance(lesson, 0.1, 317, { ...target, remaining: 2 }), 1);
  assert.equal(advance(lesson, 0.1, 326, null), 1);
  assert.ok(advance(lesson, 0.1, 345, target) < 1);
  assert.equal(cue().action, 'Press Q now');
  assert.equal(cue(true).action, 'Press X now');
  lesson.event({ type: 'equipment-activate', payload: { kind: 'injector' } });
  assert.equal(cue().detail, 'Slipstream');
  lesson.event({ type: 'equipment-activate', payload: { kind: 'slipstream' } });
  assert.equal(cue(), null);
  assert.equal(advance(lesson, 0.1, 360, target), 1);
});
test('misses, lost targets and early activations never trap a pilot in slow motion', () => {
  const lesson = flightLesson(gate);
  assert.ok(advance(lesson, 2.6, 160, target) < 1);
  assert.equal(advance(lesson, 0.3, 160, target), 1);
  assert.equal(advance(lesson, 0.1, 180, target), 1);
  assert.ok(advance(lesson, 0.1, 320, target) < 1);
  assert.equal(advance(lesson, 0.1, 340, blocked), 1);
  assert.equal(advance(lesson, 0.1, 365, target), 1);
  lesson.reset();
  lesson.event({ type: 'equipment-activate', payload: { kind: 'slipstream' } });
  assert.equal(advance(lesson, 0.1, 320, target), 1);
});
test('campaign gate layouts leave the original layout intact', () => {
  const plan = [gate, { type: 'arc' }, { type: 'vector' }];
  assert.equal(heatDevices(plan, 'training')[0].width, 14);
  assert.deepEqual(heatDevices(plan, 'noncombat'), [gate, plan[2]]);
  assert.equal(heatDevices(plan)[0].width, 7);
});
