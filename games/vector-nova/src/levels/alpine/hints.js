import { actionLabel } from '../../input/bindings.js';
import { releaseWindow } from './runtime.js';

export function chargeHint(track, { state, motion, gamepad, settings }) {
  const key = actionLabel(settings, gamepad, 'airbrake').toUpperCase();
  const { glide, supercharge } = motion;
  if (supercharge) {
    if (supercharge.gain > 0)
      return {
        phase: 'boost',
        action: '+' + Math.round(supercharge.gain * 3.6) + ' km/h',
        detail: 'Supercharge',
      };
    return {
      phase: 'miss',
      action: supercharge.late ? 'Too late' : 'Too early',
      detail: 'Release on green',
    };
  }
  const hopping =
    motion.mode === 'flight' && motion.flight?.id === 'equipment-jump';
  if ((motion.mode === 'magnetic' || hopping) && state.speed > 45) {
    const ahead = track.jumps.find((j) => j.takeoff >= state.distance);
    if (ahead && ahead.takeoff - state.distance < state.speed * 1.25)
      return {
        phase: 'prepare',
        action: 'Hold ' + key + (hopping ? '' : ' in air'),
        detail: hopping ? 'Glide at the ramp' : 'Supercharge',
      };
  }
  if (
    motion.mode !== 'flight' ||
    !track.jumps.some((j) => j.id === motion.flight?.id)
  )
    return null;
  if (glide?.armed)
    return { phase: 'armed', action: 'Boost armed', detail: 'On touchdown' };
  if (!glide?.open)
    return {
      phase: 'press',
      action: 'Hold ' + key,
      detail: glide ? 'Early · charge again' : 'Charge your wings',
    };
  if (glide.ready)
    return {
      phase: 'release',
      action: 'Release ' + key + ' now',
      detail: 'Landing boost',
      progress: glide.remaining / releaseWindow,
    };
  const wait = glide.remaining - releaseWindow;
  return {
    phase: 'charge',
    action: 'Hold ' + key,
    detail:
      wait > 2 || wait <= 0
        ? 'Release on green'
        : 'Green in ' + (Math.ceil(wait * 10) / 10).toFixed(1) + ' s',
    progress: glide.charge,
  };
}

export async function createChargeHint({ host, track }) {
  await import('./charge.css');
  const root = document.createElement('aside');
  root.className = 'alpine-charge';
  root.innerHTML =
    '<small></small><strong role="status"></strong><i aria-hidden="true"></i>';
  const [detail, action, meter] = root.children;
  root.hidden = true;
  host.append(root);
  return {
    update(frame) {
      const hint = frame.mode === 'racing' && chargeHint(track, frame);
      root.hidden = !hint;
      if (!hint) return;
      root.classList.toggle('in-cockpit', Boolean(frame.cockpit));
      if (root.dataset.phase !== hint.phase) root.dataset.phase = hint.phase;
      if (action.textContent !== hint.action) action.textContent = hint.action;
      if (detail.textContent !== hint.detail) detail.textContent = hint.detail;
      meter.hidden = hint.progress === undefined;
      if (!meter.hidden)
        meter.style.setProperty('--fill', Math.min(1, hint.progress));
    },
    reset() {
      root.hidden = true;
    },
    dispose() {
      root.remove();
    },
  };
}
