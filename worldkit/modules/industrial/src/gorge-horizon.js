import * as T from 'three';

// A distant, cylindrical skyline for a storm-lit valley. Sample with azimuth
// in turns and ray.y + .52. Alpha leaves the original cloud layer visible.
// Fractal profiles wrap at the meridian and the lights share their mip chain.
export function createGorgeHorizon() {
  const width = 4096,
    height = 512;
  const rgba = new Uint8Array(width * height * 4);
  let state = 72453;
  function unit() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  function profile(step, amplitude) {
    const a = new Float32Array(width);
    for (; step >= 1; step /= 2, amplitude *= 0.615) {
      const first = unit();
      let left = first;
      for (let x = 0; x < width; x += step) {
        const right = x + step === width ? first : unit();
        for (let i = 0; i < step; i++)
          a[x + i] += amplitude * (left + ((right - left) * i) / step - 0.5);
        left = right;
      }
    }
    return a;
  }
  // Ridge, shoulder, then the inhabited headlands of the basin.
  const layers = [
    [279, 73, 74, 91, 118],
    [260, 89, 60, 77, 98],
    [246, 70, 46, 62, 81],
    [209, 55, 31, 49, 65],
  ];
  for (const [base, relief, r, g, b] of layers) {
    const line = profile(512, relief),
      town = profile(128, 1),
      detail = profile(32, 1);
    for (let x = 0; x < width; x++) {
      const top = Math.round(base + line[x]);

      const occupied = base <= 246 && town[x] > 0.12;
      for (let y = 0; y <= top; y++) {
        const depth = top - y;
        const k = 4 * (y * width + x);
        const haze = T.MathUtils.smoothstep(depth, 0, 92);
        const ridge =
          (x +
            Math.floor(
              depth * 0.44 + detail[(x + depth) % width] * depth * 0.13,
            )) %
          width;
        const light =
          1 + (unit() - 0.5) * 0.045 + detail[ridge] * 0.063 * (1 - haze);

        const lamp =
          occupied && depth > 12 && depth < 30 && y % 3 === 0 && unit() < 0.087;
        rgba[k] = lamp ? 175 : r * light + haze * 24;
        rgba[k + 1] = lamp ? 139 : g * light + haze * 24;
        rgba[k + 2] = lamp ? 102 : b * light + haze * 24;
        rgba[k + 3] = base === 279 ? 104 : base === 260 ? 194 : 255;
      }
    }
  }
  const map = new T.DataTexture(rgba, width, height);
  map.name = 'Hydroelectric gorge / inhabited headlands';
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = T.RepeatWrapping;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
