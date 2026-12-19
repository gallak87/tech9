import { createActionHint } from '../../ui/action-hint.js';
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

export function createChargeHint(context) {
  return createActionHint(context, chargeHint, 'banner');
}
