import { createDeviceLayout } from '../../pickups/layout.js';

// Leave the sightlines across the vault and both touchdown zones clear.
// The two centred launch strips give a slower ship a way back up to speed.
const vector = (id, distance) => ({
  id: id + '-vector',
  type: 'vector',
  label: id + ' Vector',
  distance,
  lateral: 0,
  length: 52,
  width: 14,
  signalScale: 0.82,
  lowChevronWidth: 1.55,
  lowChevronSpacing: 8,
});
const pair = (id, type, s, t, lateral) => [
  {
    id: id + '-aegis',
    type: 'aegis',
    label: id + ' Aegis',
    distance: s,
    lateral,
    length: 8,
    width: 8,
  },
  {
    id: id + '-' + type,
    type,
    label: id + ' ' + type,
    distance: t,
    lateral: -lateral,
    length: 10,
    width: 6,
  },
];
export function createDevices(track) {
  return createDeviceLayout(track, [
    vector('mooring', 68),
    ...pair('sailcourt', 'arc', 790, 1020, -8),
    vector('falls-approach', track.jumps[0].takeoff - 163),
    ...pair('cistern', 'repulsor', 3820, 4050, 8),
    vector('petals', 4570),
    ...pair('ascent', 'arc', 5380, 5630, -8),
    vector('chapel-approach', track.jumps[1].takeoff - 220),
    ...pair('halo-exit', 'ion', 8670, 8920, 8),
    vector('return', 9190),
    ...pair('bronzewake', 'arc', 9760, 10010, -8),
  ]);
}
