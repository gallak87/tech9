import { CROSSFEED_RULES } from './mechanics.js';

// The same production clock drives every ship, even a late straggler. Use
// unwrapped distance throughout: a grid position behind zero isn't lap two.
export const ROCKFALLS = Object.freeze([
  {
    id: 'gravel',
    distance: 7760,
    cue: 7340,
    side: -1,
    feed: [60, 110],
    start: 7710,
    end: 7830,
  },
  {
    id: 'rockslide',
    distance: 8340,
    cue: 7850,
    side: 1,
    feed: [55, 110],
    start: 8290,
    end: 8430,
  },
  {
    id: 'breaker',
    distance: 9240,
    cue: 8750,
    side: 1,
    feed: [62, 124],
    start: 9250,
    end: 9410,
  },
]);
export function secondLap(track, distance) {
  return distance >= track.length && distance < 2 * track.length;
}
export function rockfallCue(track, time, distance) {
  if (!Number.isFinite(time) || !secondLap(track, distance)) return null;
  const area = ROCKFALLS.find(
    ({ cue, start }) =>
      distance >= track.length + cue && distance < track.length + start,
  );
  return area ? { id: area.id, side: area.side } : null;
}

export function rockfallScenarios(length) {
  const cases = {};
  for (const area of ROCKFALLS)
    cases[area.id + '-approach'] = {
      distance: length + area.cue - 35,
      speed: 195,
      time: 71.6,
      lateral: area.id === 'gravel' ? -14 : 18,
    };
  const first = ROCKS.find((rock) => rock.area.id === 'breaker');
  cases['breaker-impact'] = {
    distance: length + first.area.start,
    lateral: 0,
    speed: 180,
    time: 16 * ROCK_PERIOD + first.offset + first.flight - 0.06,
  };
  return cases;
}

// Each hopper feeds continuously on the race clock. Stagger the throws
// across the chute and along the road so a pilot sees separate boulders
// in freefall, bouncing and rolling at the same time.
// Radius, release, chute XYZ, landing X/Z, flight, across, along, rebound.
export const ROCK_PERIOD = 4.25;
const loads = [
  [
    [6.5, 0, [-4, 31, -11], -13, -28, 1.1, 16, 5, 0.59],
    [5.6, 0.64, [-4, 30, 9], -10, 15, 1.22, 17, 6, 0.7],
    [7.2, 1.13, [-4, 32, -8], -11, -10, 1.16, 16, 7, 0.64],
    [6.1, 1.81, [-4, 31, 11], -14, 23, 1.08, 17, 4, 0.68],
    [5.4, 2.52, [-4, 30, -13], -9, -26, 1.19, 15, 6, 0.76],
    [6.8, 3.04, [-4, 32, 6], -11, 7, 1.14, 17, 8, 0.68],
    [5.9, 3.61, [-4, 31, -8], -14, -8, 1.06, 16, 5, 0.57],
  ],
  [
    [8.4, 0, [32, 39, -16], -2, -25, 1.19, 20, 11, 0.84],
    [7.1, 0.51, [32, 38, 15], -3, 31, 1.34, 21, 16, 0.64],
    [8.9, 1.23, [32, 40, -5], -4, -1, 1.21, 20, 10, 0.78],
    [7.8, 1.8, [32, 39, 16], -1, 24, 1.32, 19, 12, 0.87],
    [8.1, 2.49, [32, 39, -15], -2, -27, 1.18, 20, 8, 0.69],
    [6.8, 3.02, [32, 38, 9], -1, 17, 1.3, 21, 12, 0.72],
    [7.3, 3.67, [32, 38, -2], -4, 0, 1.26, 19, 11, 0.86],
  ],
  [
    [10.4, -0.86, [24, 38, -8], -2, 31, 1.06, 23, 18, 1.15],
    [9.5, -0.2, [24, 37, 7], -2, 94, 1.54, 24, 24, 0.86],
    [8.2, 0.31, [24, 36, -9], -1, 47, 1.27, 22, 19, 0.7],
    [10.1, 1.04, [24, 38, 8], -3, 85, 1.48, 23, 25, 0.94],
    [8.7, 1.61, [24, 37, -9], -2, 32, 1.13, 22, 18, 0.78],
    [9.8, 2.19, [24, 38, 8], -3, 101, 1.55, 24, 24, 0.84],
    [8.6, 2.87, [24, 37, -5], -1, 57, 1.3, 23, 20, 0.96],
  ],
];
export const ROCK_RULES = Object.freeze({
  areas: ROCKFALLS,
  period: ROCK_PERIOD,
  loads,
  gravity: 26,
  gravelGrip: 0.76,
  gravelDrag: 7,
  cooldown: 0.22,
  speedLoss: 0.32,
  knock: 28,
});
export const ROCKS = loads.flatMap((rows, i) =>
  rows.map(
    ([radius, offset, origin, x, z, flight, across, along, rebound], j) => ({
      id: ROCKFALLS[i].id + '-' + j,
      area: ROCKFALLS[i],
      radius,
      offset,
      origin,
      x,
      z,
      flight,
      across,
      along,
      rebound,
    }),
  ),
);

