import { createDeviceLayout } from '../../pickups/layout.js';
export function createDevices(track) {
  const vectors = track.jumps.map((j) => ({
    id: j.id + '-vector',
    type: 'vector',
    signalScale: 0.45,
    lowChevronSpacing: 8,
    lowChevronWidth: 1.55,
    distance: j.takeoff - 105,
    lateral: 0,
    width: 26,
    length: 48,
    label: j.label + ' launch induction',
  }));
  // Change lanes as the banks unwind. Keep the plunge itself and all
  // four receiving corridors clear so long landings retain both lines.
  const pairs = [
    ['crown', 'arc', 295, 665, -9],
    ['ribs', 'ion', 4440, 4820, 9],
    ['fault', 'repulsor', 5780, 6160, -9],
    ['gallery', 'arc', 10340, 10750, -9],
    ['daybreak', 'repulsor', 13950, 14330, 9],
    ['stair', 'ion', 17900, 18300, 9],
    ['meridian', 'arc', 19330, 19730, -9],
    ['weave', 'repulsor', 23980, 24400, 9],
  ].flatMap(([name, type, first, last, lane]) => [
    {
      id: name + '-aegis',
      type: 'aegis',
      distance: first,
      lateral: lane,
      width: 8,
      length: 8,
      label: name + ' shield',
    },
    {
      id: name + '-' + type,
      type,
      distance: last,
      lateral: -lane,
      width: 7,
      length: 10,
      label: name + ' ' + type,
    },
  ]);
  return createDeviceLayout(track, [
    {
      id: 'grid-vector',
      type: 'vector',
      distance: 68,
      lateral: 0,
      width: 17,
      length: 52,
      label: 'Crown induction',
    },
    ...vectors,
    ...pairs,
  ]).sort((a, b) => a.distance - b.distance);
}
