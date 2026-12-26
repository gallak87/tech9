import { VECTOR_PROPULSION } from '../pickups/simulation.js';
import { distanceAhead } from './course.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const BRAKING_FRACTION = 0.45;
const BASE_CRUISE = 112;
const LAUNCH_APPROACH = 260;
const LAUNCH_SETTLE = 30;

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
  const scaled = track.aiScaleWithPace === true;
  const cornerScale = scaled
    ? speedProfile.cruiseSpeed / handling.cruiseSpeed
    : speedScale;
  // Use the same reaction time across hulls and upgrade ranks. Keep the
  // original detection distances at and below stock Kestrel cruise.
  const speedRatio = scaled ? Math.max(1, state.speed / BASE_CRUISE) : 1;
  const ahead = state.distance + Math.max(45, state.speed * 0.65);
  const lookahead = sampleSurface(ahead) ?? track.sample(ahead);
  const curvature = Math.max(
    Math.abs(frame.curvature),
    Math.abs(lookahead.curvature),
  );
  const turnLoad = driver.brakingPreview ? 110 : 80;
  const cornerLimit = (curve) =>
    Math.max(
      63,
      cornerScale *
        Math.sqrt(
          Math.min(driver.cornerLoad, turnLoad * handling.turn) /
            Math.max(Math.abs(curve), 0.000001),
        ),
    );

  let cornerSpeed = cornerLimit(
    driver.brakingPreview ? frame.curvature : curvature,
  );
  if (driver.brakingPreview || scaled) {
    // Braking distance grows with speed squared. Sample long approaches
    // often enough to see a short bend between the old preview stations.
    const preview = Math.max(
      65,
      state.speed * (driver.brakingPreview ?? 0.65) * speedRatio,
    );
    const steps = scaled ? clamp(Math.ceil(preview / 60), 3, 20) : 3;
    for (let i = 1; i <= steps; i++) {
      const offset = preview * (i / steps);
      const distance = state.distance + offset;
      const future =
        (track.aiSurfacePreview ? sampleSurface(distance) : null) ??
        track.sample(distance);
      // Easy and Medium slow as soon as they see a bend. Hard carries
      // speed until the remaining distance actually demands braking.
      const limit = cornerLimit(future.curvature);
      const allowed = driver.brakingPreview
        ? brakingEnvelope(limit, handling, offset)
        : limit;
      cornerSpeed = Math.min(cornerSpeed, allowed);
    }
  }
  if (!driver.brakingPreview)
    cornerSpeed = Math.min(
      cornerSpeed,
      Math.max(speedProfile.boostSpeed, VECTOR_PROPULSION.cruiseSpeed),
    );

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

  let nextJump = null;
  let jumpAhead = Infinity;
  for (const entry of track.jumps ?? []) {
    if (entry.optional) continue;
    const gap = distanceAhead(track, state.distance, entry.takeoff);
    if (gap >= 0 && gap < LAUNCH_APPROACH * speedRatio && gap < jumpAhead) {
      nextJump = entry;
      jumpAhead = gap;
    }
  }
  const jump = jumpAhead < LAUNCH_APPROACH ? nextJump : null;
  const target =
    nextJump &&
    Math.min(
      speedProfile.boostSpeed,
      (nextJump.targetSpeed ?? BASE_CRUISE) * speedScale,
    );
  // Allow braking before committing to the launch lane. Keep steering
  // through the preceding bend until the final approach.
  let approachSpeed;
  if (nextJump) {
    approachSpeed =
      driver.brakingPreview || !jump
        ? brakingEnvelope(
            target,
            handling,
            Math.max(0, jumpAhead - LAUNCH_SETTLE),
          )
        : target;
    if (!jump) cornerSpeed = Math.min(cornerSpeed, approachSpeed);
    else if (scaled && jumpAhead > (jump.launchAlignment ?? 0))
      approachSpeed = Math.min(approachSpeed, cornerSpeed);
  }
  const min = (surface?.bounds?.min ?? -track.width / 2) + 4.5;
  const max = (surface?.bounds?.max ?? track.width / 2) - 4.5;
  return {
    frame,
    curvature,
    cornerSpeed,
    speedRatio,
    speedAwareTraffic: scaled,
    lineOffset,
    jump,
    jumpAhead,
    launchSpeed: jump ? target : undefined,
    approachSpeed,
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
