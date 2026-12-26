import { MathUtils } from 'three';

// Development comparisons are read once per page. Never persist them in a
// player profile or recording, or change simulation inputs.
export function chaseTuning(
  search = import.meta.env?.DEV ? globalThis.location?.search : '',
) {
  const selection = new URLSearchParams(search).get('feel')?.split(',');
  const enabled = (name) => !selection || selection.includes(name);
  return {
    low: enabled('low'),
    inertia: enabled('inertia'),
    proximity: enabled('scenery'),
    jump: enabled('compact') ? 0.5 : 1,
    pull: enabled('compact') ? 0.7 : 1,
  };
}

export const chase = chaseTuning();

// Metres above and behind the running surface. Keep each course's original
// pair available for a matched comparison on the development server.
export function roadChase(height, back, originalHeight, originalBack) {
  return {
    chaseHeight: chase.low ? height : originalHeight,
    chaseDistance: chase.low ? back : originalBack,
  };
}

export const defaultChase = roadChase(3.5, 10.5, 5, 12.5);

// A route feature (e.g. the Petals) adds metres to the road pose. Its
// timing is independent of jump preview and of how far ahead the driver sees.
export function routeChase(base, blend, rise, back) {
  return {
    chaseHeight: (track, state) =>
      base.chaseHeight + rise * chase.pull * blend(track, state),
    chaseDistance: (track, state) =>
      base.chaseDistance + back * chase.pull * blend(track, state),
  };
}

// Scale only the extra travel, never the whole distance from the ship.
// A tighter composition (e.g. the dolly back in during flight) stays intact.
export function jumpOffset(base, target) {
  return target > base ? base + (target - base) * chase.jump : target;
}

// Where a steep gap hides its landing, keep a line of sight just over the
// edge at the last few metres of the approach. Measure the slope in the
// launch frame so this also works on banked and inverted roads.
export function lipClearance(track, state, jump, station) {
  const lip = track.sample(jump.takeoff);
  const span = track
    .sample(jump.landingStart)
    .position.clone()
    .sub(lip.position);
  const run = span.dot(lip.tangent);
  if (run <= 0) return 0;
  const slope = -span.dot(lip.up) / run;
  return (state.distance - station + 5) * slope + 0.5;
}

function resolve(value, track, state, jump, station) {
  return typeof value === 'function'
    ? value(track, state, jump, station)
    : value;
}

export function createChaseView({
  chaseHeight = defaultChase.chaseHeight,
  chaseDistance = defaultChase.chaseDistance,
  lookAhead = 35,
  jumpPreview: preview,
} = {}) {
  // Flight uses the craft centre rather than the road as its origin. Only a
  // fresh flight goal needs scaling. The carried launch view is already close.
  function flight(track, state, frame, speedBack) {
    const height = resolve(chaseHeight, track, state) - 0.72;
    const back = resolve(chaseDistance, track, state);
    return frame.position
      .clone()
      .addScaledVector(frame.tangent, -jumpOffset(back, 14) - speedBack)
      .addScaledVector(frame.up, jumpOffset(height, 5.15));
  }

  const view = {};
  function road(track, state, setback, finish) {
    const station = preview?.repeatEachLap
      ? MathUtils.euclideanModulo(state.distance, track.length)
      : state.distance;
    // Wrapping a fractional lip on later laps can round a sample a few
    // picometres past takeoff. Carry the preview through that final frame.
    const jump =
      preview &&
      track.jumps?.find(
        (j) =>
          j.takeoff - station < preview.distance &&
          (station <= j.takeoff + 1e-8 ||
            (preview.easeToLanding && station < j.landingStart)),
      );
    const blend = !jump
      ? 0
      : station > jump.takeoff
        ? 1 - MathUtils.smoothstep(station, jump.takeoff, jump.landingStart)
        : MathUtils.smoothstep(
            station - jump.takeoff + preview.distance,
            0,
            preview.ramp ?? preview.distance * 0.5,
          );

    let back = resolve(chaseDistance, track, state);
    if (jump && preview.back !== undefined) {
      const target = resolve(preview.back, track, state, jump);
      back = MathUtils.lerp(back, jumpOffset(back, target), blend);
    }
    view.station = state.distance - back - setback - finish * 3;
    let height = resolve(chaseHeight, track, state);
    let ahead = resolve(lookAhead, track, state);
    if (jump) {
      if (preview.height !== undefined) {
        const target = resolve(
          preview.height,
          track,
          state,
          jump,
          view.station,
        );
        const floor = resolve(
          preview.minHeight ?? 0,
          track,
          state,
          jump,
          view.station,
        );
        const rise = Math.min(
          target,
          Math.max(floor, jumpOffset(height, target)),
        );
        height = MathUtils.lerp(height, rise, blend);
      }
      if (preview.lookAhead !== undefined) {
        const target = resolve(preview.lookAhead, track, state, jump);
        ahead = MathUtils.lerp(ahead, target, blend);
      }
    }
    view.height = height + finish * 1.2;
    view.ahead = ahead;
    view.jump = jump;
    view.aim = blend * (preview?.aim ?? 0.2);
    return view;
  }

  return { road, flight };
}
