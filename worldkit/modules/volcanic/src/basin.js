import * as T from 'three';

export function volcanicRandom(seed = 6193) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function terrainNoise(x, z) {
  const hash = (a, b) => {
    const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return value - Math.floor(value);
  };
  const ix = Math.floor(x),
    iz = Math.floor(z);
  let fx = x - ix,
    fz = z - iz;
  fx = fx * fx * (3 - 2 * fx);
  fz = fz * fz * (3 - 2 * fz);
  return T.MathUtils.lerp(
    T.MathUtils.lerp(hash(ix, iz), hash(ix + 1, iz), fx),
    T.MathUtils.lerp(hash(ix, iz + 1), hash(ix + 1, iz + 1), fx),
    fz,
  );
}

/** Colour the retained survey vertices with the same cold basalt, warm ash and
 * oxidized deposits on the authored caldera and arbitrary Workshop terrain. */
export function colorCalderaTerrain(geometry) {
  const positions = geometry.getAttribute('position');
  const colors = new Float32Array(positions.count * 3);
  const cold = new T.Color('#3b4248'),
    ash = new T.Color('#6b6a65'),
    oxide = new T.Color('#48382e');
  const color = new T.Color();
  for (let i = 0; i < positions.count; i += 1) {
    const x = positions.getX(i),
      z = positions.getZ(i);
    const n = terrainNoise(x * 0.008, z * 0.008);
    color
      .copy(cold)
      .lerp(ash, T.MathUtils.smoothstep(n, 0.37, 0.73) * 0.75)
      .lerp(oxide, Math.max(0, 0.35 - n));
    colors.set(color.toArray(), i * 3);
  }
  geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
}

const poolSegments = 96;
export function createLavaPool(radiusX, radiusZ, material, seed = 3) {
  const random = volcanicRandom(seed);
  const segments = poolSegments,
    rings = 14;
  const outline = Array.from(
    { length: segments },
    () => 0.94 + random() * 0.09,
  );
  const vertices = [],
    uvs = [],
    indices = [];
  for (let r = 0; r <= rings; r += 1)
    for (let i = 0; i <= segments; i += 1) {
      const a = (i / segments) * Math.PI * 2,
        t = r / rings;
      const edge = outline[i % segments];
      uvs.push(Math.cos(a) * t, Math.sin(a) * t);
      vertices.push(
        Math.cos(a) * radiusX * t * edge,
        -0.7 + Math.sin(a * 7 + r * 0.7) * 0.6 * t,
        Math.sin(a) * radiusZ * t * edge,
      );
    }
  for (let r = 0; r < rings; r += 1)
    for (let i = 0; i < segments; i += 1) {
      const a = r * (segments + 1) + i,
        b = a + segments + 1;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Cindercoil / rough crusted molten basin';
  return mesh;
}

// A solid undercut for perched pools. Follow the exact outer survey ring,
// rising through the cooling zone and then falling away towards the ground.
export function createLavaBank(surface, material, depth) {
  if (!Number.isFinite(depth) || depth <= 10)
    throw new RangeError('Lava bank must reach below the cooled rim');
  const outline = surface.attributes.position;
  const stride = poolSegments + 1;
  const points = [],
    indices = [];
  for (let i = 0; i < stride; i++) {
    const k = outline.count - stride + i;
    const x = outline.getX(k),
      z = outline.getZ(k);
    const h = terrainNoise(x * 0.049, z * 0.049);
    const r = 0.82 + 0.114 * h;
    points.push(
      0,
      -5,
      0,
      x * 0.69,
      -2.9,
      z * 0.69,
      x * r,
      0.3 + h * 2.5,
      z * r,
      x * (1 + 0.13 * h),
      -2 - h * 6,
      z * (1 + 0.13 * h),
      x * 1.31,
      -depth,
      z * 1.31,
    );
    if (!i) continue;
    const j = (i - 1) * 5;
    indices.push(j, j + 6, j + 1);
    for (let m = j + 1; m < j + 4; m++)
      indices.push(m, m + 5, m + 1, m + 1, m + 5, m + 6);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  colorCalderaTerrain(geometry);
  const bank = new T.Mesh(geometry, material);
  bank.name = 'Volcanic / cooling lava shelf';
  bank.receiveShadow = true;
  return bank;
}
