import { createDeviceLayout } from '../../pickups/layout.js';

// Circuit-owned metres; attack gates are optional lanes on settled road.
// Preserve launch help and leave flight/recovery and major roll transitions clear.
// A grazing view up the launch ramps reduces sub-metre marks to single
// pixels on Low. Keep five solid gold chevrons on each 54 m deck.
const vectorMarkings = { lowChevronSpacing: 8, lowChevronWidth: 1.55 };
const PLAN = [
  {
    id: 'tide-vector',
    type: 'vector',
    ...vectorMarkings,
    distance: 70,
    lateral: 0,
    width: 14,
    length: 54,
    label: 'Tide vector',
  },
  {
    id: 'causeway-aegis',
    type: 'aegis',
    distance: 430,
    lateral: 6,
    width: 7,
    length: 8,
    label: 'Causeway aegis',
  },
  {
    id: 'causeway-arc',
    type: 'arc',
    distance: 620,
    lateral: -6,
    width: 5,
    length: 10,
    label: 'Causeway arc',
  },
  {
    id: 'breaker-vector',
    type: 'vector',
    ...vectorMarkings,
    distance: 780,
    lateral: 0,
    width: 14,
    length: 54,
    label: 'Breaker vector',
  },
  // The second pair is beyond Storm Leap recovery.
  {
    id: 'breach-aegis',
    type: 'aegis',
    distance: 1725,
    lateral: 6,
    width: 7,
    length: 8,
    label: 'Surface breach aegis',
  },
  {
    id: 'breaker-arc',
    type: 'arc',
    distance: 1750,
    lateral: -6,
    width: 5,
    length: 10,
    label: 'Surface breach arc',
  },
  {
    id: 'trench-vector',
    type: 'vector',
    ...vectorMarkings,
    distance: 2070,
    lateral: 0,
    width: 14,
    length: 54,
    label: 'Trench vector',
  },
  {
    id: 'trench-aegis',
    type: 'aegis',
    distance: 2230,
    lateral: -6,
    width: 7,
    length: 8,
    label: 'Trench aegis',
  },
  {
    id: 'trench-repulsor',
    type: 'repulsor',
    distance: 2330,
    lateral: 6,
    width: 5,
    length: 10,
    label: 'Trench repulsor',
  },
  {
    id: 'deep-trench-aegis',
    type: 'aegis',
    distance: 2700,
    lateral: 6,
    width: 7,
    length: 8,
    label: 'Deep trench aegis',
  },
  // The trench opens into a gentle bend, 445 m before the Abyss takeoff.
  {
    id: 'trench-arc',
    type: 'arc',
    distance: 2840,
    lateral: -6,
    width: 5,
    length: 10,
    label: 'Trench arc',
  },
  {
    id: 'abyss-vector',
    type: 'vector',
    ...vectorMarkings,
    distance: 3020,
    lateral: 0,
    width: 14,
    length: 54,
    label: 'Abyss vector',
  },
  // Place the wake after Abyss recovery with room for emission before the seam.
  {
    id: 'return-aegis',
    type: 'aegis',
    distance: 4000,
    lateral: 6,
    width: 7,
    length: 8,
    label: 'Eye ascent aegis',
  },
  {
    id: 'return-ion',
    type: 'ion',
    distance: 4100,
    lateral: -6,
    width: 5,
    length: 10,
    label: 'Eye ascent ion wake',
  },
];

export const createDevices = (track) => createDeviceLayout(track, PLAN);
