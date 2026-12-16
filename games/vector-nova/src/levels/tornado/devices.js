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
    ['Freight', 340, 'arc', 9],
    ['Wheat bank', 1170, 'repulsor', -9],
    ['Silo ascent', m.silo + 480, 'ion', 9],
    ['Conveyor', m.silo + 1410, 'arc', -9],
    ['Berm', m.esses + 880, 'repulsor', 9],
    ['Wall exit', m.wall + 1020, 'ion', -9],
    ['Underpass', m.underpass + 430, 'arc', 9],
  ].flatMap(([label, distance, type, lateral]) => {
    const id = label.toLowerCase().replace(' ', '-');
    return [
      {
        id: id + '-aegis',
        type: 'aegis',
        distance: distance - 65,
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
