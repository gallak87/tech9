import { createDeviceLayout } from '../../pickups/layout.js';

export const HALCYON_TRACK_ID = 'halcyon-viaduct-4-compact';

const DESCENT_AEGIS = {
  id: 'aegis-descent',
  type: 'aegis',
  distance: 880,
  lateral: 6,
  width: 5,
  length: 8,
  label: 'Descent aegis',
  rationale: 'Shield on the opposite line 20 m before the first Arc gate.',
};

export const HALCYON_DEVICE_SCENARIOS = {
  'aegis-impact': {
    label: 'AEGIS · collect, then steer left into rail',
    state: {
      distance: DESCENT_AEGIS.distance - 20,
      lateral: DESCENT_AEGIS.lateral,
      speed: 0,
      heading: 0,
    },
  },
};

// Authored metres on the existing 5 km route. Lateral follows track.sample's
// geometric right axis, which appears on the driver's left. No route mutation.
const PLAN = [
  {
    id: 'vector-launch',
    type: 'vector',
    distance: 70,
    lateral: 0,
    width: 14,
    length: 54,
    label: 'Launch vector',
    rationale: 'Wide early introduction while launch speed is still building.',
  },
  DESCENT_AEGIS,
  {
    id: 'arc-descent',
    type: 'arc',
    distance: 900,
    lateral: -6,
    width: 5,
    length: 10,
    label: 'Descent arc shot',
    rationale: 'First weapon at 18% of the lap, clear of the starting grid.',
  },
  {
    id: 'vector-transit',
    type: 'vector',
    distance: 1240,
    lateral: -2,
    width: 10,
    length: 54,
    label: 'Transit vector',
    rationale: 'Gentle ascending transit alignment after the early descent.',
  },
  {
    id: 'aegis-gallery-exit',
    type: 'aegis',
    distance: 1550,
    lateral: -6,
    width: 5,
    length: 8,
    label: 'Gallery exit aegis',
    rationale: 'Shield 150 m ahead of the skyline Repulsor.',
  },
  {
    id: 'repulsor-skyline',
    type: 'repulsor',
    distance: 1700,
    lateral: 6,
    width: 5,
    length: 10,
    label: 'Skyline repulsor',
    rationale: 'Optional weapon line on the skyline ascent at 34%.',
  },
  {
    id: 'aegis-meridian',
    type: 'aegis',
    distance: 2350,
    lateral: 6,
    width: 5,
    length: 8,
    label: 'Meridian aegis',
    rationale: 'Shield 150 m ahead of the corkscrew Arc gate.',
  },
  {
    id: 'arc-meridian',
    type: 'arc',
    distance: 2500,
    lateral: -6,
    width: 5,
    length: 10,
    label: 'Meridian arc shot',
    rationale: 'Optional weapon line through the corkscrew at midlap.',
  },
  {
    id: 'vector-sky-exit',
    type: 'vector',
    distance: 2960,
    lateral: 2,
    width: 10,
    length: 54,
    label: 'Sky exit vector',
    rationale:
      'Readable low-curvature exit after the roll has returned upright.',
  },
  {
    id: 'aegis-plunge',
    type: 'aegis',
    distance: 3430,
    lateral: 6,
    width: 5,
    length: 8,
    label: 'Plunge aegis',
    rationale: 'Shield on the opposite line 20 m before the Ion Wake.',
  },
  {
    id: 'ion-plunge',
    type: 'ion',
    distance: 3450,
    lateral: -6,
    width: 5,
    length: 10,
    label: 'Plunge ion wake',
    rationale: 'Leaves a wake down the steepest part of the Cascade plunge.',
  },
  {
    id: 'aegis-canal-entry',
    type: 'aegis',
    distance: 4230,
    lateral: -6,
    width: 5,
    length: 8,
    label: 'Canal entry aegis',
    rationale: 'Shield on the opposite line 20 m before the canal Repulsor.',
  },
  {
    id: 'repulsor-canal',
    type: 'repulsor',
    distance: 4250,
    lateral: 6,
    width: 5,
    length: 10,
    label: 'Canal repulsor',
    rationale: 'Final weapon at 85%, entering the canal recovery.',
  },
  {
    id: 'vector-canal',
    type: 'vector',
    distance: 4500,
    lateral: -2,
    width: 10,
    length: 54,
    label: 'Canal vector',
    rationale: 'Recovery alignment beyond the plunge and canal entry bend.',
  },
];

export function createHalcyonDevices(track) {
  if (track?.id !== HALCYON_TRACK_ID) return [];
  return createDeviceLayout(track, PLAN);
}
