import { actionLabel } from '../input/bindings.js';
import { canBoost } from '../physics/index.js';
import { COMBAT_RULES } from '../pickups/combat.js';
import { deviceCSSColor } from '../pickups/theme.js';
import { equipmentLabel } from '../progression/catalog.js';

const readingTime = 3.8;
const stripApproach = 48;
const approach = 105;
const draftDelay = 2;
const boostGap = 400;
const boostDelay = 0.75;
const guideId = 'pike';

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

// Give one existing driver a launch line and a drafting line. The same
// steering, reserve, collisions and propulsion still apply to this ship.
export function flightGuide(devices, usedSlipstream) {
  const strip = devices.find((d) => d.id === 'departure-vector');
  const pulse = devices.find((d) => d.id === 'rise-repulsor');
  if (!strip || !pulse) return null;
  return {
    racer: guideId,
    reservedGate: pulse.id,
    plan(state, player, time, pose) {
      if (
        !player ||
        time > 11 ||
        state.distance > pulse.distance + 750 ||
        state.resetCount ||
        player.resetCount ||
        usedSlipstream()
      )
        return null;
      const gap = state.distance - player.distance;
      const launching = state.distance < strip.distance - strip.length / 2;
      const lane =
        state.distance < pulse.distance ? pulse.lateral : player.lateral;
      // Pike reaches the strip first. Hold that momentum while a boosting
      // player catches the same strip, or the pilot can outrun the draft.
      if (!launching && player.boosting && player.distance < strip.distance)
        return { lane, speed: state.speed, boost: true };
      // Give the pilot a quarter second of room at speed, keeping Pike
      // close enough to teach the pulse and the draft.
      const lead = launching
        ? player.boosting
          ? 38
          : 16
        : Math.max(43, Math.min(80, player.speed * 0.25));
      // A hesitant start should not send the guide across the strip alone.
      const minimum = launching ? Math.min(28, player.speed + 12) : 95;
      // Checkpoint distance stays pinned at takeoff during a Jump Drive hop.
      const speed =
        pose?.grounded === false
          ? player.speed + 10
          : Math.max(minimum, player.speed + (lead - gap) * 1.6);
      const boost = player.boosting || (!launching && speed > state.speed + 2);
      return { lane, speed, boost };
    },
  };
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
  jump: ['Repulsor incoming', `${equipmentLabel('jump')} with`, '#ffbc52'],
  slipstream: [equipmentLabel('slipstream'), 'Press', '#70eaff'],
  boost: ['Boost', 'Hold', '#ffbc52'],
};

export function flightLesson(devices) {
  const strip = devices.find((d) => d.id === 'departure-vector');
  const stripEntry = strip && strip.distance - strip.length / 2;
  const gate = devices.find((d) => d.id === 'rise-aegis');
  const pulse = devices.find((d) => d.id === 'rise-repulsor');
  if (!gate || !pulse) return null;
  const done = new Set();
  let cue, elapsed, rate, binding, draftWait, boostAt, boostWait;
  function reset() {
    done.clear();
    clearCue();
    draftWait = null;
    boostWait = null;
    boostAt = pulse.distance + boostGap;
  }
  function complete(id) {
    done.add(id);
    if (cue === id) clearCue();
  }
  function clearCue() {
    cue = null;
    rate = 1;
  }
  function waitForSlipstream() {
    boostAt = null;
    boostWait = null;
    if (cue === 'boost') clearCue();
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
    hint({ mode, settings, gamepad, state }) {
      if (mode === 'countdown')
        return {
          phase: 'prepare',
          detail: 'Accelerate',
          action:
            'Hold ' + actionLabel(settings, gamepad, 'throttle').toUpperCase(),
          accent: '#70eaff',
        };
      if (!cue) return null;
      if (cue === 'strip')
        return {
          phase: 'prepare',
          detail: 'Boost strip',
          action: 'Fly over the arrows',
          accent: deviceCSSColor('vector'),
          progress: Math.max(
            0,
            1 - (stripEntry - state.distance) / stripApproach,
          ),
        };
      if (cue === 'shield')
        return {
          phase: 'prepare',
          detail: 'Fly through green gate',
          action: 'Get a shield',
          accent: deviceCSSColor('aegis'),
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
      if (type === 'pickup-activate') {
        if (strip && payload.deviceId === strip.id) complete('strip');
        if (payload.deviceId === gate.id) complete('shield');
      }
      if (type === 'equipment-activate') {
        complete(payload.kind);
        if (payload.kind === 'jump') draftWait = draftDelay;
        if (payload.kind === 'slipstream') waitForSlipstream();
      }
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
      if (strip && !done.has('strip')) {
        if (distance < stripEntry) {
          if (distance >= stripEntry - stripApproach) show('strip', 0.22);
          return;
        }
        complete('strip');
      }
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
        // A boosted launch can put the player through the gate just ahead
        // of the guide. Its pulse can still catch them from behind.
        if (
          cue !== 'jump' &&
          distance < pulse.distance + COMBAT_RULES.pulseRadius &&
          (distance < pulse.distance ||
            opponents.some(
              ({ specification, state }) =>
                specification.id === guideId && state.distance < pulse.distance,
            ))
        )
          return;
        complete('jump');
      }
      if (!done.has('slipstream')) {
        // A skipped or timed-out dodge must not tell the pilot to draft into a pulse.
        if (!cue && Number.isFinite(remaining)) return;
        const draft = slot('slipstream');
        const canDraft = grounded && draft >= 0 && distance >= pulse.distance;
        // Give the pilot two seconds of normal racing after landing, even
        // if a fast hop carries them past the fallback. Without a jump,
        // start the clock at the first real opening.
        if (draftWait === null && canDraft && distance < boostAt)
          draftWait = draftDelay;
        if (draftWait > 0) {
          if (!grounded) return;
          draftWait -= seconds;
          if (draftWait > 0) return;
          boostAt = distance + boostGap;
        }
        if (canDraft && distance < boostAt) {
          show('slipstream', 0.18, 'equipment' + (draft + 1));
          boostAt = distance + boostGap;
          return;
        }
        if (!cue && distance < boostAt) return;
        complete('slipstream');
      }
      // Cooldown counts down during the surge too. Only the active timer
      // tells us when Slipstream has actually handed control back.
      if (
        equipment?.slots.some(
          (item) => item?.id === 'slipstream' && item.active > 0,
        )
      ) {
        waitForSlipstream();
        return;
      }
      if (boostAt === null) {
        boostWait = boostWait === null ? boostDelay : boostWait - seconds;
        if (boostWait > 0) return;
      } else if (distance < boostAt && cue !== 'boost') return;
      if (state.boosting) complete('boost');
      else if (canBoost(state, input)) show('boost', 0.22, 'boost');
      else if (cue === 'boost') complete('boost');
    },
  };
}
