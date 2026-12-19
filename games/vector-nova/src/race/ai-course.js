import { VECTOR_PROPULSION } from '../pickups/simulation.js';
import { distanceAhead } from './course.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const BRAKING_FRACTION = 0.45;
const PREVIEW_FRACTIONS = [1 / 3, 2 / 3, 1];

export function previewCourse(
  track,
  state,
  handling,
  speedProfile,
  driver,
  speedScale = 1,
) {
  const sampleSurface = (distance) =>
    track.movingSurfaces === true && track.surfaceAtTime
      ? track.surfaceAtTime(distance, state.lateral, state.time)
      : track.sampleSurface?.(distance, state.lateral);
  const surface = sampleSurface(state.distance);
  const frame = surface ?? track.sample(state.distance);
  const ahead = state.distance + Math.max(45, state.speed * 0.65);
  const lookahead = sampleSurface(ahead) ?? track.sample(ahead);
  const curvature = Math.max(
    Math.abs(frame.curvature),
    Math.abs(lookahead.curvature),
  );
  const cornerLimit = (curve, turnLoad) =>
    Math.max(
      63,
      speedScale *
        Math.sqrt(
          Math.min(driver.cornerLoad, turnLoad * handling.turn) /
            Math.max(Math.abs(curve), 0.000001),
        ),
    );

  let cornerSpeed;
  if (driver.brakingPreview) {
    // Work backwards from the next corners by the distance available to brake.
    // Earned downhill momentum can exceed nominal boost speed on a safe line.
    cornerSpeed = cornerLimit(frame.curvature, 110);
    const preview = Math.max(65, state.speed * driver.brakingPreview);
    for (const fraction of PREVIEW_FRACTIONS) {
      const offset = preview * fraction;
      const distance = state.distance + offset;
      const future =
        (track.aiSurfacePreview ? sampleSurface(distance) : null) ??
        track.sample(distance);
      cornerSpeed = Math.min(
        cornerSpeed,
        brakingEnvelope(cornerLimit(future.curvature, 110), handling, offset),
      );
    }
  } else {
    cornerSpeed = Math.min(
      cornerLimit(curvature, 80),
      Math.max(speedProfile.boostSpeed, VECTOR_PROPULSION.cruiseSpeed),
    );
  }

  // A bounded inside bias links the reference line through ordinary bends.
  // Keep the authored lane on tube surfaces and across sharply changing banks.
  const rollStable =
    !frame.right.dot ||
    !lookahead.right ||
    frame.right.dot(lookahead.right) > 0.8;
  const lineOffset =
    !surface?.period && rollStable
      ? clamp((frame.curvature + lookahead.curvature) * 200, -1, 1) *
        driver.cornerLine
      : 0;
  const turnDemand =
    (curvature * Math.max(0, state.speed)) / (1.5 * handling.turn);

  let jump = null;
  let jumpAhead = Infinity;
  for (const entry of track.jumps ?? []) {
    if (entry.optional) continue;
    const gap = distanceAhead(track, state.distance, entry.takeoff);
    if (gap >= 0 && gap < 260 && gap < jumpAhead) {
      jump = entry;
      jumpAhead = gap;
    }
  }
  const min = (surface?.bounds?.min ?? -track.width / 2) + 4.5;
  const max = (surface?.bounds?.max ?? track.width / 2) - 4.5;
  return {
    frame,
    curvature,
    cornerSpeed,
    lineOffset,
    jump,
    jumpAhead,
    minLane: Math.min(min, (min + max) / 2),
    maxLane: Math.max(max, (min + max) / 2),
    period: surface?.period ?? 0,
    // Fast lane changes consume steering authority needed to hold the road.
    canPass: rollStable && turnDemand < 0.8,
  };
}

export function brakingEnvelope(speed, handling, distance) {
  return Math.sqrt(
    speed ** 2 + 2 * handling.braking * BRAKING_FRACTION * distance,
  );
}