export function gravelCover(distance, lateral) {
  const patch = ROCKFALLS[0];
  const t = (distance - patch.start) / (patch.end - patch.start);
  return (
    t > 0 &&
    t < 1 &&
    lateral >= -35 &&
    lateral < -33 + 30 * Math.sin(Math.PI * t) ** 0.56
  );
}
export function gravelSurface(track, state) {
  if (
    !secondLap(track, state.distance) ||
    !gravelCover(state.distance - track.length, state.lateral)
  )
    return null;
  return {
    id: 'gravel',
    grip: ROCK_RULES.gravelGrip,
    drag: ROCK_RULES.gravelDrag,
    hazard: true,
  };
}

function fromRoad(frame, x, y, z = 0) {
  return frame.position
    .clone()
    .addScaledVector(frame.right, x)
    .addScaledVector(frame.up, y)
    .addScaledVector(frame.tangent, z);
}
const trajectories = new WeakMap();
function trajectory(track, rock) {
  let cache = trajectories.get(track);
  if (!cache) trajectories.set(track, (cache = new Map()));
  if (cache.has(rock)) return cache.get(rock);
  const source = track.sample(rock.area.distance);
  const station = rock.area.distance + rock.z;
  const foot = track.sample(station);
  // Some land just upstream of a crossfeed. Only the portion of the
  // roll actually on the teeth inherits belt travel.
  const belt = track.belts.find(
    (b) =>
      station < b.end &&
      station + rock.along * (ROCK_PERIOD - rock.flight) > b.start,
  );
  const path = {
    origin: fromRoad(source, ...rock.origin),
    first: fromRoad(foot, rock.x, rock.radius),
    station,
    gravity: ROCK_RULES.gravity * foot.up.y,
    belt,
    entry:
      belt &&
      Math.max(rock.rebound * 0.75, (belt.start - station) / rock.along),
    exit: belt && (belt.end - station) / rock.along,
  };
  cache.set(rock, path);
  return path;
}

// Freefall is in world space. The return springs off the bank normal,
// then rolls in the road's chart so neither twist nor grade buries a rock.
export function sampleRock(track, rock, time) {
  const cycle = Math.floor((time - rock.offset) / ROCK_PERIOD);
  const age = time - rock.offset - cycle * ROCK_PERIOD;
  const path = trajectory(track, rock);
  const dt = age - rock.flight;
  const key = rock.id + '/' + cycle;
  let station, lateral, height, position, normal;
  if (dt < 0) {
    const alpha = age / rock.flight;
    position = path.origin.clone().lerp(path.first, alpha);
    position.y += 0.5 * ROCK_RULES.gravity * age * -dt;
    station =
      rock.area.distance + rock.origin[2] * (1 - alpha) + rock.z * alpha;
    const frame = track.sample(station);
    const offset = position.clone().sub(frame.position);
    lateral = offset.dot(frame.right);
    height = offset.dot(frame.up);
    normal = frame.up;
  } else {
    const carried = path.belt
      ? Math.max(0, Math.min(dt, path.exit) - path.entry)
      : 0;
    station = path.station + rock.along * dt;
    lateral =
      rock.x -
      rock.across * dt +
      (path.belt ? path.belt.side * carried * CROSSFEED_RULES.speed : 0);
    if (lateral < -36 - rock.radius) return null;
    const frame = track.sample(station);
    let elapsed = dt;
    let hop = rock.rebound;
    for (let i = 0; i < 2 && elapsed > hop; i++) {
      elapsed -= hop;
      hop *= 0.46;
    }
    const rise = Math.max(0, 0.5 * path.gravity * elapsed * (hop - elapsed));
    height = rock.radius + rise;
    normal = frame.up;
    position = fromRoad(frame, lateral, height);
  }
  return { key, age, dt, station, lateral, height, position, normal };
}
