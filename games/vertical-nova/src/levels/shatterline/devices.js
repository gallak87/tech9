import { createDeviceLayout } from '../../pickups/layout.js';

// Approach, attack, lead to the lip, shield-to-attack gap and attack lane.
// Leave the two complete inversions, both clear tubes and the tight lead
// into Severance free. Each pair ends before the first firing coil.
const pairs = {
  'first-break': ['summit', 'arc', 410, 240, -10],
  'ridge-skip': ['ridge', 'repulsor', 395, 270, 10],
  'cut-crossing': ['service-entry', 'arc', 580, 320, 10],
  'crown-shot': ['crown', 'ion', 1230, 270, -10],
  'offset-one': ['avalanche-entry', 'repulsor', 380, 270, 10],
  'offset-two': ['avalanche-exit', 'arc', 620, 295, -10],
  'fracture-leap': ['scissor-entry', 'repulsor', 600, 270, 10],
  'last-relay': ['scissor-descent', 'ion', 1430, 270, -10],
  // The three-hull completion capture starts 180 m behind this Repulsor.
  'horizon-transfer': ['horizon-approach', 'repulsor', 650, 300, 10],
};

export function createDevices(track) {
  const plan = [];
  for (const jump of track.jumps) {
    const pair = pairs[jump.id];
    if (pair) {
      const [name, attack, lead, gap, lane] = pair;
      const distance = jump.takeoff - lead;
      for (const type of ['aegis', attack]) {
        const shield = type === 'aegis';
        plan.push({
          id: `${name}-${type}`,
          type,
          distance: shield ? distance - gap : distance,
          lateral: shield ? -lane : lane,
          width: !shield && jump.id === 'horizon-transfer' ? 6 : 10,
          length: shield ? 8 : 10,
          label: `${jump.label} ${type}`,
        });
      }
    }
    plan.push({
      id: `${jump.id}-vector`,
      type: 'vector',
      distance: jump.takeoff - 105,
      lateral: 0,
      width: 24,
      lowChevronSpacing: 8,
      lowChevronWidth: 1.85,
      length: 48,
      label: `${jump.label} launch induction`,
    });
  }
  return createDeviceLayout(track, plan);
}
