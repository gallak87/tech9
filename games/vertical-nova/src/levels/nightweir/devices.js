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
  // Shield first. Cross to the attacking lane with the change of bank.
  // Leave every launch centre and the entire final quay clear for passing.
  const pairs = [
    ['reservoir', 'arc', 230, 535, -9],
    ['terraces', 'repulsor', 1850, 2180, 8],
    ['boulevard', 'ion', 6500, 6840, 8],
    ['pressure', 'arc', 7660, 7990, -8],
    ['works', 'repulsor', 9500, 9840, 9],
    ['stairs', 'ion', 12620, 12950, -8],
    ['lock', 'arc', 15120, 15470, 9],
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
      label: 'Reservoir induction',
    },
    ...vectors,
    ...pairs,
  ]).sort((a, b) => a.distance - b.distance);
}
