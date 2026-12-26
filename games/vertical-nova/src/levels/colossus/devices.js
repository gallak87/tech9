import { createDeviceLayout } from '../../pickups/layout.js';

export function createDevices(track) {
  const devices = track.jumps.map((jump) => ({
    id: jump.id + '-vector',
    type: 'vector',
    distance: jump.takeoff - 110,
    lateral: 0,
    width: 26,
    length: 45,
    lowChevronSpacing: 9,
    lowChevronWidth: 1.85,
    label: jump.label + ' induction',
  }));
  // Cross the clear middle once per pair. Avoid the moving tools, grinder
  // aprons and the rockfall exits where the road itself needs the whole lane.
  for (const [id, type, start, end, lateral] of [
    ['intake', 'arc', 160, 455, 10],
    ['screw', 'ion', 910, 1230, -10],
    ['dive', 'repulsor', 2960, 3300, 10],
    ['crossfeed', 'arc', 4435, 4750, -10],
    ['auger', 'ion', 5410, 5730, 10],
    ['return', 'repulsor', 7870, 8180, -10],
    ['crown', 'arc', 8780, 9090, 10],
  ]) {
    for (const [kind, distance, x] of [
      ['aegis', start, lateral],
      [type, end, -lateral],
    ])
      devices.push({
        id: id + '-' + kind,
        type: kind,
        distance,
        lateral: x,
        width: 7,
        length: 10,
        label: id + ' ' + kind,
      });
  }
  return createDeviceLayout(track, devices).sort(
    (a, b) => a.distance - b.distance,
  );
}
