import { createDeviceLayout } from '../../pickups/layout.js';

// Circuit-owned metres; attack gates are optional lanes on settled road.
// Preserve launch help and leave flight/recovery and major roll transitions clear.
const PLAN = [
  {
    id: 'saplight-vector',
    type: 'vector',
    distance: 70,
    lateral: 0,
    width: 14,
    length: 54,
    label: 'Saplight vector',
  },
  // Protection before the hollow chase, on the approach after the sap choice.
  {
    id: 'grove-aegis',
    type: 'aegis',
    distance: 530,
    lateral: 6,
    width: 7,
    length: 8,
    label: 'Grove aegis',
  },
  // Enter the hollow on its brief straight: a wake suits the winding chase better than aimed fire.
  {
    id: 'pillar-ion',
    type: 'ion',
    distance: 630,
    lateral: -6,
    width: 5,
    length: 10,
    label: 'Pillar ion',
  },
  {
    id: 'grove-vector',
    type: 'vector',
    distance: 1100,
    lateral: 0,
    width: 14,
    length: 54,
    label: 'Grove vector',
  },
  {
    id: 'crown-aegis',
    type: 'aegis',
    lateral: -6,
    width: 7,
    length: 8,
    label: 'Crown aegis',
  },
  // Both gates are beyond the Crown Leap recovery, before Canopy Plunge.
  {
    id: 'crown-arc',
    type: 'arc',
    distance: 2250,
    lateral: 6,
    width: 5,
    length: 10,
    label: 'Crown exit arc',
  },
  {
    id: 'bloomspan-vector',
    type: 'vector',
    distance: 2520,
    lateral: 0,
    width: 14,
    length: 54,
    label: 'Bloomspan vector',
  },
  {
    id: 'vault-vector',
    type: 'vector',
    distance: 4100,
    lateral: 0,
    width: 14,
    length: 54,
    label: 'Vault vector',
  },
  {
    id: 'vault-aegis',
    type: 'aegis',
    lateral: 6,
    width: 7,
    length: 8,
    label: 'Vault aegis',
  },
  // A nearly level vault release gives a brief close-range pulse before Dawnscar turns.
  {
    id: 'vault-repulsor',
    type: 'repulsor',
    distance: 4420,
    lateral: -6,
    width: 5,
    length: 10,
    label: 'Vault repulsor',
  },
  {
    id: 'rootfall-aegis',
    type: 'aegis',
    lateral: -6,
    width: 7,
    length: 8,
    label: 'Dawnscar aegis',
  },
  // The last bend has released: the burst follows the open run across the start line.
  {
    id: 'dawnscar-arc',
    type: 'arc',
    distance: 4680,
    lateral: 6,
    width: 5,
    length: 10,
    label: 'Dawnscar arc',
  },
];

export const createDevices = (track) => {
  const distances = {
    'crown-aegis': track.jumps[0].recovery + 28,
    'crown-arc': track.jumps[0].recovery + 80,
    'bloomspan-vector': track.inversions[0].start - 45,
    'vault-vector': track.jumps[1].takeoff - 95,
    'vault-aegis': track.jumps[1].recovery + 25,
    'vault-repulsor': track.jumps[1].recovery + 50,
    'rootfall-aegis': track.length - 155,
    'dawnscar-arc': track.length - 75,
  };
  return createDeviceLayout(
    track,
    PLAN.map((device) => ({
      ...device,
      distance: distances[device.id] ?? device.distance,
    })),
  );
};
