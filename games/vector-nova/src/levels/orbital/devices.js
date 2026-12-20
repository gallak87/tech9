import { createDeviceLayout } from '../../pickups/layout.js';

// Circuit-owned metres; attack gates are optional lanes on settled road.
// Preserve launch help and leave flight/recovery and major roll transitions clear.
const PLAN = [
  {
    id: 'departure-vector',
    type: 'vector',
    distance: 122,
    lateral: 0,
    width: 14,
    length: 20,
    label: 'Departure vector',
  },
  {
    id: 'rise-aegis',
    type: 'aegis',
    distance: 345,
    lateral: 6,
    width: 7,
    length: 8,
    label: 'Departure aegis',
  },
  // The settled rising bank lets the launch pack choose a close-range pulse.
  {
    id: 'rise-repulsor',
    type: 'repulsor',
    distance: 475,
    lateral: -6,
    width: 5,
    length: 10,
    label: 'Departure repulsor',
  },
  ...[
    ['overlook-aegis', 'aegis', 1030, -12, 'Lookout aegis'],
    ['overlook-ion', 'ion', 1190, 12, 'Lookout ion'],
    ['catch-vector', 'vector', 1950, 6, 'Catch vector'],
    ['catch-aegis', 'aegis', 2130, 12, 'Low catch aegis'],
    ['catch-arc', 'arc', 2220, -12, 'Low catch arc'],
    ['transfer-vector', 'vector', 3310, 0, 'Gantry vector'],
    ['wall-ride-aegis', 'aegis', 4720, 12, 'Limb aegis'],
    ['wall-ride-ion', 'ion', 4790, -12, 'Limb ion'],
    ['apogee-aegis', 'aegis', 6040, 11, 'Apogee aegis'],
    ['keel-vector', 'vector', 6210, 0, 'Keel vector'],
    ['approach-aegis', 'aegis', 7630, -12, 'Approach aegis'],
    ['approach-arc', 'arc', 7700, 12, 'Approach arc'],
    ['dock-vector', 'vector', 8370, 8, 'Docking vector'],
  ].map(([id, type, distance, lateral, label]) => ({
    id,
    type,
    distance,
    lateral,
    label,
    width: type === 'vector' ? 20 : 8,
    length: type === 'vector' ? 54 : 10,
  })),
];
export const createDevices = (track) => createDeviceLayout(track, PLAN);
