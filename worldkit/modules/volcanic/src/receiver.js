import * as T from 'three';
import { replaceShader } from './shader.js';

/**
 * One free-standing kiln beacon, looking toward -Z. The sole is centred at
 * the origin, 3.6 m across and 5.6 m deep. Height is 20 m. The caller owns
 * the geometry and material and may instance them together.
 */
export function createKilnBeacon() {
  const positions = [],
    colors = [],
    emission = [];
  const soot = new T.Color(0x282731),
    iron = new T.Color(0x53505a);
  const oxide = new T.Color(0x95452b),
    ceramic = new T.Color(0xe3d3b4);
  const ember = new T.Color(0xff7e24),
    lamp = new T.Color(0xffe4ab);
  // Loft the castings between chamfered sections. Flat facets catch the
  // light even when the tower is only a few pixels wide on the horizon.
  function casting(color, sections, heat = 0) {
    const rings = sections.map(([y, w, d, z = 0, x = 0]) => {
      const a = w / 2,
        b = d / 2,
        c = Math.min(0.33, a * 0.39, b * 0.39);
      return [
        [-a + c, -b],
        [a - c, -b],
        [a, -b + c],
        [a, b - c],
        [a - c, b],
        [-a + c, b],
        [-a, b - c],
        [-a, -b + c],
      ].map(([u, v]) => [x + u, y, z + v]);
    });
    function face(...vertices) {
      for (const v of vertices) {
        positions.push(...v);
        colors.push(color.r, color.g, color.b);
        emission.push(heat);
      }
    }
    for (let j = 1; j < rings.length; j++) {
      const lower = rings[j - 1],
        upper = rings[j];
      for (let i = 0; i < 8; i++) {
        const k = (i + 1) % 8;
        face(lower[i], upper[i], upper[k]);
        face(upper[k], lower[k], lower[i]);
      }
    }
    const first = rings[0],
      last = rings.at(-1);
    for (let i = 1; i < 7; i++) {
      face(first[0], first[i], first[i + 1]);
      face(last[0], last[i + 1], last[i]);
    }
  }
  // Cast shoe, bolted collar, tapered flue and refractory cheeks.
  casting(soot, [
    [0, 3.6, 5.6],
    [0.48, 3.6, 5.6],
    [1.9, 2.96, 3.65, 0.36],
  ]);
  casting(oxide, [
    [1.64, 3.25, 4.2, 0.29],
    [2.2, 3.25, 4.2, 0.29],
  ]);
  casting(soot, [
    [2, 2.88, 3.26, 0.24],
    [6, 1.97, 2.76, 0.22],
    [13.6, 1.87, 2.44, 0.14],
  ]);
  casting(iron, [
    [2, 1.4, 1.7, 1.51],
    [13.6, 1.18, 1.48, 1.29],
  ]);
  for (const side of [-1, 1]) {
    casting(ceramic, [
      [2, 0.71, 3.6, 0.05, side * 1.29],
      [4.1, 0.62, 3.35, 0.08, side * 1.24],
      [11.85, 0.39, 2.65, 0.28, side * 0.98],
      [12.86, 0.31, 1.48, 0.68, side * 0.94],
    ]);
  }
  for (const y of [3.05, 6.3, 9.55]) {
    casting(iron, [
      [y, 2.88, 3.12, 0.05],
      [y + 0.29, 2.88, 3.12, 0.05],
    ]);
    casting(
      ember,
      [
        [y + 0.035, 1.36, 0.12, -1.51],
        [y + 0.19, 1.36, 0.12, -1.51],
      ],
      0.81,
    );
  }
  // The furnace throats are recessed under the lip. Separate hot fillets
  // wrap the side faces, so the lamps stay legible while passing a tower.
  casting(oxide, [
    [12, 2.25, 2.36, 0.3],
    [13.52, 3.47, 3.86],
    [14, 3.47, 3.86],
  ]);
  casting(soot, [
    [13.92, 3.15, 3.32],
    [19.62, 3.15, 3.32],
  ]);
  for (const side of [-1, 1]) {
    casting(
      ember,
      [
        [14.2, 0.24, 1.8, -0.6, side * 1.56],
        [18.97, 0.24, 1.8, -0.6, side * 1.56],
      ],
      1.16,
    );
    casting(ceramic, [
      [14, 0.46, 1.43, 0.97, side * 1.46],
      [18.6, 0.46, 1.43, 0.97, side * 1.46],
      [19.61, 0.46, 1.94, 0.7, side * 1.46],
    ]);
    casting(
      ember,
      [
        [14.2, 0.21, 0.2, -1.64, side * 1.07],
        [19.1, 0.21, 0.2, -1.64, side * 1.07],
      ],
      1.3,
    );
  }
  for (const y of [14.29, 14.82, 15.35]) {
    casting(
      ember,
      [
        [y, 1.37, 0.2, -1.66],
        [y + 0.26, 1.37, 0.2, -1.66],
      ],
      1.42,
    );
  }
  casting(
    lamp,
    [
      [15.94, 1.52, 0.31, -1.69],
      [18.96, 1.52, 0.31, -1.69],
    ],
    2.4,
  );
  casting(ceramic, [
    [19.37, 3.55, 4.3, -0.14],
    [19.77, 3.55, 4.3, -0.14],
    [20, 2.8, 3.1, 0.14],
  ]);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('kilnHeat', new T.Float32BufferAttribute(emission, 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const material = new T.MeshStandardMaterial({
    name: 'Kiln beacon / ceramic, cast iron and furnace glass',
    vertexColors: true,
    roughness: 0.71,
    metalness: 0.16,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute float kilnHeat; varying float vKilnHeat;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vKilnHeat=kilnHeat;',
      );
    shader.fragmentShader =
      'varying float vKilnHeat;\n' +
      replaceShader(
        shader.fragmentShader,
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*vKilnHeat;',
      );
  };
  return { geometry, material };
}
