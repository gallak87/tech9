import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTROLLER_DEFAULTS,
  controllerSettings,
  actionLabel,
  rebind,
  glyphFamily,
  buttonName,
  setControllerGlyphs,
} from './bindings.js';
import {
  steeringAxis,
  sampleGamepad,
  createGamepadReader,
  readGamepad,
} from './gamepad.js';
import { menuIntent } from './menu-gamepad.js';
const device = () => ({
  id: 'test pad',
  index: 0,
  connected: true,
  mapping: 'standard',
  axes: [0, 0],
  buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
});

test('each preset maps independent analog throttle/brake and boost/airbrake buttons', () => {
  for (const [padLayout, throttle, brake, boost, airbrake] of [
    ['race', 7, 6, 0, 4],
    ['shoulders', 7, 6, 5, 4],
    ['arcade', 0, 6, 7, 4],
  ]) {
    const settings = { padLayout };
    for (const [action, index] of Object.entries({
      throttle,
      brake,
      boost,
      airbrake,
    })) {
      const pad = device();
      pad.buttons[index] = {
        value: action === 'throttle' || action === 'brake' ? 0.7 : 1,
        pressed: true,
      };
      assert.deepEqual(
        sampleGamepad(pad, settings),
        {
          throttle: 0,
          brake: 0,
          boost: false,
          airbrake: false,
          steer: 0,
          equipment1: false,
          equipment2: false,
          equipment3: false,
          equipment4: false,
          [action]: action === 'throttle' || action === 'brake' ? 0.7 : true,
        },
        `${padLayout} ${action}`,
      );
    }
    const pad = device();
    pad.buttons[12] = { value: 1, pressed: true };
    assert.deepEqual(
      sampleGamepad(pad, settings),
      {
        throttle: 0,
        brake: 0,
        boost: false,
        airbrake: false,
        steer: 0,
        equipment1: false,
        equipment2: false,
        equipment3: false,
        equipment4: false,
      },
      'camera never doubles as driving/recovery',
    );

    assert.equal(
      actionLabel(settings, true, 'throttle'),
      padLayout === 'arcade' ? 'A' : 'RT',
    );
  }
});
test('steering dead zone is symmetric, continuous outside its boundary and retains full lock', () => {
  for (const deadZone of [0, 0.15, 0.4]) {
    for (const sign of [-1, 1]) {
      assert.equal(steeringAxis(sign * deadZone, deadZone), 0);
      assert.equal(steeringAxis(sign, deadZone), sign);
      assert.ok(
        Math.abs(
          steeringAxis(sign * (deadZone + (1 - deadZone) / 2), deadZone) -
            sign * 0.5,
        ) < 1e-12,
      );
    }
  }
  assert.equal(steeringAxis(NaN), 0);
  assert.equal(steeringAxis(5), 1);
  assert.deepEqual(
    controllerSettings({
      padLayout: '__proto__',
      steeringDeadZone: '0',
    }),
    CONTROLLER_DEFAULTS,
  );
  assert.equal(
    controllerSettings({ steeringDeadZone: -1 }).steeringDeadZone,
    0,
  );
  assert.equal(
    controllerSettings({ steeringDeadZone: 4 }).steeringDeadZone,
    0.4,
  );
  const pad = device();
  pad.axes[0] = 0.5;
  assert.equal(
    menuIntent(pad).x,
    0,
    'driving adjustment does not change menu threshold',
  );
  pad.axes[0] = 1;
  assert.equal(
    menuIntent(pad, { stickNavigation: false }).x,
    0,
    'calibration never navigates with the test stick',
  );
  pad.buttons[15].pressed = true;
  assert.equal(
    menuIntent(pad, { stickNavigation: false }).x,
    1,
    'D-pad still edits during calibration',
  );
  assert.ok(sampleGamepad(pad, { steeringDeadZone: 0 }).steer > 0);
});
test('held buttons require release across resume, preset changes and reconnect', () => {
  let pad = device();
  let settings = { padLayout: 'race' };
  const reader = createGamepadReader(
    () => settings,
    () => pad,
  );
  reader.sample();
  pad.buttons[7] = { value: 1, pressed: true };
  assert.equal(reader.sample().throttle, 1);
  reader.clear();
  assert.equal(reader.sample().throttle, 0);
  settings = { padLayout: 'arcade' };
  assert.equal(reader.sample().boost, false);
  pad.buttons[7] = { value: 0, pressed: false };
  reader.sample();
  pad.buttons[7] = { value: 1, pressed: true };
  assert.equal(reader.sample().boost, true);
  pad = null;
  assert.equal(reader.sample().present, false);
  pad = device();
  pad.buttons[0] = { value: 1, pressed: true };
  assert.equal(reader.sample().throttle, 0);
  pad.buttons[0] = { value: 0, pressed: false };
  reader.sample();
  pad.buttons[0] = { value: 1, pressed: true };
  assert.equal(reader.sample().throttle, 1);
});
test('unsupported and missing gamepads are ignored consistently', () => {
  const navigatorDescriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    'navigator',
  );
  try {
    const unsupported = { ...device(), mapping: '' };
    const supported = device();
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { getGamepads: () => [unsupported, null, supported] },
    });
    assert.equal(readGamepad(), supported);
    globalThis.navigator.getGamepads = () => {
      throw new Error('Unavailable');
    };
    assert.equal(readGamepad(), null);
  } finally {
    if (navigatorDescriptor)
      Object.defineProperty(globalThis, 'navigator', navigatorDescriptor);
    else delete globalThis.navigator;
  }
});

