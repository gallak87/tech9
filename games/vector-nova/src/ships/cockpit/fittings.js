// Millimetres from the spindle, +Z toward the pilot. Tilt is the inward
// slope of the grip. Pad depths run from index to little finger, measured
// forward from the grip center. The first paddleCount fingers rest on
// the shifter, the rest follow the curved rubber.
export const fittings = {
  kestrel: {
    center: [181, 54, 5],
    tilt: 0,
    padDepth: [46, 42, 37, 31],
    paddleCount: 0,
    thumb: [134, 60, 37],
    cloth: 0x961521,
  },
  shrike: {
    center: [181, 29, -3],
    tilt: 0.03,
    padDepth: [36, 35, 33, 36],
    paddleCount: 0,
    thumb: [134, 39, 70],
    cloth: 0x00777a,
  },
  bastion: {
    center: [134, 12, -6],
    tilt: -0.04,
    padDepth: [51, 51, 51, 49],
    paddleCount: 4,
    thumb: [101, -4, 66],
    cloth: 0xc6500e,
  },
  needle: {
    center: [188, 23, 1],
    tilt: 0.18,
    padDepth: [56, 54, 36, 37],
    paddleCount: 2,
    thumb: [136, 17, 71],
    cloth: 0x7539ab,
  },
};
