import assert from 'node:assert/strict';
import test from 'node:test';
import { flightLesson, heatDevices } from './flight-lesson.js';
import { rebind } from '../input/bindings.js';
import { COMBAT_RULES } from '../pickups/combat.js';

const gate = {
  id: 'rise-aegis',
  distance: 245,
  lateral: 6,
  width: 7,
  type: 'aegis',
};
const pulse = { id: 'rise-repulsor', distance: 300, type: 'repulsor' };
const plan = [gate, pulse, { type: 'vector' }];
const jump = { id: 'jump', remaining: 0, blocked: '' };
const draft = { id: 'slipstream', remaining: 0, blocked: '' };
const blocked = { ...draft, blocked: 'No target' };
const charging = { kind: 'repulsor', deviceId: pulse.id, elapsed: 0.05 };

function start() {
  const lesson = flightLesson(plan);
  const state = {
    distance: 0,
    speed: 130,
    energy: 80,
    lateral: 1,
    boosting: false,
  };
  const frame = {
    state,
    input: { throttle: 1, brake: 0 },
    grounded: true,
    equipment: { slots: [jump, draft] },
    opponents: [
      {
        specification: { id: 'rook' },
        state: { distance: 300, speed: 132, lateral: -4 },
      },
    ],
    emitters: {},
  };
  function advance(distance, seconds = 0.05) {
    state.distance = distance;
    lesson.update(seconds, frame);
    return lesson.rate;
  }
  const hint = (gamepad = false, settings = { glyphStyle: 'xbox' }) =>
    lesson.hint({ gamepad, settings, state });
  const activate = (kind) =>
    lesson.event({ type: 'equipment-activate', payload: { kind } });
  return { lesson, frame, advance, hint, activate };
}

test('shield, defensive jump, grounded draft and boost follow the player and active bindings', () => {
  const { lesson, frame, advance, hint, activate } = start();
  assert.equal(advance(0), 1);
  assert.ok(advance(170) < 1);
  assert.equal(hint().action, 'Get a shield');
  assert.ok(hint().progress > 0 && hint().progress < 1);
  lesson.event({ type: 'pickup-activate', payload: { deviceId: gate.id } });
  assert.equal(lesson.rate, 1);
  assert.equal(hint(), null);
  assert.equal(advance(250), 1);
  frame.emitters.rook = charging;
  assert.ok(advance(269) < 1);
  assert.ok(lesson.rate * 3.8 < COMBAT_RULES.pulseDelay - charging.elapsed);
  assert.equal(hint().action, 'Jump with Q');
  assert.equal(hint(true).action, 'Jump with X');
  activate('jump');
  assert.equal(lesson.rate, 1);
  frame.grounded = false;
  assert.equal(advance(317), 1);
  frame.emitters = {};
  frame.grounded = true;
  frame.equipment.slots = [jump, blocked];
  assert.equal(advance(395), 1);
  frame.equipment.slots = [jump, draft];
  assert.ok(advance(410) < 1);
  assert.equal(hint().action, 'Press E now');
  assert.equal(hint(true).action, 'Press Y now');
  activate('slipstream');
  assert.equal(lesson.rate, 1);
  assert.equal(advance(809), 1);
  assert.ok(advance(810) < 1);
  assert.equal(hint().action, 'Hold SHIFT now');
  assert.equal(hint(true).action, 'Hold A now');
  const remap = rebind({}, false, false, 'boost', 'Space').changes;
  assert.equal(hint(false, remap).action, 'Hold SPACE now');
  lesson.event({ type: 'boost', payload: { active: true } });
  assert.equal(lesson.rate, 1);
  assert.equal(hint(), null);
  assert.equal(advance(890), 1);
});

test('only a nearby rival winding up the opening pulse prompts a ready Jump Drive', () => {
  const { frame, advance, hint } = start();
  frame.emitters.player = charging;
  assert.equal(advance(250), 1);
  frame.emitters.rook = { ...charging, deviceId: 'other' };
  assert.equal(advance(255), 1);
  frame.emitters.rook = charging;
  frame.opponents[0].state.distance = 500;
  assert.equal(advance(260), 1);
  frame.opponents[0].state.distance = 300;
  frame.equipment.slots = [{ ...jump, remaining: 2 }, draft];
  assert.equal(advance(262), 1);
  frame.equipment.slots = [jump, draft];
  assert.ok(advance(268) < 1);
  frame.emitters = {};
  assert.equal(advance(279), 1);
  assert.equal(hint(), null);
});

test('missed gates, early equipment use and lost targets never trap the pilot in slow motion', () => {
  const { lesson, frame, advance, hint, activate } = start();
  assert.ok(advance(151) < 1);
  assert.ok(advance(152, 3.7) < 1);
  assert.equal(advance(153, 0.11), 1);
  assert.equal(advance(180), 1);
  activate('jump');
  frame.emitters.rook = charging;
  assert.equal(advance(261), 1);
  assert.equal(advance(309), 1);
  frame.emitters = {};
  frame.equipment.slots = [jump, { ...draft, remaining: 2 }];
  assert.equal(advance(312), 1);
  frame.equipment.slots = [jump, draft];
  assert.ok(advance(345) < 1);
  frame.equipment.slots = [jump, blocked];
  assert.equal(advance(270), 1);
  assert.equal(hint(), null);
  frame.equipment.slots = [jump, draft];
  assert.equal(advance(365), 1);
  lesson.reset();
  activate('slipstream');
  assert.equal(advance(320), 1);
});

test('ignoring the jump restores full speed while the pulse is still pending', () => {
  const { frame, advance, hint } = start();
  frame.emitters.rook = charging;
  assert.ok(advance(254) < 1);
  assert.equal(advance(303, 3.81), 1);
  assert.equal(hint(), null);
  frame.emitters = {};
  assert.ok(advance(319) < 1);
  assert.equal(hint().detail, 'Slipstream');
  assert.equal(advance(408, 3.81), 1);
});

test('without a draft the boost lesson still waits for throttle, speed and reserve', () => {
  const { lesson, frame, advance, hint } = start();
  frame.equipment.slots = [jump, blocked];
  assert.equal(advance(350), 1);
  frame.state.energy = 10;
  assert.equal(advance(700), 1);
  frame.state.energy = 100;
  frame.state.speed = 18;
  assert.equal(advance(730), 1);
  frame.state.speed = 90;
  frame.input.throttle = 0;
  assert.equal(advance(740), 1);
  frame.input.throttle = 1;
  assert.ok(advance(750) < 1);
  assert.equal(hint().detail, 'Boost');
  assert.equal(advance(850, 3.81), 1);
  assert.equal(advance(950), 1);
  lesson.reset();
  frame.state.boosting = true;
  assert.equal(advance(800), 1);
});

test('campaign gate layouts leave the original layout and Repulsor intact', () => {
  const layout = heatDevices(plan, 'training');
  assert.equal(layout[0].width, 14);
  assert.equal(layout[1], pulse);
  assert.deepEqual(heatDevices(plan, 'noncombat'), [gate, plan[2]]);
  assert.equal(heatDevices(plan)[0].width, 7);
});
