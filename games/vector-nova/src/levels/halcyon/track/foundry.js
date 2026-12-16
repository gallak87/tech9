import { transferPath } from '../../../track/transfer-path.js';

export const FOUNDRY_LEAP = Object.freeze({
  id: 'foundry-leap',
  takeoff: 2930,
  landingStart: 3105,
  landingEnd: 3255,
  recovery: 3265,
  targetSpeed: 155,
  launchAlignment: 115,
  recoveryDelay: 1.5,
});

// Two level roofs, 171.53 m apart and 29.96 m down to the receiver.
// The straight approach leaves the roll before the central Vector strip.
export function foundryPath(original) {
  return transferPath(original, FOUNDRY_LEAP, {
    start: 2250,
    exit: 3225,
    end: 3420,
    yaw: 120,
    pitch: 0,
    anchor: [339.721311, 538, 304.69334],
    radius: 253,
    approachHandles: [322, 147],
    exitHandles: [68, 70],
  });
}
