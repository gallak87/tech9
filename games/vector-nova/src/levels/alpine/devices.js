import { createDeviceLayout } from '../../pickups/layout.js';

export function createDevices(track) {
  const plan = track.jumps.map((j, i) => ({
    id: j.id + '-vector',
    type: 'vector',
    distance: j.takeoff - 100,
    lateral: i === 1 ? 10.5 : -10.5,
    width: 10,
    lowChevronWidth: 1.2,
    length: 46,
    label: j.label + ' launch',
    signalScale: 0.65,
  }));
  // A shield on the opposite side precedes each weapon gate. Leave the
  // receivers clear for wing retraction and the turn at the bottom.
  for (const [id, type, s, side] of [
    ['ridge', 'arc', 435, 1],
    ['bluff', 'repulsor', 1520, -1],
    ['lodge', 'ion', 3430, -1],
    ['fir', 'arc', 4580, 1],
    ['slalom', 'repulsor', 5860, 1],
    ['belfry', 'ion', 8520, 1],
    ['gallery', 'repulsor', 9720, -1],
    ['chute', 'arc', 11420, -1],
    ['arena', 'ion', 14050, 1],
  ]) {
    for (const [kind, distance, lateral] of [
      ['aegis', s - 155, -9 * side],
      [type, s, 9 * side],
    ])
      plan.push({
        id: id + '-' + kind,
        type: kind,
        distance,
        lateral,
        width: 7,
        length: 9,
        label: id + ' ' + kind,
      });
  }
  for (const [id, distance, lateral] of [
    ['serac', 5030, 7],
    ['finish', 14600, -7],
  ])
    plan.push({
      id,
      type: 'vector',
      distance,
      lateral,
      width: 10,
      lowChevronWidth: 1.2,
      length: 34,
      label: id + ' speed trap',
    });
  return createDeviceLayout(track, plan).sort(
    (a, b) => a.distance - b.distance,
  );
}
