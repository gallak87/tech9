import { createDeviceLayout } from '../../pickups/layout.js';

export function createDevices(track) {
  const plan = [];
  function add(name, type, distance, lateral, width = 8, length = 10) {
    const id = name + '-' + type;
    const glyphs =
      type === 'vector' ? { lowChevronSpacing: 8, lowChevronWidth: 1.48 } : {};
    plan.push({
      id,
      type,
      distance,
      lateral,
      width,
      length,
      ...glyphs,
      label: id.replaceAll('-', ' '),
    });
  }
  // Geometric +X is pilot-left. The fast line at the last crest commits
  // to the inside of the right-hander and gives up the wide lap-two entry.
  for (const [id, s, x] of [
    ['grid', 80, 0],
    ['lensward', 1640, 0],
    ['bearing', 4480, -12],
    ['meridian', 6660, 10],
    ['far-image', 7730, 0],
    ['wall', 9890, 3],
    ['home', 12220, -13],
  ])
    add(id, 'vector', s, x, x ? 13 : 19, 54);
  for (const [id, s, x, weapon, offset] of [
    ['first', 280, 8, 'repulsor', 162],
    ['rise', 1100, -8, 'arc', 155],
    ['stacks', 2890, -8, 'ion', 165],
    ['vault', 3830, 8, 'arc', 158],
    ['shadow', 5780, 8, 'repulsor', 167],
    ['fork', 6900, -8, 'arc', 160],
    ['fold', 9360, 8, 'ion', 172],
    ['towers', 10820, -8, 'repulsor', 174],
    ['return', 11600, 8, 'arc', 170],
  ]) {
    add(id, 'aegis', s, x);
    add(id, weapon, s + offset, -x);
  }
  return createDeviceLayout(
    track,
    plan.sort((a, b) => a.distance - b.distance),
  );
}
