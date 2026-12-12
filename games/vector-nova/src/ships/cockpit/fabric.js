import * as T from 'three';

// A 36 mm repeat of interlaced yarn with short, irregular fibres.
// The diffuse and tangent-normal maps share the same thread relief.
export function createSuitMaterial(lifetime) {
  const size = 128;
  const diffuse = new Uint8Array(size * size * 4),
    normals = new Uint8Array(diffuse.length);
  let seed = 77;
  function fuzz() {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return seed / 2147483648;
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const a = (x + y) * Math.PI * 0.125,
        b = (x - y) * Math.PI * 0.25;
      const warp = Math.sin(a) * Math.cos(b);
      const k = Math.round(Math.min(255, 191 + 47 * warp + 51 * fuzz()));
      diffuse.set([k, k, k, 255], i);
      normals.set(
        [
          128 + 47 * Math.cos(a) * Math.cos(b) + 55 * fuzz(),
          128 + 46 * Math.sin(a) * Math.sin(b) + 53 * fuzz(),
          240,
          255,
        ],
        i,
      );
    }
  function tile(data) {
    const map = lifetime.own(new T.DataTexture(data, size, size));
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.magFilter = T.LinearFilter;
    map.minFilter = T.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.anisotropy = 4;
    map.needsUpdate = true;
    return map;
  }
  return lifetime.own(
    new T.MeshStandardMaterial({
      name: 'Racing suit',
      vertexColors: true,
      roughness: 0.74,
      metalness: 0,
      map: tile(diffuse),
      normalMap: tile(normals),
      normalScale: new T.Vector2(0.84, 0.84),
    }),
  );
}
