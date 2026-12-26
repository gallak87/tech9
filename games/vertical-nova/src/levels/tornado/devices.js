import { createDeviceLayout } from '../../pickups/layout.js';

export function createDevices(track) {
  const m = track.landmarks;
  const strips = track.jumps.map(({ id, label, takeoff }) => ({
    id: id + '-vector',
    type: 'vector',
    label: label + ' induction',
    distance: takeoff - 95,
    lateral: 0,
    width: 26,
    length: 52,
    signalScale: 0.45,
    lowChevronSpacing: 8,
    lowChevronWidth: 1.55,
  }));
  // Keep the wind warnings, transfers and rolls clear. Offer the opposite
  // shield line before each attack, with space to settle before takeoff.
  const gates = [
    ['Freight', 184, 'arc', 9],
    // The short gap after the first gust needs a closer shield pair.
    ['Wheat bank', 655, 'repulsor', -9, 35],
    ['Silo ascent', m.silo + 100, 'ion', 9],
    ['Conveyor', m.silo + 1130, 'arc', -9],
    ['Berm', m.esses + 615, 'repulsor', 9],
    ['Wall exit', m.wall + 420, 'ion', -9],
    ['Underpass', m.underpass + 430, 'arc', 9],
  ].flatMap(([label, distance, type, lateral, lead = 65]) => {
    const id = label.toLowerCase().replace(' ', '-');
    return [
      {
        id: id + '-aegis',
        type: 'aegis',
        distance: distance - lead,
        lateral: -lateral,
        width: 7,
        length: 8,
        label: label + ' Aegis',
      },
      {
        id: id + '-' + type,
        type,
        distance,
        lateral,
        width: 7,
        length: 10,
        label: label + ' ' + type,
      },
    ];
  });
  return createDeviceLayout(track, [...strips, ...gates]).sort(
    (a, b) => a.distance - b.distance,
  );
}
