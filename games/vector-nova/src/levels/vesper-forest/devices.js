import { createDeviceLayout } from '../../pickups/layout.js';

// Give a stock Shrike about 0.7 s to cross from Aegis to the opposite
// weapon. Keep the centre open and both halves of each pair on dry road.
const placements = [
  ['saplight-vector', 'vector', 115, 0],
  ['grove-aegis', 'aegis', 880, 9],
  ['pillar-ion', 'ion', 1000, -9],
  ['gate-vector', 'vector', 1650, 3],
  // Both gates are visible on the inverted stretch before the dip crests.
  ['hollow-aegis', 'aegis', 1920, -9],
  ['hollow-arc', 'arc', 2040, 9],
  ['fork-vector', 'vector', 3420, 9],
  // Beyond the receiver, put Arc on the rising edge of the corkscrew.
  ['crown-aegis', 'aegis', 5040, 9],
  ['crown-arc', 'arc', 5160, -9],
  ['spill-vector', 'vector', 5740, 0],
  ['rootfall-aegis', 'aegis', 6990, 9],
  ['river-repulsor', 'repulsor', 7110, -9],
  ['return-vector', 'vector', 7820, -9],
  ['return-aegis', 'aegis', 8020, -9],
  ['return-arc', 'arc', 8140, 9],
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
      ...(type === 'vector'
        ? { lowChevronSpacing: 8, lowChevronWidth: 1.55 }
        : {}),
      label: id
        .replace('-', ' ')
        .replace(/^./, (letter) => letter.toUpperCase()),
    })),
  );
}
