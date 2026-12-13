import * as T from 'three';
import { randomSource } from './geometry.js';

// A hoof-shaped shelf with an inset band of translucent tissue at the lip.
// Positions describe the cut section from the underside up to the cap.
const section = [
  [-0.75, -0.56, 0.004, 0.012, 0.008],
  [0.36, -0.38, 0.022, 0.19, 0.16],
  [0.8, -0.23, 0.08, 0.56, 0.45],
  [0.96, -0.18, 0.38, 1.25, 0.93],
  [1, -0.13, 0.92, 2.38, 1.68],
  [0.98, -0.075, 0.12, 0.6, 0.46],
  [0.9, -0.04, 0.015, 0.13, 0.105],
  [0.78, 0.023, 0.065, 0.33, 0.225],
  [0.68, 0.04, 0.017, 0.12, 0.092],
  [0.46, 0.18, 0.029, 0.2, 0.127],
  [0.23, 0.21, 0.018, 0.07, 0.064],
  [-0.75, 0.23, 0.004, 0.006, 0.006],
];

/** A staggered colony grows from one buried foot. Y is gravity up. */
export function createBracketGeometry({ point, normal, radius, seed = 7 }) {
  const random = randomSource(seed),
    position = [],
    color = [],
    index = [];
  const forward = new T.Vector3(normal.x, 0, normal.z).normalize();
  const right = new T.Vector3(-forward.z, 0, forward.x);
  const v = new T.Vector3();
  const count = 3 + Math.floor(random() * 4);
  for (let cap = 0; cap < count; cap++) {
    const r = radius * (cap === 0 ? 1 : 0.22 + random() * 0.49);
    const base = position.length / 3;
    const spread =
      cap === 0 ? 0 : (cap % 2 ? -1 : 1) * (0.36 + random() * 0.38);
    const height = cap === 0 ? 0 : ((cap % 3) - 1) * 0.41 + random() * 0.36;
    const width = 0.85 + random() * 0.66,
      tilt = random() * 0.34 - 0.17,
      phase = random() * 6.28;
    const n = cap === 0 ? 27 : 13;
    const glow = 0.18 + random() * 0.47;
    for (const [i, [reach, h, red, green, blue]] of section.entries()) {
      for (let j = 0; j <= n; j++) {
        const a = (j / n - 0.5) * 3.46;
        const lobe =
          1 +
          0.094 * Math.sin(a * 4 + phase) +
          0.044 * Math.cos(a * 9 + phase) +
          0.03 * Math.sin(15 * a);
        const u = Math.sin(a) * Math.max(0.12, reach) * lobe;
        v.copy(point)
          .addScaledVector(right, radius * spread + r * u * width)
          .addScaledVector(
            forward,
            r * (Math.cos(a) * Math.max(0, reach) * lobe + Math.min(0, reach)) -
              0.25 * radius,
          );
        v.y +=
          radius * height +
          r * (h + tilt * u + 0.082 * Math.cos(5 * a + phase) * reach);
        position.push(v.x, v.y, v.z);
        const shade =
          glow *
          (0.76 + 0.24 * Math.cos(a * 12 + phase)) *
          (0.94 + random() * 0.13);
        color.push(red * shade, green * shade, blue * shade);
        if (j < n && i < section.length - 1) {
          const k = base + i * (n + 1) + j;
          index.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1);
        }
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  geometry.setIndex(index);
  return geometry;
}

export function createBracketMaterial() {
  const material = new T.MeshBasicMaterial({
    name: 'Living Forest / foxfire brackets',
    vertexColors: true,
    side: T.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 growthP;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ngrowthP=transformed;',
      );
    shader.fragmentShader =
      'varying vec3 growthP;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
   float fold=sin(growthP.y*27.+sin(growthP.x*3.1)+sin(growthP.z*2.));
   diffuseColor.rgb*=.91+.09*fold;`,
      );
  };
  return material;
}
