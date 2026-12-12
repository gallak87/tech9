import * as T from 'three';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Distant bedrock and the broken satellite share one opaque draw. Bake the
// long shadows here: the moving sun map only covers the immediate raceway.
export function createCometRim() {
  const noise = new ImprovedNoise();
  const sun = new T.Vector3(-0.58, 0.38, 0.72).normalize();
  function ridges(x, y, z) {
    let sum = 0,
      strength = 0.64;
    for (let i = 0; i < 5; i++) {
      sum += strength * (0.43 - Math.abs(noise.noise(x, y, z)));
      x = x * 2.11 + 5;
      y = y * 2.09 - 3;
      z = z * 2.11;
      strength *= 0.54;
    }
    return sum;
  }
  const parts = [];
  function tint(g, fragment) {
    g.computeVertexNormals();
    const { position, normal } = g.attributes;
    const c = new T.Color(),
      n = new T.Vector3();
    const colors = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      n.fromBufferAttribute(normal, i);
      const lit = Math.max(0, n.dot(sun));
      if (fragment) {
        c.setRGB(0.036, 0.051, 0.094);
        const frost = T.MathUtils.smoothstep(n.y + 0.42 * lit, -0.3, 0.87);
        c.r += lit * (0.1 + 0.32 * frost);
        c.g += lit * (0.15 + 0.37 * frost);
        c.b += lit * (0.21 + 0.47 * frost);
      } else {
        const y = position.getY(i);
        const frost = T.MathUtils.smoothstep(n.y + 0.0011 * y, 0.68, 1.28);
        const air = T.MathUtils.smoothstep(y, 140, 410);
        const light = 0.09 * frost + 0.11 * lit + 0.19 * lit * frost;
        c.setRGB(
          0.036 + light * 0.86,
          0.075 + light * 0.94,
          0.155 + light,
        ).lerp(haze, 1 - air * 0.79);
      }
      c.toArray(colors, i * 3);
    }
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    g.deleteAttribute('normal');
    g.deleteAttribute('uv');
    parts.push(g);
  }
  const haze = new T.Color('#5d7492');
  const count = 934,
    rows = 16,
    points = [],
    indices = [];
  // The crown folds into multiple broken ridges. Wrap every octave around
  // the same circle and share the seam so its shadow cannot split.
  for (let i = 0; i < count; i++) {
    const angle = (2 * Math.PI * i) / count;
    const x = Math.cos(angle),
      z = Math.sin(angle);
    const ridge =
      272 +
      119 * Math.sin(5 * angle + 1.5) +
      124 * noise.noise(5 * x, 2, 5 * z);
    const saddle = 1 - 0.73 * T.MathUtils.smoothstep(x, 0.54, 0.97);
    for (let row = 0; row < rows; row++) {
      const v = row / (rows - 1);
      const fold = ridges((6 + 2 * v) * x, v * 2.4, (6 + 2 * v) * z);
      const radius = 1520 + v * 768 + fold * 126;
      const crest = 1 - Math.abs(v - 0.72);
      const height = -90 + v * 72 + saddle * (ridge + fold * 182) * crest;
      points.push(155 + x * radius, height, 20 + z * radius);
      if (row === 0) continue;
      const a = i * rows + row,
        b = ((i + 1) % count) * rows + row;
      indices.push(a - 1, b - 1, a, a, b - 1, b);
    }
  }
  const rim = new T.BufferGeometry();
  rim.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  rim.setIndex(indices);
  tint(rim.toNonIndexed(), false);
  rim.dispose();
  function fragment(x, y, z, r, detail, offset) {
    const g = new T.IcosahedronGeometry(1, detail);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i),
        b = p.getY(i),
        c = p.getZ(i);
      const erosion = ridges(a * 2.3 + offset, b * 2.3, c * 2.3);
      const radius =
        r * (0.95 + 0.23 * erosion + 0.11 * noise.noise(a + offset, b, c));
      p.setXYZ(
        i,
        x + radius * a,
        y + radius * (b * 0.78 - c * 0.17),
        z + radius * c,
      );
    }
    tint(g, true);
  }
  fragment(-3330, 781, -612, 289, 26, 0);
  for (let i = 0; i < 48; i++) {
    const d = 251 + i * 20;
    const f = noise.noise(i * 0.31, 4.7, 3.1);
    fragment(
      -3280 + f * 180,
      760 - d * 0.16 + f * 168,
      -620 + d,
      7 + (f + 0.61) ** 3 * 31,
      2,
      i + 1,
    );
  }
  const geometry = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  const mesh = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      vertexColors: true,
      fog: false,
      side: T.DoubleSide,
    }),
  );
  mesh.name = 'Glasswake / distant caldera and comet fragment';
  mesh.userData.aoExclude = true;
  return mesh;
}
