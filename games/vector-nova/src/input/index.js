import { EQUIPMENT_CONTROLS } from '../equipment/controls.js';
import { createGamepadReader } from './gamepad.js';
import { createTouchControls } from './touch.js';

export function createInput(
  onCommand,
  onBlur,
  getSettings,
  { freestyle = false } = {},
) {
  const gamepad = createGamepadReader(getSettings, undefined, freestyle);
  const keys = new Set(),
    abort = new AbortController();
  let gamepadPresent = false,
    enabled = true;
  const touch = createTouchControls(abort.signal, () => enabled);
  const codes = [
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'KeyW',
    'KeyA',
    'KeyS',
    'KeyD',
    'ShiftLeft',
    'ShiftRight',
    'Space',
    ...(freestyle
      ? ['KeyQ', 'KeyE']
      : EQUIPMENT_CONTROLS.flatMap(({ keys }) => keys)),
  ];
  const equipmentPulses = EQUIPMENT_CONTROLS.map(() => false);
  let steer = 0;
  const resetSteering = () => {
    steer = 0;
  };
  const clear = () => {
    resetSteering();
    equipmentPulses.fill(false);
    keys.clear();
    touch.clear();
    gamepad.clear();
  };
  window.addEventListener(
    'keydown',
    (e) => {
      if (!enabled || e.defaultPrevented) return;
      if (e.target.closest('input,select,textarea,summary')) return;
      if (e.code === 'Space' && e.target.matches('button')) return;
      if (codes.includes(e.code)) {
        const slot = freestyle
          ? -1
          : EQUIPMENT_CONTROLS.findIndex(({ keys }) => keys.includes(e.code));
        if (slot >= 0 && (e.altKey || e.ctrlKey || e.metaKey)) return;
        e.preventDefault();
        keys.add(e.code);
        if (slot >= 0 && !e.repeat) equipmentPulses[slot] = true;
      }
      if (!e.repeat) {
        const commands = {
          Escape: 'pause',
          KeyR: 'restart',
          Enter: 'start',
          KeyC: 'camera',
        };
        if (
          commands[e.code] &&
          !(e.code === 'Enter' && e.target.matches('button'))
        )
          onCommand(commands[e.code]);
      }
    },
    { signal: abort.signal },
  );
  window.addEventListener('keyup', (e) => keys.delete(e.code), {
    signal: abort.signal,
  });
  window.addEventListener(
    'vn-camera-toggle',
    () => {
      if (enabled && !document.hidden) onCommand('camera');
    },
    { signal: abort.signal },
  );
  window.addEventListener('resize', () => touch.clear(), {
    signal: abort.signal,
  });
  window.addEventListener(
    'blur',
    () => {
      clear();
      onBlur();
    },
    { signal: abort.signal },
  );
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        clear();
        onBlur();
      }
    },
    { signal: abort.signal },
  );
  const down = (...k) => k.some((v) => keys.has(v));
  const drivingKey = (letter, arrow) =>
    down(letter) || (!freestyle && down(arrow));
  return {
    clear,
    resetSteering,
    // Take about 110 ms to turn fully and 67 ms to unwind. Small stick
    // corrections pass through immediately. Keep course assists out of this
    // value so their corrections never feed back into the driver's input.
    stepSteering(target, dt) {
      const delta = target - steer;
      const step = (steer * delta < 0 ? 15 : 9) * dt;
      steer =
        Math.abs(delta) <= step ? target : steer + Math.sign(delta) * step;
      return steer;
    },
    activateEquipment(slot) {
      if (
        enabled &&
        !freestyle &&
        Number.isInteger(slot) &&
        slot >= 0 &&
        slot < equipmentPulses.length
      )
        equipmentPulses[slot] = true;
    },
    consumeEquipment() {
      equipmentPulses.fill(false);
    },
    setEnabled(value) {
      enabled = value;
      if (!value) clear();
    },
    get gamepadPresent() {
      return gamepadPresent;
    },
    sample() {
      const t = touch.sample();
      let i = {
        throttle: drivingKey('KeyW', 'ArrowUp') ? 1 : t.throttle,
        brake: drivingKey('KeyS', 'ArrowDown') ? 1 : t.brake,
        steer:
          Number(drivingKey('KeyD', 'ArrowRight')) -
            Number(drivingKey('KeyA', 'ArrowLeft')) || t.steer,
        boost: down('ShiftLeft', 'ShiftRight') || t.boost,
        airbrake: down('Space') || t.airbrake,
        ...Object.fromEntries(
          EQUIPMENT_CONTROLS.map(({ keys }, i) => [
            `equipment${i + 1}`,
            down(...keys) || equipmentPulses[i],
          ]),
        ),
      };
      const pad = gamepad.sample();
      gamepadPresent = pad.present;
      if (enabled && !document.hidden) {
        if (pad.steer) i.steer = pad.steer;
        i.throttle = Math.max(i.throttle, pad.throttle);
        i.brake = Math.max(i.brake, pad.brake);
        i.boost ||= pad.boost;
        i.airbrake ||= pad.airbrake;
        for (let slot = 1; slot <= EQUIPMENT_CONTROLS.length; slot++)
          i[`equipment${slot}`] ||= pad[`equipment${slot}`];
      }
      if (freestyle) {
        const active = enabled && !document.hidden;
        const clamp = (value) => Math.max(-1, Math.min(1, value));
        // Driving and attitude stay separate for the entire discipline. The
        // flight controller ignores attitude on support, so a held arrow can
        // never turn into steering when the ship touches down.
        // Pulling down/back raises the nose; pushing up pitches forward.
        i.aerialPitch = active
          ? clamp(
              Number(down('ArrowUp')) -
                Number(down('ArrowDown')) -
                (pad.aerialStickY ?? 0),
            )
          : 0;
        i.aerialRoll = active
          ? clamp(
              Number(down('ArrowRight')) -
                Number(down('ArrowLeft')) +
                (pad.aerialStickX ?? 0),
            )
          : 0;
        // Positive local yaw turns the nose left in the rear chase view.
        i.aerialYaw = active
          ? clamp(
              Number(down('KeyQ')) -
                Number(down('KeyE')) +
                Number(pad.equipment1) -
                Number(pad.equipment2),
            )
          : 0;
        // These buttons belong to attitude control in this discipline. No
        // keyboard pulse, touch activation or pad input can arm equipment.
        for (let slot = 1; slot <= EQUIPMENT_CONTROLS.length; slot++)
          i[`equipment${slot}`] = false;
      }
      // Equipment taps survive observation and frames without a physics tick.
      return i;
    },
    bindTouch(root) {
      touch.bind(root);
    },
    dispose() {
      clear();
      abort.abort();
    },
  };
}
