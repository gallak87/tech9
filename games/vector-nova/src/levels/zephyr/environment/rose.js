import * as T from 'three';

// The asset and the extra filigree use the same twenty bays in facade space.
// Remove just the tracery on the belfry side before building the distance
// meshes. The continuous 64 m stone surround and the collision collar survive.
export function breakRose(facade) {
  const step = Math.PI / 10;
  facade.traverse(({ geometry }) => {
    if (!geometry?.index) return;
    const p = geometry.attributes.position,
      indices = geometry.index.array;
    const retained = [];
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i],
        b = indices[i + 1],
        c = indices[i + 2];
      const x = (p.getX(a) + p.getX(b) + p.getX(c)) / 3;
      const y = (p.getY(a) + p.getY(b) + p.getY(c)) / 3 - 8;
      const angle = Math.atan2(y, x);
      if (
        x < 0 &&
        y > 0 &&
        angle >= 6 * step &&
        angle < 9 * step &&
        x * x + y * y < 63.45 ** 2
      )
        continue;
      retained.push(a, b, c);
    }
    if (retained.length < indices.length) geometry.setIndex(retained);
  });

  // Leave a jagged lead edge, with glass held in the surviving sockets.
  const vertices = [],
    colors = [],
    tint = new T.Color();
  function shard(a, b, length, width, z, color) {
    const tip = a + (b - a) * width;
    tint.set(color);
    for (const [theta, r] of [
      [a, 65],
      [b, 65],
      [tip, 65 - length],
    ]) {
      vertices.push(Math.cos(theta) * r, 8 + Math.sin(theta) * r, z);
      colors.push(tint.r, tint.g, tint.b);
    }
  }
  const gaps = [11, 8, 13, 4, 1, 3, 1, 1, 3, 2, 6, 3, 15, 4, 10];
  for (const [i, length] of gaps.entries()) {
    const a = (6 + i / 5) * step,
      b = a + step / 5;
    const slant = i % 2 === 0 ? -0.16 : 1.35;
    shard(a, b, length + 0.75, slant, -7, '#4b2a20');
    if (length >= 3)
      shard(
        a + 0.006,
        b - 0.006,
        length - 0.28,
        slant,
        -7.15,
        ['#e9aa59', '#9674b6', '#d17667'][i % 3],
      );
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const shards = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true }),
  );
  shards.name = 'Zephyr / shattered leaded petals';
  facade.add(shards);
}
