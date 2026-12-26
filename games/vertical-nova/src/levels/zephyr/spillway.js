// Metres in the launch frame. Positive lateral is driver-left. A vane at the
// spill lip gates each parcel once; the cut travels down with the actual water.
export const SPILLWAY = Object.freeze({
  gravity: 26,
  height: 50,
  bottom: -130,
  veilHeight: 46,
  veilBottom: -144,
  veilWidth: 60,
  inside: -26,
  outside: 6,
  opening: 12,
  sweep: 8,
  period: 12.5,
  vanePitch: 4,
  maxLoss: 20,
  signalHeight: 28,
});

const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
export const fallTime = (height) =>
  Math.sqrt((2 * Math.max(0, SPILLWAY.height - height)) / SPILLWAY.gravity);

export function spillOpening(time, height = 0) {
  const phase = ((time - fallTime(height)) * Math.PI * 2) / SPILLWAY.period;
  return (
    (SPILLWAY.inside + SPILLWAY.outside) / 2 + SPILLWAY.sweep * Math.sin(phase)
  );
}

// Intersect the projected hull with both wet strips. The dry arch is a
// continuation of the playable ribbon, with no invisible divider at x = 6.
export function waterContact(heavy, lateral, height, extent, time) {
  const opening = heavy ? spillOpening(time, height) : null;
  const overlap = (a, b) =>
    Math.max(0, Math.min(lateral + extent, b) - Math.max(lateral - extent, a));
  const wet = heavy
    ? overlap(SPILLWAY.inside, opening - SPILLWAY.opening / 2) +
      overlap(opening + SPILLWAY.opening / 2, SPILLWAY.outside)
    : overlap(-SPILLWAY.veilWidth / 2, SPILLWAY.veilWidth / 2);
  const inFall = heavy
    ? height >= SPILLWAY.bottom && height <= SPILLWAY.height
    : height >= SPILLWAY.veilBottom && height <= SPILLWAY.veilHeight;
  const exposure = inFall ? clamp(wet / (2 * extent), 0, 1) : 0;
  return { opening, exposure, loss: heavy ? SPILLWAY.maxLoss * exposure : 0 };
}

function ahead(track, state) {
  return (
    track.jumps[1].takeoff -
    (((state.distance % track.length) + track.length) % track.length)
  );
}

// A pilot on the wide line keeps the arch. Those on the tighter line estimate
// the moving slot at arrival. They still contend with the same traffic, drag,
// steering response, airborne inertia and water as the player.
function intercept(track, state, distance) {
  if (state.lateral > 2) return state.lateral > 16 ? 19 : 12;
  const speed = Math.max(100, state.speed);
  const flight = track.curtains[1].offset / speed;
  return spillOpening(
    state.time + distance / speed + flight,
    0.72 - 0.5 * SPILLWAY.gravity * flight ** 2,
  );
}

export function spillwayPlan(track, state) {
  const distance = ahead(track, state);
  if (distance < 0 || distance > 610) return null;
  return { lane: intercept(track, state, distance) };
}

function launchTarget(track, state, jump) {
  if (jump !== track.jumps[1]) return null;
  const distance = ahead(track, state);
  if (distance < 0 || distance > Math.min(205, jump.launchAlignment))
    return null;
  const frame =
    track.sampleSurface?.(state.distance, state.lateral) ??
    track.sample(state.distance);
  const speed = Math.max(45, state.speed);
  const target = intercept(track, state, distance);
  // A last-moment nose correction multiplies into a large lateral miss by
  // touchdown. Ease into a parallel line and bound the projected arrival.
  const t = distance / speed;
  const desired = clamp(
    (target - state.lateral) * (t > 0.55 ? 1.9 : 0.72),
    (-19 - state.lateral) / (3.3 + t),
    (19 - state.lateral) / (3.3 + t),
  );
  const lateral = clamp(
    desired + 0.55 * (desired - state.lateralSpeed),
    -12,
    12,
  );
  return frame.position
    .clone()
    .addScaledVector(frame.tangent, speed)
    .addScaledVector(frame.right, lateral);
}

export function addSpillwayScenarios(track) {
  track.aiLaunchTarget = (state, jump) => launchTarget(track, state, jump);
  const [rose, choir] = track.jumps;
  const speed = 112 * track.pace.cruiseScale;
  const entry = (jump, lateral, time = 0) => ({
    distance: jump.takeoff - 135,
    lateral,
    speed,
    heading: 0,
    time,
  });
  const opening = intercept(track, entry(choir, -10), 135);
  Object.assign(track.scenarios, {
    'rose-veil': entry(rose, 0),
    'choir-slot': entry(choir, opening),
    'choir-wet': entry(choir, opening > -10 ? -20 : 0),
    'choir-arch': entry(choir, 15),
    'choir-approach': { ...entry(choir, 0), distance: choir.takeoff - 600 },
  });
}
