import * as T from 'three';
import { volcanicRandom } from './basin.js';

// Columnar joints, shoes and scree share a faceted prism. Keeping the width
// independent of the column height lets narrow splinters key into broad beds.
export function createBasaltField(seed) {
  const random = volcanicRandom(seed);
  const positions = [],
    colors = [];
  const color = new T.Color();
  function face(a, b, c, tone, glow) {
    positions.push(...a, ...b, ...c);
    color.setRGB(
      0.084 * tone + glow,
      0.092 * tone + glow * 0.22,
      0.117 * tone + glow * 0.036,
    );
    for (let k = 0; k < 3; k++) colors.push(color.r, color.g, color.b);
  }
  function column(x, y, z, width, height, depth, lean = 0, heat = 0) {
    if (
      ![x, y, z, width, height, depth, lean, heat].every(Number.isFinite) ||
      Math.min(width, height, depth) <= 0
    )
      throw new RangeError('Invalid basalt column');
    const spin = random() * 6,
      hue = 0.38 + random() * 0.89;
    const feet = [],
      split = [],
      top = [],
      cap = [];
    const fault = 0.42 + 0.37 * random(),
      slope = (random() - 0.5) * 0.38;
    for (let j = 0; j < 6; j++) {
      const a = spin + ((j + 0.27 * random()) * Math.PI) / 3;
      const r = 0.75 + random() * 0.25;
      const u = r * Math.cos(a),
        v = r * Math.sin(a);
      const dx = u * width,
        dz = v * depth;
      const edge = Math.min(height * 0.16, width * 0.45);
      const crown = y + height - (0.43 + u * slope + 0.27 * random()) * edge;
      feet.push([x + dx, y, z + dz]);
      split.push([
        x + dx * 0.92 + lean * fault,
        y + height * (fault + 0.12 * random()),
        z + dz * 0.95,
      ]);
      top.push([x + dx * 0.87 + lean, crown, z + dz * 0.81]);
      cap.push([x + dx * 0.72 + lean, crown + 0.33 * edge, z + dz * 0.68]);
    }
    for (const [lo, hi, light] of [
      [feet, split, 0.61],
      [split, top, 0.96],
      [top, cap, 1.61],
    ]) {
      for (let i = 0; i < 6; i++) {
        const j = (i + 1) % 6,
          tone = hue * light * (0.74 + 0.54 * random());
        const glow = heat * (0.45 + 0.68 * random());
        face(lo[i], hi[i], lo[j], tone, glow);
        face(lo[j], hi[i], hi[j], tone * 1.09, glow);
      }
    }
    for (let i = 2; i < 6; i++) {
      face(feet[0], feet[i - 1], feet[i], 0.36, 0);
      face(cap[0], cap[i], cap[i - 1], hue * 1.32, heat);
    }
  }
  function geometry() {
    if (!positions.length) throw new Error('No basalt columns');
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    g.computeBoundingBox();
    return g;
  }
  return { column, geometry, random };
}
