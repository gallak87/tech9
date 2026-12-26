// Results tests skip driving, but the race clock must still see each legal
// takeoff and landing separately. A single step across a gap is a shortcut.
export function recordTestLaps(race, track, times) {
  times.forEach((seconds, lap) => {
    const base = lap * track.length;
    let previous = base;
    for (const jump of track.jumps) {
      const from = base + jump.takeoff;
      const to = base + jump.landingStart;
      race.step(previous, from, (seconds * (from - previous)) / track.length);
      race.step(from, to, (seconds * (to - from)) / track.length, [
        {
          type: 'jump-transfer',
          payload: { id: jump.id, from, to, outcome: 'landed' },
        },
      ]);
      previous = to;
    }
    race.step(previous, base + track.length, seconds - race.elapsed);
  });
}
