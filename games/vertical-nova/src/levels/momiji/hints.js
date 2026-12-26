import { slingRules } from './slings.js';

const airbrake = { control: 'airbrake' };

export function slingHint(track, { state, motion }) {
  // Distance is cumulative. Read the original stations only on lap one.
  const hop =
    motion?.mode === 'flight' && motion.flight?.id === 'equipment-jump';
  const distance = hop ? motion.flight.hopDistance : state.distance;
  const { speed } = state;
  if (
    distance >= track.length ||
    speed < slingRules.minimum ||
    (!hop && motion?.mode !== 'magnetic') ||
    !Number.isFinite(distance)
  )
    return null;
  const { sling } = motion;
  if (sling?.active) {
    const bell = track.bells.find((b) => b.id === sling.id);
    const release = bell.end - slingRules.releaseLead;
    if (distance > bell.end + slingRules.releaseLate) return null;
    if (distance >= release)
      return {
        ...airbrake,
        phase: 'release',
        instruction: 'Release',
        progress: 1,
      };
    return {
      ...airbrake,
      phase: 'hold',
      instruction: 'Holding',
      progress: Math.max(
        0,
        (distance - sling.distance) / (release - sling.distance),
      ),
    };
  }
  // Give the driver a second's notice, leaving a beat after each swing.
  // Releasing early consumes that bell even if still inside its entry.
  for (const [i, bell] of track.bells.entries()) {
    if (distance > bell.captureEnd || sling?.id === bell.id) continue;
    const previous = i ? track.bells[i - 1].end + slingRules.latest : 0;
    const ready = Math.max(bell.captureStart - speed, previous + speed * 0.2);
    if (distance >= bell.captureStart)
      return { ...airbrake, phase: 'press', instruction: 'Hold', progress: 1 };
    if (distance < ready) return null;
    return {
      ...airbrake,
      phase: 'prepare',
      instruction: 'Airbrake',
      progress: (distance - ready) / (bell.captureStart - ready),
    };
  }
  return null;
}
