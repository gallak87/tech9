import { textile } from './fabric.js';

// One 50 mm nylon belt repeat with grouped warp bundles. The raised
// selvedges flank two recessed rows of contrasting lockstitch.
export function createWebbing(life) {
  const { cos, sin, PI, exp } = Math;
  return textile(life, 'Harness twill', 256, 0.54, (u, v, fuzz) => {
    const edge = Math.min(u, 1 - u);
    const over = sin(PI * (24 * u + 20 * v));
    const yarn = over > 0 ? cos(PI * 96 * u) : cos(PI * 78 * v);
    const rib = cos(PI * 32 * u);
    const roll = exp(-(((edge - 0.043) / 0.022) ** 2));
    const seam = exp(-(((edge - 0.093) / 0.021) ** 2));
    const thread =
      exp(-(((edge - 0.093) / 0.012) ** 2)) *
      Math.max(0, 0.55 + 0.45 * sin(PI * 22 * v));
    return [
      0.14 * yarn + 0.35 * rib + 1.1 * roll - 0.7 * seam + 1.1 * thread,
      143 +
        27 * yarn +
        23 * rib +
        16 * over +
        14 * fuzz +
        63 * roll -
        86 * seam +
        265 * thread,
    ];
  });
}
