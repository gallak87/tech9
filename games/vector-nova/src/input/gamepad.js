import { bindings, CONTROLLER_DEFAULTS } from './bindings.js';
export function readGamepad() {
  try {
    return (
      [...navigator.getGamepads()].find(
        (pad) => pad?.connected && pad.mapping === 'standard',
      ) ?? null
    );
  } catch {
    return null;
  }
}
export function stickAxis(value) {
  return Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
}
export function steeringAxis(
  value,
  deadZone = CONTROLLER_DEFAULTS.steeringDeadZone,
) {
  const x = stickAxis(value);
  const threshold = Number.isFinite(deadZone)
    ? Math.max(0, Math.min(0.4, deadZone))
    : 0.15;
  return Math.abs(x) <= threshold
    ? 0
    : (Math.sign(x) * (Math.abs(x) - threshold)) / (1 - threshold);
}
function buttonValue(button) {
  return Number.isFinite(button?.value)
    ? Math.max(0, Math.min(1, button.value))
    : Number(!!button?.pressed);
}
export function sampleGamepad(
  pad,
  settings = {},
  blocked = new Set(),
  freestyle = false,
) {
  const preset = bindings(settings, true, freestyle);
  const value = (index) =>
    blocked.has(index) ? 0 : buttonValue(pad?.buttons[index]);
  const pressed = (index) =>
    !blocked.has(index) &&
    (!!pad?.buttons[index]?.pressed || value(index) > 0.5);
  const stick = preset.attitude === 'left' ? 0 : 2;
  return {
    ...(freestyle
      ? {
          aerialStickX: steeringAxis(
            pad?.axes[stick],
            settings.steeringDeadZone,
          ),
          aerialStickY: steeringAxis(
            pad?.axes[stick + 1],
            settings.steeringDeadZone,
          ),
          spinLeft: pressed(preset.spinLeft),
          spinRight: pressed(preset.spinRight),
        }
      : {}),
    steer: steeringAxis(
      pad?.axes[preset.steer === 'left' ? 0 : 2],
      settings.steeringDeadZone,
    ),
    throttle: value(preset.throttle),
    brake: value(preset.brake),
    boost: pressed(preset.boost),
    airbrake: pressed(preset.airbrake),
    equipment1: !freestyle && pressed(preset.equipment1),
    equipment2: !freestyle && pressed(preset.equipment2),
    equipment3: !freestyle && pressed(preset.equipment3),
    equipment4: !freestyle && pressed(preset.equipment4),
  };
}
// A held menu/trigger button must be released before it can drive after a
// context switch or reconnect. Countdown-to-green does not clear this reader.
export function createGamepadReader(
  getSettings = () => ({}),
  read = readGamepad,
  freestyle = false,
) {
  const blocked = new Set();
  let identity = null,
    camera = false,
    recovery = null;

  function blockHeld(pad) {
    blocked.clear();
    camera = false;
    recovery = null;
    pad?.buttons.forEach((button, index) => {
      if (button.pressed || buttonValue(button) > 0.05) blocked.add(index);
    });
  }
  return {
    clear() {
      const pad = read();
      blockHeld(pad);
      identity = pad ? `${pad.index}:${pad.id}` : null;
    },
    sample(command, now = performance.now()) {
      const pad = read();
      const next = pad ? `${pad.index}:${pad.id}` : null;
      if (identity !== next) {
        blockHeld(pad);
        identity = next;
      }
      for (const index of blocked) {
        const button = pad?.buttons[index];
        if (!button?.pressed && buttonValue(button) <= 0.05)
          blocked.delete(index);
      }
      const settings = getSettings();
      if (command) {
        const layout = bindings(settings, true, freestyle);
        const held = (index) =>
          !blocked.has(index) && !!pad?.buttons[index]?.pressed;
        const cycle = held(layout.camera);
        if (cycle && !camera) command('camera');
        camera = cycle;
        if (!held(layout.restart)) recovery = null;
        else if (recovery === null) recovery = now;
        else if (now - recovery >= 650) {
          recovery = Infinity;
          command('restart');
        }
      }
      return {
        present: !!pad,
        ...sampleGamepad(pad, settings, blocked, freestyle),
      };
    },
  };
}
