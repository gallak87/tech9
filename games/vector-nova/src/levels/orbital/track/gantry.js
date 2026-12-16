import { transferPath } from '../../../track/transfer-path.js';

export const GANTRY_LEAP = Object.freeze({
  id: 'gantry-leap',
  takeoff: 1745,
  landingStart: 1855,
  landingEnd: 2025,
  recovery: 2035,
  targetSpeed: 160,
  launchAlignment: 105,
  recoveryDelay: 1.5,
});

// The receiver is 14.3 m higher than the launch deck but sits 16.2 m below
// its tangent. Gravity brings both a cruising and a boosted ship back down.
export function gantryPath(original) {
  return transferPath(original, GANTRY_LEAP, {
    start: 1140,
    exit: 1945,
    end: 2315,
    yaw: 33.5,
    pitch: 16,
    anchor: [39.1123, 90, -231.66214],
    radius: 185,
    approachHandles: [205, 175],
    exitHandles: [130, 140],
  });
}
