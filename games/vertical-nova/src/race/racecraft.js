import { VEHICLE_HULL } from '../physics/hull.js';
import { COLLISION_HULLS } from '../ships/collision-hulls.js';

export const RACECRAFT_RULES = Object.freeze({
  version: 1,
  interval: 0.1,
  immediateHorizon: 0.28,
  mergeHorizon: 0.55,
  lateralClearance: 0.7,
  longitudinalClearance: 2.5,
  passSpacing: 6.8,
  referenceChange: 1.5,
});
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const hulls = new Map(
  Object.entries(COLLISION_HULLS).map(
    ([
      id,
      {
        bounds: { min, max },
      },
    ]) => [
      id,
      {
        halfWidth: Math.max(Math.abs(min[0]), Math.abs(max[0])),
        halfLength: Math.max(Math.abs(min[2]), Math.abs(max[2])),
      },
    ],
  ),
);
const hullFor = ({ chassisId, shipId }) =>
  hulls.get(chassisId) ?? hulls.get(shipId) ?? VEHICLE_HULL;

export function signedGap(from, to, period) {
  const gap = to - from;
  if (!period || Math.abs(gap) < period / 2) return gap;
  return ((((gap + period / 2) % period) + period) % period) - period / 2;
}

export function onRoad(lane, { minLane, maxLane, period }) {
  return period ? signedGap(0, lane, period) : clamp(lane, minLane, maxLane);
}

function trafficInReach(
  state,
  nearby,
  course,
  options,
  horizon,
  closingSpeed = state.speed,
) {
  const { laneSpeed, longitudinalPeriod } = options;
  const hull = hullFor(state);
  const traffic = [];
  for (const other of nearby) {
    if (other === state) continue;
    const gap = signedGap(state.distance, other.distance, longitudinalPeriod);
    // On faster tracks let closing speed and the time horizon below
    // determine which hulls can meet, even from beyond 190 metres.
    if (!course.speedAwareTraffic && Math.abs(gap) > 190) continue;
    const relativeSpeed = other.speed - (gap > 0 ? closingSpeed : state.speed);
    const otherHull = hullFor(other);
    const length =
      hull.halfLength +
      otherHull.halfLength +
      RACECRAFT_RULES.longitudinalClearance;
    const margin = length + 0.16 * Math.abs(relativeSpeed);
    const forecastGap = gap + relativeSpeed * horizon;
    if (
      Math.min(gap, forecastGap) > margin ||
      Math.max(gap, forecastGap) < -margin
    )
      continue;
    const lateral = signedGap(state.lateral, other.lateral, course.period);
    let lateralSpeed = clamp(other.lateralSpeed ?? 0, -laneSpeed, laneSpeed);
    if (!course.period) {
      // A shove toward a rail doesn't move the projected hull off the road.
      const edge = clamp(
        other.lateral + lateralSpeed * horizon,
        Math.min(course.minLane, other.lateral),
        Math.max(course.maxLane, other.lateral),
      );
      lateralSpeed = (edge - other.lateral) / horizon;
    }
    const first = relativeSpeed ? (-margin - gap) / relativeSpeed : 0;
    const last = relativeSpeed ? (margin - gap) / relativeSpeed : horizon;
    traffic.push({
      gap,
      speed: other.speed,
      lateral,
      lateralSpeed,
      width:
        hull.halfWidth + otherHull.halfWidth + RACECRAFT_RULES.lateralClearance,
      length,
      start: Math.max(0, Math.min(first, last)),
      end: Math.min(horizon, Math.max(first, last)),
    });
  }
  return traffic;
}

function laneTraffic(state, course, options, traffic, lane, constrained) {
  let speedLimit = Infinity;
  let occupied = false;
  let blocked = false;
  let alongside = false;
  const change = signedGap(state.lateral, lane, course.period);
  const settle = Math.abs(change) / options.laneSpeed;
  function separation(other, time) {
    const own =
      Math.sign(change) * Math.min(Math.abs(change), options.laneSpeed * time);
    return other.lateral + other.lateralSpeed * time - own;
  }
  for (const other of traffic) {
    const start = separation(other, other.start);
    const end = separation(other, other.end);
    const middle = separation(other, clamp(settle, other.start, other.end));
    const close = (offset) =>
      Math.abs(signedGap(0, offset, course.period)) < other.width;
    const crosses = (a, b) =>
      course.period
        ? Math.floor(a / course.period) !== Math.floor(b / course.period)
        : a * b < 0;
    const overlaps =
      close(start) ||
      close(middle) ||
      close(end) ||
      crosses(start, middle) ||
      crosses(middle, end);
    blocked ||= close(other.lateral + other.lateralSpeed * other.end - change);
    if (
      !overlaps &&
      !(
        constrained &&
        other.gap >= 0 &&
        Math.abs(signedGap(change, other.lateral, course.period)) < other.width
      )
    )
      continue;

    // Never brake for a car coming from behind. Keep room for it laterally.
    occupied = true;
    if (other.gap <= 0) {
      alongside = true;
      continue;
    }
    const room = other.gap - other.length;
    speedLimit = Math.min(
      speedLimit,
      Math.max(24, other.speed + clamp(room / options.headway, -12, 80)),
    );
  }
  return { occupied, blocked, alongside, speedLimit };
}

