import { MathUtils } from 'three';

// Spatial audio and motion blur share the rendered carriage centres.
export const trains = new WeakMap();

export const expressRules = Object.freeze({
  speed: 145,
  spacing: 350,
  length: 160,
  phase: 335,
  rail: -28.4,
  height: 5.8,
  platform: -35,
  platformHeight: 34,
  climbStart: 35,
  climbEnd: 238,
  exit: 245,
  lane: -10,
  halfWidth: 6,
  edge: 2,
  crossover: 23,
  entry: 42,
  fade: 190,
  wake: 230,
  terminalFade: 35,
});

const lines = new WeakMap();

// Start at the floor driver's eye level, then climb alongside the cars
// transferring to the ceiling. On the ceiling +up is down in world space.
export function expressProfile(track, s) {
  const r = expressRules;
  const rise = MathUtils.smoothstep(
    s - track.landmarks.train,
    r.climbStart,
    r.climbEnd,
  );
  return {
    lateral: MathUtils.lerp(r.platform, r.rail, rise),
    height: MathUtils.lerp(r.platformHeight, r.height, rise),
  };
}

// Measure the actual rail so the carriages and wakes keep their physical
// length on the climb and through the tighter bends of the ceiling route.
export function expressLine(track) {
  if (lines.has(track)) return lines.get(track);
  const start = track.landmarks.train;
  const end = track.landmarks.viaduct + expressRules.exit;
  const count = Math.ceil((end - start) / 2);
  const step = (end - start) / count;
  const metres = new Float64Array(count + 1);
  let previous;
  for (let i = 0; i <= count; i++) {
    const s = start + i * step;
    const f = track.upper(s);
    const { lateral, height } = expressProfile(track, s);
    const p = f.position
      .addScaledVector(f.right, lateral)
      .addScaledVector(f.up, height);
    if (i) metres[i] = metres[i - 1] + p.distanceTo(previous);
    previous = p;
  }
  function distance(s) {
    const row = (s - start) / step;
    const i = MathUtils.clamp(Math.floor(row), 0, count - 1);
    return MathUtils.lerp(metres[i], metres[i + 1], row - i);
  }
  function station(d) {
    let a = 0,
      b = count;
    while (b - a > 1) {
      const mid = (a + b) >> 1;
      if (metres[mid] <= d) a = mid;
      else b = mid;
    }
    return start + step * (a + (d - metres[a]) / (metres[b] - metres[a]));
  }
  const line = { start, end, length: metres[count], distance, station };
  lines.set(track, line);
  return line;
}

// Offset of the first tail past the entrance, in metres along the rail.
export function expressPhase(time) {
  const { phase, speed, spacing } = expressRules;
  return MathUtils.euclideanModulo(phase + speed * time, spacing);
}

// The motion owner decides whether this ship has ceiling grip. Only the
// wake left on the racing lane has force. The curl across the rail is a cue.
export function sampleDraft(track, state) {
  const s = track.wrap(state.distance);
  const r = expressRules;
  const lateral = Math.abs(state.lateral - r.lane);
  if (lateral >= r.halfWidth) return 0;
  const line = expressLine(track);
  if (s < line.start || s > line.end) return 0;
  const d = line.distance(s);
  const gap = MathUtils.euclideanModulo(
    expressPhase(state.time) - d,
    r.spacing,
  );
  const ease = MathUtils.smoothstep;
  return (
    (1 - ease(lateral, r.halfWidth - r.edge, r.halfWidth)) *
    ease(gap, r.crossover, r.entry) *
    (1 - ease(gap, r.fade, r.wake)) *
    ease(line.length - d - gap, 0, r.terminalFade)
  );
}
