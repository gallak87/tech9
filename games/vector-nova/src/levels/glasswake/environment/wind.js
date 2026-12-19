import { createSolarWind } from '@worldkit/environment/comet';

// The source plane spans the Comet's sunward ridges. Shorter routes can
// tighten the volume and reduce the streak count while retaining density.
export function wind(clock, options) {
  const grains = createSolarWind({
    origin: [3610, 555, 250],
    length: 5200,
    width: 2600,
    height: 1930,
    count: 5300,
    ...options,
    clock,
  });
  grains.flow.name = 'Glasswake / solar wind';
  return grains;
}
