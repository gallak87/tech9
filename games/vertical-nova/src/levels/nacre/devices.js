import { createDeviceLayout } from '../../pickups/layout.js';

const vector = (id, label, distance, lateral = 0, width = 14) => ({
  id,
  label,
  type: 'vector',
  distance,
  lateral,
  width,
  length: 54,
  lowChevronSpacing: 8,
  lowChevronWidth: 1.55,
});
const gate = (id, label, type, distance, lateral) => ({
  id,
  label,
  type,
  distance,
  lateral,
  width: type === 'aegis' ? 7 : 5,
  length: type === 'aegis' ? 8 : 10,
});

// Positive lateral is pilot-left. Shield or accelerate on the first uphill
// right, then cross with the opening bend for Arc. Keep both animal passes
// clear of attack gates and leave the centre free through each pair.
const PLAN = [
  vector('tide-vector', 'Tide vector', 70),
  gate('causeway-aegis', 'Causeway aegis', 'aegis', 580, -9),
  vector('breaker-vector', 'Breaker vector', 580, 10, 11),
  gate('causeway-arc', 'Causeway arc', 'arc', 860, 9),
  vector('storm-vector', 'Storm vector', 1720),
  gate('trench-aegis', 'Trench aegis', 'aegis', 3920, 8),
  gate('trench-repulsor', 'Trench repulsor', 'repulsor', 4130, -8),
  vector('abyss-vector', 'Caldera vector', 6490),
  gate('return-aegis', 'Undertow aegis', 'aegis', 7790, -8),
  gate('return-ion', 'Undertow ion wake', 'ion', 8010, 8),
];

export const createDevices = (track) => createDeviceLayout(track, PLAN);
