import { createSnowRelease } from '@worldkit/environment/weather';

// Fit the release to the arch and to the advancing split in the wide wall.
// Keep the first spray on the inside of the eave, clear of the racing line.
function arch([x, y, z, w]) {
  return {
    position: [
      84 - w * 151,
      55 + 40 * Math.sin(0.34 + w * 2.8) + 22 * (x - 0.5),
      (z - 0.5) * 143,
    ],
    velocity: [-15, 0, -36 - y * 15],
    delay: 0.26 * w + x * 0.25,
  };
}

function wall([x, y, z, w]) {
  return {
    position: [-48, 68 + w * 131 + 22 * (x - 0.5), (z - 0.5) * 409],
    velocity: [-26 - w * 38, 0, (y - 0.5) * 49],
    delay: 0.36 * Math.abs(z - 0.41) + x * 0.25,
  };
}

export function createCalvingPowder({
  count = 160,
  lowCount = 70,
  opening = false,
} = {}) {
  const { mesh, splinters, update } = createSnowRelease({
    count,
    sampleEmitter: opening ? arch : wall,
    powderDrop: opening ? 184 : 284,
    spallDrop: opening ? 258 : 364,
  });
  mesh.name = 'Glasswake / calving ice powder';
  mesh.renderOrder = 2;
  mesh.userData.aoExclude = true;
  splinters.name = 'Glasswake / calving ice splinters';
  splinters.userData.aoExclude = true;
  // Both draws are owned by the environment's single disposal traversal.
  return {
    mesh,
    update(event, settings = {}) {
      update(event.separation, settings.quality === 'low' ? lowCount : count);
    },
  };
}
