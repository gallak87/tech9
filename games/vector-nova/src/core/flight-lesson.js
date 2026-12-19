import { actionLabel } from '../input/bindings.js';
import { canBoost } from '../physics/index.js';
import { COMBAT_RULES } from '../pickups/combat.js';

const readingTime = 3.8;
const approach = 105;
const boostGap = 400;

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

// Only a nearby rival charging this gate can teach the defensive jump.
// The player's own Repulsor cannot hit them.
function pulseIn(device, state, opponents, emitters) {
  let soonest = Infinity;
  for (const { specification, state: rival } of opponents) {
    const emitter = emitters[specification.id];
    if (emitter?.kind !== 'repulsor' || emitter.deviceId !== device.id)
      continue;
    const remaining = COMBAT_RULES.pulseDelay - emitter.elapsed;
    if (remaining <= 0) continue;
    const gap =
      rival.distance - state.distance + (rival.speed - state.speed) * remaining;
    if (
      Math.hypot(gap, rival.lateral - state.lateral) <= COMBAT_RULES.pulseRadius
    )
      soonest = Math.min(soonest, remaining);
  }
  return soonest;
}

const prompts = {
  jump: ['Repulsor incoming', 'Jump with', '#ffbc52'],
  slipstream: ['Slipstream', 'Press', '#70eaff'],
  boost: ['Boost', 'Hold', '#ffbc52'],
};

export function flightLesson(devices) {
  const gate = devices.find((d) => d.id === 'rise-aegis');
  const pulse = devices.find((d) => d.id === 'rise-repulsor');
  if (!gate || !pulse) return null;
  const done = new Set();
  let cue, elapsed, rate, binding, boostAt;
  function reset() {
    done.clear();
    cue = null;
    rate = 1;
    boostAt = pulse.distance + boostGap;
  }
  function complete(id) {
    done.add(id);
    if (cue !== id) return;
    cue = null;
    rate = 1;
  }
  function show(id, scale, action) {
    if (cue === id) return;
    cue = id;
    rate = scale;
    binding = action;
    elapsed = 0;
  }
  reset();
  return {
    reset,
    get rate() {
      return rate;
    },
    get finished() {
      return done.has('boost');
    },
    hint({ settings, gamepad, state }) {
      if (!cue) return null;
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
      const [detail, verb, accent] = prompts[cue];
      const key = actionLabel(settings, gamepad, binding).toUpperCase();
      return {
        phase: 'tap',
        detail,
        action: verb + ' ' + key + (cue === 'jump' ? '' : ' now'),
        accent,
        progress: 1 - elapsed / readingTime,
      };
    },
    event({ type, payload }) {
      if (type === 'pickup-activate' && payload.deviceId === gate.id)
        complete('shield');
      if (type === 'equipment-activate') complete(payload.kind);
      if (type === 'boost' && payload.active && cue === 'boost')
        complete('boost');
    },
    update(
      seconds,
      { state, input, equipment, grounded, opponents, emitters },
    ) {
      const { distance } = state;
      if (cue) {
        elapsed += seconds;
        if (elapsed >= readingTime) complete(cue);
      }
      if (done.has('boost')) return;
      if (!done.has('shield')) {
        if (distance < gate.distance) {
          if (distance >= gate.distance - approach) show('shield', 0.22);
          return;
        }
        complete('shield');
      }
      const slot = (id) =>
        equipment?.slots.findIndex(
          (item) => item?.id === id && item.remaining <= 0 && !item.blocked,
        ) ?? -1;
      const remaining =
        distance < pulse.distance + COMBAT_RULES.pulseRadius
          ? pulseIn(pulse, state, opponents, emitters)
          : Infinity;
      if (!done.has('jump')) {
        const jump = slot('jump');
        if (grounded && jump >= 0 && Number.isFinite(remaining)) {
          // Stretch the actual windup. Leave a few ticks to clear the road.
          show(
            'jump',
            Math.max(0.01, (remaining * 0.85) / readingTime),
            'equipment' + (jump + 1),
          );
          return;
        }
        if (cue !== 'jump' && distance < pulse.distance) return;
        complete('jump');
      }
      if (!done.has('slipstream')) {
        // A skipped or timed-out dodge must not tell the pilot to draft into a pulse.
        if (!cue && Number.isFinite(remaining)) return;
        const draft = slot('slipstream');
        if (
          grounded &&
          draft >= 0 &&
          distance >= pulse.distance &&
          distance < boostAt
        ) {
          show('slipstream', 0.18, 'equipment' + (draft + 1));
          boostAt = distance + boostGap;
          return;
        }
        if (!cue && distance < boostAt) return;
        complete('slipstream');
      }
      if (distance < boostAt && cue !== 'boost') return;
      if (state.boosting) complete('boost');
      else if (canBoost(state, input)) show('boost', 0.22, 'boost');
      else if (cue === 'boost') complete('boost');
    },
  };
}
