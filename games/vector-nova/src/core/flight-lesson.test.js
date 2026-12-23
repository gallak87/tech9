import assert from 'node:assert/strict';
import test from 'node:test';
import { flightGuide, flightLesson, heatDevices } from './flight-lesson.js';
import { createEquipmentSystem } from '../equipment/runtime.js';
import { rebind } from '../input/bindings.js';
import { flightHint } from '../ui/action-hint.js';
import { COMBAT_RULES } from '../pickups/combat.js';

const gate = {
  id: 'rise-aegis',
  distance: 245,
  lateral: 6,
  width: 7,
  type: 'aegis',
};
const pulse = { id: 'rise-repulsor', distance: 300, type: 'repulsor' };
const strip = {
  id: 'departure-vector',
  type: 'vector',
  distance: 70,
  length: 54,
};
const plan = [gate, pulse, strip];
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

test('countdown shows the current throttle binding without slowing the launch', () => {
  const { lesson, hint, advance } = start();
  const countdown = (gamepad, settings = { glyphStyle: 'xbox' }) =>
    lesson.hint({ mode: 'countdown', gamepad, settings });
  assert.equal(countdown(false).action, 'Hold W');
  assert.equal(
    flightHint(lesson, { mode: 'countdown', touch: true, settings: {} }).action,
    'Hold Go',
  );
  assert.equal(countdown(true).action, 'Hold RT');
  assert.equal(
    countdown(true, { glyphStyle: 'playstation' }).action,
    'Hold R2',
  );
  const keyboard = rebind({}, false, false, 'throttle', 'KeyI').changes;
  const pad = rebind({}, true, false, 'throttle', 5).changes;
  assert.equal(countdown(false, keyboard).action, 'Hold I');
  assert.equal(
    countdown(true, { ...pad, glyphStyle: 'xbox' }).action,
    'Hold RB',
  );
  assert.equal(lesson.rate, 1);
  assert.equal(advance(-48), 1);
  assert.equal(hint(), null);
});

test('the strip cue clears on contact, a missed entry or timeout and resets for a retry', () => {
  const { lesson, hint, advance } = start();
  assert.ok(advance(0) < 1);
  assert.equal(hint().detail, 'Boost strip');
  assert.equal(hint().action, 'Fly over the arrows');
  const progress = hint().progress;
  assert.ok(advance(35) < 1);
  assert.ok(hint().progress > progress);
  lesson.event({ type: 'pickup-activate', payload: { deviceId: strip.id } });
  assert.equal(lesson.rate, 1);
  assert.equal(hint(), null);
  assert.equal(advance(40), 1);
  assert.ok(advance(150) < 1);
  assert.equal(hint().action, 'Get a shield');
  lesson.reset();
  assert.ok(advance(10) < 1);
  assert.equal(advance(43), 1);
  assert.equal(hint(), null);
  lesson.reset();
  assert.ok(advance(10) < 1);
  assert.equal(advance(10, 3.81), 1);
  assert.equal(advance(20), 1);
});

test('shield, defensive jump, grounded draft and boost follow the player and active bindings', () => {
  const { lesson, frame, advance, hint, activate } = start();
  assert.equal(advance(100), 1);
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
  assert.equal(
    flightHint(lesson, { touch: true, settings: {} }).action,
    'Tap Jump',
  );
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
  assert.equal(advance(410, 0.1), 1);
  assert.equal(advance(640, 1.8), 1);
  assert.equal(hint(), null);
  assert.ok(advance(665, 0.11) < 1);
  assert.equal(hint().action, 'Press E now');
  const touch = flightHint(lesson, { touch: true, settings: {} });
  assert.equal(touch.detail, 'Close the gap');
  assert.equal(touch.action, 'Tap Slipstream');
  assert.equal(hint(true).action, 'Press Y now');
  activate('slipstream');
  assert.equal(lesson.rate, 1);
  assert.equal(advance(670), 1);
  assert.equal(advance(775, 0.74), 1);
  assert.ok(advance(780, 0.02) < 1);
  assert.equal(hint().action, 'Hold SHIFT now');
  assert.equal(
    flightHint(lesson, { touch: true, settings: {} }).action,
    'Slide up to Boost',
  );
  assert.equal(hint(true).action, 'Hold A now');
  const remap = rebind({}, false, false, 'boost', 'Space').changes;
  assert.equal(hint(false, remap).action, 'Hold SPACE now');
  lesson.event({ type: 'boost', payload: { active: true } });
  assert.equal(lesson.rate, 1);
  assert.equal(hint(), null);
  assert.equal(advance(1140), 1);
});

