import * as T from 'three';

// Keep the shaded inlays in the same draw as the neutral cloth. Remember
// their vertices while cutting so any swatch, even black, can be undone.
export function createSuitDye(factory) {
  const color = factory.clone();
  const inlays = [];
  return {
    color,
    mark(index, shade) {
      inlays.push(index, shade);
    },
    bind(attribute) {
      let current = null;
      return (value = null) => {
        if (current === value) return;
        current = value;
        color.set(value ?? factory);
        for (let i = 0; i < inlays.length; i += 2) {
          const shade = inlays[i + 1];
          attribute.setXYZ(
            inlays[i],
            color.r * shade,
            color.g * shade,
            color.b * shade,
          );
        }
        attribute.needsUpdate = true;
      };
    },
  };
}

// Derive tangent normals from the same relief as the thread highlights.
// Wrap the differences at the repeat boundary so the weave stays seamless.
export function textile(life, name, size, roughness, sample) {
  const height = new Float32Array(size * size);
  const color = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(color.length);
  let seed = 77;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      const [depth, light] = sample(
        (x + 0.5) / size,
        (y + 0.5) / size,
        seed / 2147483648,
      );
      height[i] = depth;
      const k = T.MathUtils.clamp(Math.round(light), 0, 255);
      color.set([k, k, k, 255], i * 4);
    }
  }
  for (let y = 0; y < size; y++) {
    const at = (x, offset) =>
      height[((y + size + offset) % size) * size + ((x + size) % size)];
    for (let x = 0; x < size; x++) {
      const dx = at(x - 1, 0) - at(x + 1, 0);
      const dy = at(x, -1) - at(x, 1);
      const scale = 127 / Math.hypot(dx, dy, 1);
      normal.set(
        [128 + scale * dx, 128 + scale * dy, 128 + scale, 255],
        (y * size + x) * 4,
      );
    }
  }
  function tile(data) {
    const map = life.own(new T.DataTexture(data, size, size));
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.magFilter = T.LinearFilter;
    map.minFilter = T.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.anisotropy = 4;
    map.needsUpdate = true;
    return map;
  }
  return life.own(
    new T.MeshStandardMaterial({
      name,
      vertexColors: true,
      roughness,
      map: tile(color),
      normalMap: tile(normal),
    }),
  );
}

// 36 mm of soft twill. Each yarn crosses two others before dipping under.
// Slight variations in tension break up the diagonal ribs on the sleeves.
export function createSuitMaterial(life) {
  const { sin, cos, PI } = Math;
  return textile(life, 'Racing suit', 128, 0.78, (u, v, fuzz) => {
    const x = 2 * PI * u;
    const y = 2 * PI * v;
    const warp = 32 * x + 0.52 * sin(3 * y + sin(5 * x));
    const weft = 32 * y + 0.46 * sin(2 * x - 4 * y);
    const rib = cos((warp - weft) / 4);
    const yarn = rib > 0 ? cos(warp) : cos(weft);
    const twist = sin(5 * x + 2 * y) * cos(3 * x - 7 * y);
    return [
      0.19 * yarn + 0.18 * rib + 0.12 * twist + 0.14 * fuzz,
      193 + 30 * yarn + 25 * rib + 17 * twist + 37 * fuzz,
    ];
  });
}
