import { createDeviceLayout } from '../../pickups/layout.js';

// Keep the central line free and leave a full approach between the
// weapons and the thermal choices. Breach retains the same shield plates.
const pairs = [
  ['dock', 'arc', 210, 430, 8],
  ['shield-wall', 'repulsor', 2480, 2700, -8],
  ['coronal', 'ion', 3030, 3260, 8],
  // Keep both Arc posts in view before the cooling road rolls away.
  ['exchange', 'arc', 6075, 6250, -8],
  // Take the shield in the protected shoulder and cross as the fire ends.
  ['afterglow', 'arc', 11045, 11235, -14],
];

export function createHelionSupportShields() {
  return pairs.map(([id, , distance, , lateral]) => ({
    id: id + '-aegis',
    type: 'aegis',
    distance,
    lateral,
    width: 8,
    length: 8,
    label: id + ' Aegis',
  }));
}

function vector(id, distance, lateral = 0) {
  return {
    id: id + '-vector',
    type: 'vector',
    distance,
    lateral,
    width: 16,
    length: 52,
    label: id + ' Vector',
  };
}

export function createDevices(track) {
  const [radiator, prominence] = track.jumps;
  return createDeviceLayout(
    track,
    [
      vector('dock', 72),
      // Commit to the launch lane before reaching the strip. A ship on
      // the supported right branch can keep its line without a catapult.
      vector('radiator', radiator.takeoff - 150, 11),
      vector('rim', 3490),
      vector('prominence', prominence.takeoff - 150, 11),
      vector('return', 11280),
      ...createHelionSupportShields(),
      ...pairs.map(([id, type, , distance, lateral]) => ({
        id: id + '-' + type,
        type,
        distance,
        lateral: -Math.sign(lateral) * 8,
        width: 6,
        length: 10,
        label: id + ' ' + type,
      })),
    ].sort((a, b) => a.distance - b.distance),
  );
}