function lanePace(forecast, desiredSpeed) {
  return (
    Math.min(forecast.speedLimit, desiredSpeed) -
    (forecast.blocked ? 15 : 0) -
    (forecast.occupied ? 6 : 0) -
    (forecast.alongside ? 14 : 0)
  );
}

export function planRacecraft(state, nearby, course, options, previous, time) {
  const reference = onRoad(options.reference, course);
  const constrained = Number.isFinite(options.fixedLane);
  const fixedLane = constrained ? onRoad(options.fixedLane, course) : null;
  let plan =
    constrained || (!course.canPass && previous?.mode === 'pass')
      ? null
      : previous;
  const referenceChanged =
    plan &&
    Math.abs(signedGap(plan.reference, reference, course.period)) >
      RACECRAFT_RULES.referenceChange;
  if (!constrained && (!plan || time >= plan.replanAt || referenceChanged)) {
    // A driver already matching its leader's pace can still plan an overtake.
    // Estimate the speed it could earn on open road during this decision window.
    const closingSpeed = Math.max(
      state.speed,
      Math.min(
        options.desiredSpeed,
        state.speed + (options.passAcceleration ?? 0) * options.preview,
      ),
    );
    const traffic = trafficInReach(
      state,
      nearby,
      course,
      options,
      options.preview,
      closingSpeed,
    );
    const line = laneTraffic(state, course, options, traffic, reference, false);
    const committed = plan?.mode === 'pass' && time < plan.holdUntil;
    let lane = reference;
    let mode = Number.isFinite(line.speedLimit) ? 'follow' : 'line';
    let speedLimit = line.speedLimit;
    if (line.occupied || committed) {
      const current = onRoad(state.lateral, course);
      const candidates = committed
        ? [onRoad(plan.lane, course), current]
        : [current];
      if (course.canPass) {
        for (const side of [-1, 1])
          candidates.push(
            onRoad(reference + side * RACECRAFT_RULES.passSpacing, course),
          );
      }
      let best = lanePace(line, options.desiredSpeed);
      for (const candidate of candidates) {
        if (Math.abs(signedGap(reference, candidate, course.period)) < 0.5)
          continue;
        const forecast = laneTraffic(
          state,
          course,
          options,
          traffic,
          candidate,
          false,
        );
        const stays =
          committed &&
          Math.abs(signedGap(plan.lane, candidate, course.period)) < 0.5;
        const score =
          lanePace(forecast, options.desiredSpeed) -
          2 -
          Math.abs(signedGap(state.lateral, candidate, course.period)) * 0.65 +
          (stays && !forecast.blocked && !forecast.alongside ? 16 : 0);
        if (score <= best) continue;
        best = score;
        lane = candidate;
        speedLimit = forecast.speedLimit;
        mode = candidate === current && !stays ? 'yield' : 'pass';
      }
    }
    const samePass =
      mode === 'pass' &&
      plan?.mode === 'pass' &&
      Math.abs(plan.lane - lane) < 1.5;
    plan = {
      mode,
      lane,
      reference,
      speedLimit: Number.isFinite(speedLimit) ? speedLimit : null,
      holdUntil: samePass ? plan.holdUntil : time + options.commit,
      replanAt: time + RACECRAFT_RULES.interval,
    };
  }
  const lane =
    fixedLane ??
    (plan.mode === 'line' || plan.mode === 'follow'
      ? reference
      : onRoad(plan.lane, course));
  const horizon = constrained
    ? RACECRAFT_RULES.mergeHorizon
    : RACECRAFT_RULES.immediateHorizon;
  const urgent = trafficInReach(state, nearby, course, options, horizon);
  const liveSpeed = laneTraffic(
    state,
    course,
    options,
    urgent,
    lane,
    constrained,
  ).speedLimit;
  return {
    lane,
    plan,
    speedLimit: Math.min(liveSpeed, plan?.speedLimit ?? Infinity),
  };
}

export function validRacecraftPlan(plan) {
  return (
    plan === null ||
    (plan &&
      ['line', 'follow', 'yield', 'pass'].includes(plan.mode) &&
      Number.isFinite(plan.lane) &&
      Number.isFinite(plan.reference) &&
      (plan.speedLimit === null ||
        (Number.isFinite(plan.speedLimit) && plan.speedLimit > 0)) &&
      Number.isFinite(plan.holdUntil) &&
      plan.holdUntil >= 0 &&
      Number.isFinite(plan.replanAt) &&
      plan.replanAt >= 0)
  );
}
