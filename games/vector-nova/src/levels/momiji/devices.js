import { createDeviceLayout } from '../../pickups/layout.js';

export function createDevices(track) {
  const m = track.landmarks;
  const gates = [];
  // Paired lanes leave a clear line down the middle. Keep the three
  // capture zones, launch lips and both landing aprons free of gates.
  for (const [i, [distance, attack]] of [
    [m.torii - 96, 'arc'],
    [m.san - 168, 'ion'],
    [m.cedars + 330, 'repulsor'],
    // Start the wake before the roll so it clears the Arc and lake takeoff.
    [m.cascade - 70, 'ion'],
    [m.cascade + 710, 'arc'],
    [m.shore + 350, 'repulsor'],
    [m.onsen + 305, 'arc'],
    [m.onsen + 740, 'ion'],
    [m.bamboo + 102, 'repulsor'],
    [m.ridge + 558, 'arc'],
  ].entries()) {
    const side = i % 2 ? 1 : -1;
    for (const shield of [true, false]) {
      const type = shield ? 'aegis' : attack;
      gates.push({
        id: type + '-' + i,
        type,
        label: type + ' lane',
        distance: distance - (shield ? 65 : 0),
        lateral: side * (shield ? 9 : -9),
        width: 7,
        length: 10,
      });
    }
  }
  for (const [i, distance] of [
    m.cascade + 268,
    m.lake - 105,
    m.onsen - 148,
    m.wall - 86,
    m.ridge - 76,
    m.ravine - 105,
  ].entries()) {
    gates.push({
      id: 'vector-' + i,
      type: 'vector',
      label: 'Vector strip',
      distance,
      lateral: 0,
      width: 22,
      length: 50,
      signalScale: 0.5,
      lowChevronSpacing: 8,
      lowChevronWidth: 1.7,
    });
  }
  return createDeviceLayout(track, gates).sort(
    (a, b) => a.distance - b.distance,
  );
}
