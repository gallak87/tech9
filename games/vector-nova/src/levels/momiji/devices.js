import { createDeviceLayout } from '../../pickups/layout.js';

export function createDevices(track) {
  const m = track.landmarks;
  const gates = [];
  // Paired lanes leave a clear line down the middle. Keep the three
  // capture zones, launch lip and entire landing apron free of gates.
  for (const [i, distance] of [
    m.torii - 96,
    m.san - 168,
    m.cedars + 248,
    m.cascade - 38,
    m.cascade + 710,
    m.shore + 350,
    m.onsen + 305,
    m.onsen + 834,
    m.bamboo + 102,
    m.ridge + 558,
  ].entries()) {
    const side = i % 2 ? 1 : -1;
    for (const shield of [true, false]) {
      const type = shield ? 'aegis' : ['arc', 'ion', 'repulsor'][i % 3];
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
    track.length - 110,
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