test('a late opening survives the delay, rechecks the target and resets on restart', () => {
  const { lesson, frame, advance, hint } = start();
  frame.equipment.slots = [jump, blocked];
  assert.equal(advance(500), 1);
  frame.equipment.slots = [jump, draft];
  assert.equal(advance(680, 1), 1);
  frame.equipment.slots = [jump, blocked];
  assert.equal(advance(810, 1), 1);
  assert.equal(hint(), null);
  frame.equipment.slots = [jump, draft];
  assert.ok(advance(850) < 1);
  assert.equal(hint().detail, 'Slipstream');
  lesson.reset();
  assert.equal(advance(400, 1), 1);
  assert.equal(hint(), null);
});

test('Boost waits for the real Slipstream surge to end, not for the whole cooldown', () => {
  const { lesson, frame, advance, hint } = start();
  const gear = createEquipmentSystem({
    motion: {},
    combat: { draftTarget: () => 'rook' },
  });
  const state = { ...frame.state, equipment: ['jump', 'slipstream'] };
  gear.reset({ state });
  frame.equipment = gear.hud(state);
  assert.ok(advance(400, 2) < 1);
  const step = (seconds, pressed = false) => {
    const { events } = gear.beforeStep(state, { equipment2: pressed }, seconds);
    for (const event of events) lesson.event(event);
    frame.equipment = gear.hud(state);
  };
  step(0, true);
  step(3);
  assert.equal(advance(900, 3), 1);
  assert.equal(hint(), null);
  step(1);
  assert.ok(frame.equipment.slots[1].remaining > 0);
  assert.equal(advance(1080, 1), 1);
  assert.equal(advance(1210, 0.74), 1);
  assert.ok(advance(1214, 0.02) < 1);
  assert.equal(hint().detail, 'Boost');
});

test('a long jump can land beyond the fallback and still gets two seconds on the road', () => {
  const { frame, advance, hint, activate } = start();
  frame.emitters.rook = charging;
  assert.ok(advance(260) < 1);
  activate('jump');
  frame.emitters = {};
  frame.grounded = false;
  assert.equal(advance(270, 2.5), 1);
  frame.grounded = true;
  frame.equipment.slots = [jump, blocked];
  assert.equal(advance(705, 1.5), 1);
  frame.equipment.slots = [jump, draft];
  assert.equal(advance(790, 0.49), 1);
  assert.ok(advance(795, 0.02) < 1);
  assert.equal(hint().detail, 'Slipstream');
});

test('a late Slipstream immediately cancels a fallback boost cue', () => {
  const { frame, advance, hint, activate } = start();
  frame.equipment.slots = [jump, blocked];
  assert.ok(advance(710) < 1);
  assert.equal(hint().detail, 'Boost');
  activate('slipstream');
  assert.equal(hint(), null);
  frame.equipment.slots = [jump, { ...draft, active: 2, remaining: 16 }];
  assert.equal(advance(1010, 2), 1);
  frame.equipment.slots = [jump, { ...draft, active: 0, remaining: 14 }];
  assert.equal(advance(1410, 2), 1);
  assert.ok(advance(1550, 0.75) < 1);
  assert.equal(hint().detail, 'Boost');
});

test('a close pass before the gate still gives time to jump the real pulse from behind', () => {
  const { frame, hint, advance } = start();
  const rival = frame.opponents[0];
  rival.specification.id = 'pike';
  rival.state.distance = 290;
  assert.equal(advance(302), 1);
  assert.equal(hint(), null);
  rival.state.distance = 300;
  frame.emitters.pike = charging;
  assert.ok(advance(315) < 1);
  assert.equal(hint().detail, 'Repulsor incoming');
});

test('the guide follows the flight speed during a hop and releases on activation, reset or timeout', () => {
  let used = false;
  const guide = flightGuide([strip, { ...pulse, lateral: -6 }], () => used);
  const rival = { distance: 520, speed: 160 };
  const player = { distance: 260, lateral: 2, speed: 165 };
  assert.equal(guide.plan({ ...rival, distance: 295 }, player, 3).lane, -6);
  const airborne = guide.plan(rival, player, 5, { grounded: false });
  assert.ok(airborne.speed >= player.speed);
  assert.equal(airborne.lane, player.lateral);
  assert.equal(guide.plan(rival, { ...player, resetCount: 1 }, 5), null);
  assert.equal(guide.plan(rival, player, 12), null);
  assert.equal(guide.plan({ ...rival, distance: 1200 }, player, 7), null);
  used = true;
  assert.equal(guide.plan(rival, player, 5), null);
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
  assert.ok(advance(345, 2) < 1);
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
  assert.equal(advance(319, 1), 1);
  assert.ok(advance(449, 1) < 1);
  assert.equal(hint().detail, 'Slipstream');
  assert.equal(advance(538, 3.81), 1);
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
