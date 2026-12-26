import { createDeviceLayout } from '../../pickups/layout.js';

// Pairs give the stock Bastion 0.75 s at cruise to change sides. Leave
// both hazard decisions, the roll and the whole vent transfer gate-free.
const placements = [
  ['ashgate-vector', 'vector', 96, 0],
  ['ember-aegis', 'aegis', 270, 9],
  ['ember-arc', 'arc', 390, -9],
  ['drawdown-aegis', 'aegis', 1830, -9],
  ['drawdown-arc', 'arc', 1950, 9],
  ['curtain-aegis', 'aegis', 2900, 9],
  ['curtain-ion', 'ion', 3020, -9],
  ['curtain-vector', 'vector', 3780, 5],
  ['furnace-vector', 'vector', 5280, 0],
  ['crown-aegis', 'aegis', 6880, -9],
  ['crown-arc', 'arc', 7000, 9],
  ['return-vector', 'vector', 7920, -6],
  ['return-aegis', 'aegis', 8120, 9],
  ['return-repulsor', 'repulsor', 8240, -9],
];

export function createDevices(track) {
  return createDeviceLayout(
    track,
    placements.map(([id, type, distance, lateral]) => ({
      id,
      type,
      distance,
      lateral,
      width: type === 'vector' ? 18 : 8,
      length: type === 'vector' ? 68 : 10,
      label: id
        .replace('-', ' ')
        .replace(/^./, (letter) => letter.toUpperCase()),
    })),
  );
}
