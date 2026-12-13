import { createDeviceLayout } from '../../pickups/layout.js';

// Offsets are metres from the start of each carrier's road. The central
// Vector strips keep their launch run-ups. Combat gates sit in optional lanes
// between the receiving zone and the next approach.
const plan = {
  'nomad-tailforge': [
    ['vector', 360, 0],
    ['aegis', 425, -12],
    ['arc', 510, 12],
  ],
  'nomad-shoulder-ascent': [
    ['aegis', 520, 9],
    ['repulsor', 600, -8],
    ['vector', 760, 0],
  ],
  'nomad-high-balcony': [
    ['aegis', 920, -9],
    ['arc', 944, 8],
  ],
  // Portside has a long enough supported deck for the full Ion emission.
  'nomad-portside-dive': [
    ['aegis', 1050, 8],
    ['ion', 1110, -9],
    ['aegis', 1855, -9, 'exit-aegis'],
    ['repulsor', 1930, 9],
  ],
  'nomad-freight-cathedral': [
    ['aegis', 535, 9],
    ['arc', 620, -8],
  ],
  'nomad-overtaking-wall': [
    // This weapon sits just past the receiver. Keep the shield on the exit.
    ['aegis', 498, -9],
    ['repulsor', 517, 8],
  ],
  'nomad-passing-deck': [
    ['aegis', 1620, 9],
    ['arc', 1672, -9],
  ],
  'nomad-lower-hold': [
    ['aegis', 520, -9],
    ['repulsor', 600, 8],
    ['vector', 760, 0],
  ],
  'nomad-crane-alley': [
    ['aegis', 540, 9],
    ['arc', 620, -8],
  ],
  'nomad-saltwind': [
    ['vector', 760, 0],
    ['aegis', 809, -9],
    ['repulsor', 865, 9],
  ],
  'nomad-terminus': [
    ['aegis', 855, 9],
    ['arc', 885, -8],
  ],
};

// A shallow approach compresses fine strokes. Keep seven legible gold
// chevrons on the 65 m strips when the Low preset removes bloom.
const vectorMarkings = { lowChevronSpacing: 8, lowChevronWidth: 1.55 };

const dimensions = {
  aegis: { length: 8, width: 10 },
  vector: { length: 65, width: 14 },
  arc: { length: 10, width: 10 },
  ion: { length: 10, width: 10 },
  repulsor: { length: 10, width: 10 },
};

export function createDevices(track) {
  const devices = [];
  for (const carrier of track.carriers) {
    const placements = plan[carrier.id] ?? [];
    for (const [type, offset, lateral, suffix = type] of placements) {
      const id = `${carrier.id}-${suffix}`;
      const distance = carrier.start + offset;
      const { length, width } = dimensions[type];
      const start = distance - length / 2;
      const end = distance + length / 2;
      if (
        start < carrier.start + 12 ||
        end > carrier.end - 35 ||
        end >= track.finishDistance ||
        track.jumps.some(
          (jump) =>
            end + 8 >= jump.takeoff &&
            start - 8 <= Math.max(jump.landingEnd, jump.recovery),
        )
      )
        throw new Error(`Device ${id} is outside the safe convoy road`);
      devices.push({
        id,
        type,
        distance,
        lateral,
        ...(type === 'vector' ? vectorMarkings : {}),
        length,
        width,
        label: carrier.name,
      });
    }
  }
  return createDeviceLayout(track, devices);
}
