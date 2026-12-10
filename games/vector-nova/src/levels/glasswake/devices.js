import { createDeviceLayout } from '../../pickups/layout.js';

// Circuit-owned metres; attack gates are optional lanes on settled road.
// Preserve launch help and leave flight/recovery and major roll transitions clear.
const PLAN = [
  {
    id: 'berth-vector',
    type: 'vector',
    distance: 70,
    lateral: 0,
    width: 14,
    length: 54,
    label: 'Berth vector',
  },
  // Offer protection before the first frost band on the gallery approach.
  {
    id: 'gallery-aegis',
    type: 'aegis',
    distance: 1010,
    lateral: -6,
    width: 7,
    length: 8,
    label: 'Gallery aegis',
  },
  {
    id: 'gallery-vector',
    type: 'vector',
    distance: 1090,
    lateral: 0,
    width: 14,
    length: 54,
    label: 'Gallery vector',
  },
  // Use the clear starboard lane beside port frost, over 430 m before the first gap.
  {
    id: 'gallery-arc',
    type: 'arc',
    distance: 1140,
    lateral: 6,
    width: 5,
    length: 10,
    label: 'Gallery arc',
  },
  {
    id: 'mouth-aegis',
    type: 'aegis',
    distance: 2220,
    lateral: -6,
    width: 7,
    length: 8,
    label: 'Auroral rim aegis',
  },
  // The second catch is over 220 m behind; the wake ends before the chasm dive.
  {
    id: 'rim-ion',
    type: 'ion',
    distance: 2340,
    lateral: 6,
    width: 5,
    length: 10,
    label: 'Auroral rim ion',
  },
  {
    id: 'rim-vector',
    type: 'vector',
    distance: 2710,
    lateral: 0,
    width: 14,
    length: 54,
    label: 'Rim vector',
  },
  {
    id: 'return-vector',
    type: 'vector',
    distance: 4430,
    lateral: 0,
    width: 14,
    length: 54,
    label: 'Return vector',
  },
  {
    id: 'chasm-aegis',
    type: 'aegis',
    distance: 4475,
    lateral: 6,
    width: 7,
    length: 8,
    label: 'Thawlight aegis',
  },
  // Wait until the rising exit levels out for a compact pack pulse.
  {
    id: 'return-repulsor',
    type: 'repulsor',
    distance: 4500,
    lateral: -6,
    width: 5,
    length: 10,
    label: 'Thawlight repulsor',
  },
  {
    id: 'berth-aegis',
    type: 'aegis',
    distance: 4700,
    lateral: -6,
    width: 7,
    length: 8,
    label: 'Berth return aegis',
  },
  // The docking bend releases into a clear run across the lap line.
  {
    id: 'berth-arc',
    type: 'arc',
    distance: 4800,
    lateral: 6,
    width: 5,
    length: 10,
    label: 'Berth return arc',
  },
];

export const createDevices = (track) => createDeviceLayout(track, PLAN);
