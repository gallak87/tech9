import { createDeviceLayout } from '../../pickups/layout.js';

// Offsets are metres from the start of each carrier's road. The central
// Vector strips keep their launch run-ups. Combat gates sit in optional lanes
// between the receiving zone and the next approach. Short holds pair a shield
// with an early pulse on the opposite side. Leave the Portside exit clear
// so the field can regain speed after crossing the Ion wake.
const plan = {
  'nomad-tailforge': [
    ['vector', 360, 0],
    ['aegis', 494, -10],
    ['repulsor', 595, 15],
  ],
  'nomad-shoulder-ascent': [
    ['aegis', 885, 9],
    ['repulsor', 1145, -9],
    ['vector', 1480, 0],
  ],
  'nomad-high-balcony': [
    ['aegis', 1320, -9],
    ['arc', 1570, 9],
  ],
  'nomad-portside-dive': [
    ['aegis', 1145, 9],
    ['ion', 1410, -9],
  ],
  'nomad-freight-cathedral': [
    ['aegis', 550, -9],
    ['repulsor', 766, 9],
  ],
  'nomad-overtaking-wall': [
    ['aegis', 645, 9],
    ['repulsor', 924, -9],
  ],
  'nomad-passing-deck': [
    ['aegis', 1600, -9],
    ['arc', 1900, 9],
  ],
  'nomad-lower-hold': [
    ['aegis', 702, 9],
    ['repulsor', 982, -9],
    ['vector', 1650, 0],
  ],
  'nomad-crane-alley': [
    ['aegis', 550, -9],
    ['repulsor', 738, 9],
  ],
  'nomad-saltwind': [
    ['aegis', 640, 9],
    ['repulsor', 928, -9],
    ['vector', 1870, 0],
  ],
  'nomad-terminus': [
    ['aegis', 1590, -9],
    ['arc', 1840, 9],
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
    for (const [type, offset, lateral] of placements) {
      const id = `${carrier.id}-${type}`;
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
