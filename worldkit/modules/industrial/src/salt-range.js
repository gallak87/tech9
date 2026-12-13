import * as T from 'three';

const span = 18000;
const steps = 384;
const rows = 10;

function noise(x, period, seed) {
  const i = Math.floor(x),
    t = x - i;
  const value = (k) => {
    const n = Math.sin(((k + period) % period) * 59.73 + seed) * 7854.28;
    return n - Math.floor(n);
  };
  return T.MathUtils.lerp(value(i), value(i + 1), t * t * (3 - 2 * t));
}

// Periodic in downrange metres. The gully cut across each apron follows
// the crest so the same erosion reads through foothill, face and scree.
function ridge({ side, edge, base, grade }) {
  const positions = [],
    colors = [],
    indices = [];
  const seed = side < 0 ? 7 : 104;
  for (let j = 0; j <= steps; j++) {
    const t = j / steps;
    const broad = noise(t * 8, 8, seed);
    const bed = noise(t * 21, 21, seed + 3);
    const shelf = noise(t * 6, 6, seed + 19);
    const ridge = 380 + broad * 580 + bed * 220;
    for (let r = 0; r <= rows; r++) {
      const gully = noise(t * 49 + Math.sin(r * 0.55) * 0.7, 49, seed + 13);
      const rib = noise(t * 117 + Math.sin(r * 0.4) * 1.2, 117, seed + 73);
      const grit = noise(t * 267, 267, seed + r);
      const x =
        edge +
        side *
          ([0, 490, 710, 965, 1065, 1270, 1350, 1550, 1790, 2000, 2450][r] +
            390 * shelf +
            80 * gully +
            grit * 32);
      const z = span * t;
      const envelope = [
        -0.12, 0.042, 0.16, 0.32, 0.41, 0.47, 0.71, 0.83, 1, 0.86, -0.13,
      ][r];
      const height =
        ridge *
        envelope *
        (0.44 + 0.3 * bed + 0.31 * gully + 0.17 * rib + grit * 0.07);
      positions.push(x, base - z * grade + height, z);
      const talus = r <= 2 || r === 5 || r === 7;
      const tint = new T.Color(talus ? '#c0a994' : '#927b71').multiplyScalar(
        0.64 + 0.23 * grit + 0.19 * rib + 0.11 * gully,
      );
      colors.push(tint.r, tint.g, tint.b);
      if (j < steps && r < rows) {
        const a = j * (rows + 1) + r,
          b = a + rows + 1;
        if (side > 0) indices.push(a, b, a + 1, b, b + 1, a + 1);
        else indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/** Camera-relative tile selection, physically advected phase. Each authored
 * side has a separate shelf datum at Z=0, with the same forward grade. */
export function createBasinRanges({ edges, grade }) {
  const group = new T.Group();
  group.name = 'Industrial / weathered basin rim';
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    side: T.DoubleSide,
    flatShading: true,
  });
  const parts = edges.map((spec) => ridge({ ...spec, grade }));
  const tiles = [];
  for (let i = -2; i <= 2; i++) {
    const strip = new T.Group();
    for (const geo of parts) strip.add(new T.Mesh(geo, material));
    tiles.push(strip);
    group.add(strip);
  }
  let disposed = false;
  function update({ cameraZ, travel }) {
    if (disposed) return;
    const origin = span * (Math.floor((cameraZ + travel) / span) - 2) - travel;
    tiles.forEach((tile, i) => {
      const z = origin + i * span;
      tile.position.set(0, -z * grade, z);
      tile.visible = z < cameraZ + 15000 && z + span > cameraZ - 15000;
    });
  }
  update({ cameraZ: 0, travel: 0 });
  return {
    group,
    update,
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      group.clear();
      parts.forEach((p) => p.dispose());
      material.dispose();
    },
  };
}
