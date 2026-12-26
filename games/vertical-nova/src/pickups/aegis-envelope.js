import {
  AEGIS_DURATION,
  AEGIS_BREAK_DURATION,
  AEGIS_RELEASE_DURATION,
} from './rules.js';

// Shield ownership lives in the simulation. Keep only the two mutually
// exclusive visual tails here, shared by both quality levels and auditions.
export function createAegisEnvelope() {
  let hit = 0,
    release = 0;
  return {
    side: 1,
    get hitActive() {
      return hit > 0;
    },
    get breakAge() {
      return hit > 0 ? AEGIS_BREAK_DURATION - hit : 0;
    },
    get release() {
      return release > 0 ? 1 - release / AEGIS_RELEASE_DURATION : 0;
    },
    get flash() {
      return hit / AEGIS_BREAK_DURATION;
    },
    strength(remaining) {
      return remaining > 0 ? 1 : this.flash + release / AEGIS_RELEASE_DURATION;
    },
    form(remaining) {
      return remaining > 0
        ? Math.min(1, Math.max(0, (AEGIS_DURATION - remaining) / 0.34))
        : 1;
    },
    reset() {
      hit = release = 0;
    },
    advance(dt, events) {
      hit = Math.max(0, hit - dt);
      release = Math.max(0, release - dt);
      for (const { type, payload, age = 0 } of events) {
        if (type === 'shield-hit') {
          hit = Math.max(0, AEGIS_BREAK_DURATION - age);
          this.side = payload?.side || 1;
          release = 0;
        } else if (type === 'pickup-expire' && payload?.kind === 'aegis') {
          release = Math.max(0, AEGIS_RELEASE_DURATION - age);
          hit = 0;
        } else if (
          (type === 'impact' && !payload?.shielded) ||
          (payload?.kind === 'aegis' &&
            (type === 'pickup-activate' || type === 'pickup-cancel'))
        )
          this.reset();
      }
    },
  };
}
