import { bindings, setDevice, slots, usingPad } from './bindings.js';
import { createGamepadReader } from './gamepad.js';
import { createTouchControls } from './touch.js';

// Course maneuvers still receive the original button press and release.
export function canUseRoadAirbrake(support, freestyle) {
  return Boolean(
    !freestyle &&
    support?.grounded &&
    !support.recovering &&
    !support.airbrakeOverride,
  );
}

// At 120 Hz, full lock takes ten ticks (eight with the road airbrake).
// Spend only the time needed to unwind before building the opposite lock.
export function advanceSteering(steer, target, dt, airbrake = false) {
  const unwind = 20;
  if (steer * target < 0 && Math.abs(steer) <= unwind * dt) {
    dt -= Math.abs(steer) / unwind;
    steer = 0;
  }
  const delta = target - steer;
  const step = (steer * delta < 0 ? unwind : airbrake ? 15 : 12) * dt;
  if (Math.abs(delta) <= step + 1e-10) return target;
  const next = steer + Math.sign(delta) * step;
  return Math.abs(next) < 1e-10 ? 0 : next;
}

export function createInput(
  onCommand,
  onBlur,
  getSettings,
  { freestyle = false } = {},
) {
  const gamepad = createGamepadReader(getSettings, undefined, freestyle);
  const keys = new Set(),
    abort = new AbortController();
  let enabled = true,
    connected = false;
  const touch = createTouchControls(abort.signal, () => enabled);
  let touchHints = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  window.addEventListener(
    'pointerdown',
    (event) => {
      touchHints = event.pointerType === 'touch';
      if (touchHints) setDevice(false);
    },
    { capture: true, signal: abort.signal },
  );
  const keyboard = () => bindings(getSettings?.(), false, freestyle);
  // Null means no tap. Zero is an intentional neutral counterthrust.
  const equipmentPulses = slots.map(() => null);
  const equipmentPointers = new Set();
  const keyboardSteer = (layout) => {
    const down = (action) =>
      keys.has(layout[action]) || keys.has(layout[action + 'Alt']);
    return Number(down('right')) - Number(down('left'));
  };
  function queueEquipment(slot) {
    equipmentPulses[slot] = keyboardSteer(keyboard()) || touch.sample().steer;
  }
  let steer = 0;
  const resetSteering = () => {
    steer = 0;
  };
  const clear = () => {
    resetSteering();
    equipmentPulses.fill(null);
    equipmentPointers.clear();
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
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const layout = keyboard();
      const action = Object.keys(layout)
        .find((name) => layout[name] === e.code)
        ?.replace(/Alt$/, '');
      if (action) {
        touchHints = false;
        e.preventDefault();
        if (e.repeat) return;
        keys.add(e.code);
        const slot = slots.indexOf(action);
        if (slot >= 0) queueEquipment(slot);
        if (action === 'camera' || action === 'restart') onCommand(action);
      } else if (!e.repeat) {
        if (e.code === 'Escape') onCommand('pause');
        if (e.code === 'Enter' && !e.target.matches('button'))
          onCommand('start');
      }
    },
    { signal: abort.signal },
  );
  window.addEventListener('keyup', (e) => keys.delete(e.code), {
    signal: abort.signal,
  });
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
  return {
    clear,
    resetSteering,
    // Only live input ramps. Course assists never feed back into the stick.
    stepSteering(target, dt, airbrake) {
      steer = advanceSteering(steer, target, dt, airbrake);
      return steer;
    },
    activateEquipment(slot, held) {
      if (held === false) return equipmentPointers.delete(slot);
      if (
        enabled &&
        !freestyle &&
        Number.isInteger(slot) &&
        slot >= 0 &&
        slot < equipmentPulses.length
      ) {
        queueEquipment(slot);
        if (held) equipmentPointers.add(slot);
      }
    },
    consumeEquipment() {
      equipmentPulses.fill(null);
    },
    setEnabled(value) {
      enabled = value;
      if (!value) clear();
    },
    get gamepadPresent() {
      return connected;
    },
    get usingGamepad() {
      return usingPad();
    },
    get usingTouch() {
      return touchHints && !usingPad();
    },
    sample(driving = false, directionalSlot = -1) {
      const layout = keyboard();
      const down = (action) =>
        keys.has(layout[action]) || keys.has(layout[action + 'Alt']);
      const t = touch.sample();
      const i = {
        throttle: down('throttle') ? 1 : t.throttle,
        brake: down('brake') ? 1 : t.brake,
        steer: keyboardSteer(layout) || t.steer,
        boost: down('boost') || t.boost,
        airbrake: down('airbrake') || t.airbrake,
        ...Object.fromEntries(
          slots.map((action, index) => [
            action,
            down(action) ||
              equipmentPulses[index] !== null ||
              equipmentPointers.has(index),
          ]),
        ),
      };
      const pad = gamepad.sample(
        enabled && driving && !document.hidden ? onCommand : null,
      );
      connected = pad.present;
      if (enabled && !document.hidden) {
        if (pad.steer) i.steer = pad.steer;
        i.throttle = Math.max(i.throttle, pad.throttle);
        i.brake = Math.max(i.brake, pad.brake);
        i.boost ||= pad.boost;
        i.airbrake ||= pad.airbrake;
        for (let slot = 1; slot <= slots.length; slot++)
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
              Number(down('pitchDown')) -
                Number(down('pitchUp')) -
                (pad.aerialStickY ?? 0),
            )
          : 0;
        i.aerialRoll = active
          ? clamp(
              Number(down('rollRight')) -
                Number(down('rollLeft')) +
                (pad.aerialStickX ?? 0),
            )
          : 0;
        // Positive local yaw turns the nose left in the rear chase view.
        i.aerialYaw = active
          ? clamp(
              Number(down('spinLeft')) -
                Number(down('spinRight')) +
                Number(pad.spinLeft) -
                Number(pad.spinRight),
            )
          : 0;
        // These buttons belong to attitude control in this discipline. No
        // keyboard pulse, touch activation or pad input can arm equipment.
        for (let slot = 1; slot <= slots.length; slot++)
          i[`equipment${slot}`] = false;
      }
      // Save the raw direction before the live steering ramp. A quick chord
      // can be released entirely between two frames, or reverse a held turn.
      if (directionalSlot >= 0 && i[slots[directionalSlot]])
        i.equipmentSteer = equipmentPulses[directionalSlot] ?? i.steer;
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
