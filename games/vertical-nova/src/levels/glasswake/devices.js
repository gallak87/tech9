import { createDeviceLayout } from '../../pickups/layout.js';

export function createDevices(track) {
  const gear = [];
  // Let the middle line recover enough launch speed after an impact.
  for (const jump of track.jumps)
    gear.push({
      id: jump.id + '-vector',
      label: jump.label + ' vector',
      type: 'vector',
      distance: jump.takeoff - 120,
      lateral: 0,
      width: 34,
      length: 56,
      signalScale: 0.48,
      lowChevronSpacing: 8,
      lowChevronWidth: 1.65,
    });
  // Only shielding on the approaches. An ion wake lasts long enough to
  // disrupt a following ship even after it has cleared a launch strip.
  for (const [id, distance, type, lateral] of [
    ['ridge', 180, 'arc', -8],
    ['rift', 1180, null, 8],
    ['crown', 3210, 'repulsor', -9],
    ['night', 3750, 'arc', 9],
    ['wake', 5610, null, -8],
    ['tail', 7530, 'ion', 9],
    ['return', 8490, 'arc', -9],
  ]) {
    for (const shield of [true, false]) {
      const kind = shield ? 'aegis' : type;
      if (!kind) continue;
      gear.push({
        id: id + '-' + kind,
        type: kind,
        label: kind + ' lane',
        distance: distance - (shield ? 65 : 0),
        lateral: shield ? -lateral : lateral,
        width: 8,
        length: 10,
      });
    }
  }
  return createDeviceLayout(track, gear).sort(
    (a, b) => a.distance - b.distance,
  );
}
