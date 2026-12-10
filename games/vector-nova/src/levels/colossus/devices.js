import { createDeviceLayout } from '../../pickups/layout.js';
export function createDevices(track) {
  const devices = track.jumps.map((jump) => ({
    id: jump.id + '-vector',
    type: 'vector',
    distance: jump.takeoff - 110,
    lateral: 0,
    width: 26,
    length: 45,
    label: jump.label + ' induction',
  }));
  const placements = [
    ['intake', 'aegis', 160, 14],
    ['intake', 'arc', 280, -14],
    ['screw', 'aegis', -10, -12],
    ['screw', 'ion', 60, 12],
    ['press', 'aegis', 30, -18],
    ['dive', 'aegis', 70, -13],
    ['dive', 'repulsor', 160, 13],
    ['crossfeed', 'aegis', 30, -17],
    // Give drivers the choice on the flat deck beyond the second belt.
    ['auger', 'aegis', -50, -12],
    ['auger', 'arc', 40, 12],
    ['gantry', 'aegis', -10, 0],
    ['return', 'aegis', 85, 14],
    ['return', 'repulsor', 170, -14],
    ['dispatch', 'aegis', -45, 14],
    ['rise', 'vector', 180, 0],
    ['counterweight', 'aegis', 60, 18],
    ['counterweight-exit', 'aegis', 395, 14, 'counterweight'],
    ['counterweight', 'arc', 430, -14],
    ['cooling', 'aegis', -40, 18],
    ['cooling', 'ion', 60, -18],
    ['crown', 'vector', 180, 0],
    ['crown', 'aegis', 355, 14],
    ['headstock', 'arc', 80, -14],
  ];
  for (const [id, type, offset, lateral, section = id] of placements)
    devices.push({
      id: id + '-' + type,
      type,
      distance: track.sections.find((s) => s.id === section).start + offset,
      lateral,
      width: type === 'vector' ? 26 : 7,
      length: type === 'vector' ? 45 : 10,
      label: id + ' ' + type,
    });
  return createDeviceLayout(track, devices).sort(
    (a, b) => a.distance - b.distance,
  );
}
