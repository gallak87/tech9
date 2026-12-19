import { createDeviceLayout } from '../../pickups/layout.js';
export function createDevices(track) {
  const m = track.landmarks;
  const gates = [];
  for (const [i, s] of [
    m.porto - 820,
    m.piazza + 196,
    m.orchid + 57,
    m.regina - 820,
    m.capo + 186,
    m.pines + 15,
    m.limone + 140,
    m.vineyard + 165,
    m.campanile + 420,
    m.corniche + 320,
    m.azur + 44,
  ].entries()) {
    for (const shield of [true, false]) {
      const type = shield ? 'aegis' : ['ion', 'arc', 'repulsor'][i % 3];
      gates.push({
        id: type + '-' + i,
        type,
        label: type + ' lane',
        distance: s - (shield ? 66 : 0),
        lateral: (i % 2 ? 1 : -1) * (shield ? 9 : -9),
        width: 7,
        length: 11,
      });
    }
  }
  for (const [i, distance] of [
    m.porto - 145,
    m.regina - 150,
    m.spire + 90,
    m.limone - 128,
    m.corniche - 214,
  ].entries())
    gates.push({
      id: 'wake-' + i,
      type: 'vector',
      label: 'Vector strip',
      distance,
      lateral: i < 2 ? -4 : 0,
      width: 22,
      length: 50,
      signalScale: 0.5,
      lowChevronSpacing: 1.8,
      lowChevronWidth: 1.7,
    });
  return createDeviceLayout(track, gates).sort(
    (a, b) => a.distance - b.distance,
  );
}
