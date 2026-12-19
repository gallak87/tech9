import { actionLabel } from '../input/bindings.js';

const readingTime = 2.8;
const approach = 105;

// The same layout feeds presentation, player physics and AI. Never mutate a
// level's shared plan or change its Quick Race version.
export function heatDevices(devices, preset) {
  if (preset === 'training')
    return devices.map((d) =>
      d.id === 'rise-aegis' ? { ...d, lateral: 2, width: 14 } : d,
    );
  if (preset === 'noncombat')
    return devices.filter((d) => ['vector', 'aegis'].includes(d.type));
  return devices;
}

// Countdown, pause, menus and the hidden tab don't spend the reading budget.
// Each cue has a single window, even if the pilot stops or misses the gate.
export function flightLesson(gate) {
  let shieldDone, slipDone, cue, elapsed;
  function close() {
    if (cue === 'shield') shieldDone = true;
    if (cue === 'slipstream') slipDone = true;
    cue = null;
    elapsed = 0;
  }
  function reset() {
    close();
    shieldDone = !gate;
    slipDone = false;
  }
  reset();
  return {
    reset,
    get rate() {
      return cue === 'slipstream' ? 0.24 : cue ? 0.32 : 1;
    },
    hint({ settings, gamepad, state }) {
      if (cue === 'shield')
        return {
          phase: 'prepare',
          detail: 'Fly through green gate',
          action: 'Get a shield',
          accent: '#55f2b4',
          progress: Math.max(
            0,
            1 - (gate.distance - state.distance) / approach,
          ),
        };
      if (cue === 'slipstream')
        return {
          phase: 'tap',
          detail: 'Slipstream',
          action:
            'Press ' +
            actionLabel(settings, gamepad, 'equipment1').toUpperCase() +
            ' now',
          accent: '#70eaff',
          progress: 1 - elapsed / readingTime,
        };
      return null;
    },
    event({ type, payload }) {
      if (type === 'pickup-activate' && payload.deviceId === gate?.id) {
        shieldDone = true;
        if (cue === 'shield') close();
      }
      if (type === 'equipment-activate' && payload.kind === 'slipstream') {
        slipDone = true;
        if (cue === 'slipstream') close();
      }
    },
    update(seconds, distance, slot) {
      if (!shieldDone && distance >= gate.distance) {
        shieldDone = true;
        if (cue === 'shield') close();
      }
      if (!shieldDone && distance >= gate.distance - approach) cue = 'shield';
      if (
        !slipDone &&
        (cue === 'slipstream' || distance >= (gate?.distance ?? 245) + 40)
      ) {
        const ready =
          slot?.id === 'slipstream' && slot.remaining <= 0 && !slot.blocked;
        if (distance > 1250 || (cue && !ready)) {
          slipDone = true;
          if (cue) close();
        } else if (!cue && ready) cue = 'slipstream';
      }
      if (!cue) return;
      elapsed += seconds;
      if (elapsed >= readingTime) close();
    },
  };
}