test('a fresh-session clear observes the pad before throttle is held through countdown', () => {
  const pad = device();
  const reader = createGamepadReader(
    () => ({}),
    () => pad,
  );
  reader.clear();
  pad.buttons[7] = { value: 1, pressed: true };
  assert.equal(reader.sample().throttle, 1);
});

test('Four independent equipment buttons work across all driving presets', () => {
  for (const padLayout of ['race', 'shoulders', 'arcade']) {
    for (const [slot, index] of [
      2,
      3,
      1,
      padLayout === 'shoulders' ? 0 : 5,
    ].entries()) {
      const pad = device();
      pad.buttons[index] = { value: 1, pressed: true };
      const input = sampleGamepad(pad, { padLayout });
      assert.equal(input[`equipment${slot + 1}`], true);
      assert.equal(
        [1, 2, 3, 4].filter((i) => input[`equipment${i}`]).length,
        1,
      );
      assert.equal(input.throttle, 0);
      assert.equal(input.boost, false);
      assert.equal(input.airbrake, false);
      assert.equal(
        sampleGamepad(pad, { padLayout }, new Set([index]))[
          `equipment${slot + 1}`
        ],
        false,
      );
    }
  }
});

test('custom bindings swap atomically, validate and remain mode-specific', () => {
  const swap = rebind({}, true, false, 'airbrake', 5);
  assert.equal(swap.conflict, 'equipment4');
  const settings = controllerSettings(swap.changes);
  assert.equal(settings.padLayout, 'custom');
  assert.equal(actionLabel(settings, true, 'equipment4'), 'LB');
  assert.equal(actionLabel(settings, true, 'airbrake'), 'RB');
  assert.equal(actionLabel(settings, true, 'airbrake', true), 'B');
  assert.equal(rebind({}, true, false, 'boost', 9), null);
  assert.equal(rebind({}, false, false, 'boost', 'Escape'), null);
  assert.equal(rebind({}, true, true, 'steer', 'right').conflict, 'attitude');
  const pad = device();
  pad.buttons[5].pressed = true;
  assert.equal(sampleGamepad(pad, settings).airbrake, true);
  assert.equal(sampleGamepad(pad, settings).equipment4, false);
  const malformed = JSON.parse(JSON.stringify(settings));
  malformed.controllerBindings.race.equipment4 = 5;
  assert.equal(controllerSettings(malformed).padLayout, 'race');
  const keyboard = controllerSettings(
    rebind({}, false, false, 'boost', 'KeyJ').changes,
  );
  assert.equal(actionLabel(keyboard, false, 'equipment1Alt'), 'Shift');
  assert.equal(actionLabel(keyboard, false, 'boost'), 'J');
});
test('automatic and manual button icons match physical positions', () => {
  assert.equal(glyphFamily({}, 'Sony DualSense'), 'playstation');
  assert.equal(glyphFamily({}, 'Microsoft Xbox'), 'xbox');
  assert.equal(glyphFamily({}, 'USB Generic'), 'generic');
  assert.equal(buttonName(2, { glyphStyle: 'playstation' }), '□');
  assert.equal(buttonName(5, { glyphStyle: 'playstation' }), 'R1');
});
test('camera triggers once and recovery requires a fresh 650ms hold', () => {
  const pad = device(),
    reader = createGamepadReader(
      () => ({}),
      () => pad,
    );
  const commands = [];
  const read = (time) =>
    reader.sample((command) => commands.push(command), time);
  read(0);
  pad.buttons[12].pressed = true;
  read(10);
  read(50);
  pad.buttons[12].pressed = false;
  pad.buttons[13].pressed = true;
  read(100);
  read(749);
  assert.deepEqual(commands, ['camera']);
  read(750);
  read(1700);
  reader.clear();
  read(1800);
  read(2800);
  assert.deepEqual(commands, ['camera', 'restart']);
});

test('native physical origins affect automatic labels only, never game input', (t) => {
  t.after(() => setControllerGlyphs(null));
  setControllerGlyphs({ family: 'playstation', origins: { 0: 3, 4: 99 } });
  assert.equal(actionLabel({}, true, 'boost'), '△');
  assert.equal(actionLabel({}, true, 'airbrake'), 'L1');
  assert.equal(actionLabel({ glyphStyle: 'xbox' }, true, 'boost'), 'A');
  const pad = device();
  pad.buttons[0].pressed = true;
  assert.equal(sampleGamepad(pad).boost, true);
  setControllerGlyphs(null);
  assert.equal(actionLabel({}, true, 'boost'), 'A');
});
