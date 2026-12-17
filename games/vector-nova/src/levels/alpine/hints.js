const airbrake = { control: 'airbrake', key: 'SPACE' };

export function glideHint(track, { state, motion }) {
  const { distance, speed } = state;
  if (motion?.mode === 'magnetic' && speed > 45) {
    // Pressing too soon would brake on the approach.
    const jump = track.jumps.find((j) => j.takeoff >= distance);
    if (!jump || jump.takeoff - distance > speed) return null;
    return {
      ...airbrake,
      phase: 'prepare',
      instruction: 'In air',
      progress: 1 - (jump.takeoff - distance) / speed,
    };
  }
  if (
    motion?.mode !== 'flight' ||
    !track.jumps.some((j) => j.id === motion.flight?.id)
  )
    return null;
  return motion.glide?.open
    ? {
        ...airbrake,
        phase: 'release',
        instruction: 'Release to tuck',
        progress: 1,
      }
    : {
        ...airbrake,
        phase: 'press',
        instruction: 'Hold to glide',
        progress: 1,
      };
}
