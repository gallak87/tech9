import * as T from 'three';

export const ancientOakURL = new URL(
  '../assets/ancient-oak-v1.glb',
  import.meta.url,
).href;
export const ancientOakBarkURL = new URL(
  '../assets/ancient-oak-bark-v1.jpg',
  import.meta.url,
).href;
export const ancientOakHeightURL = new URL(
  '../assets/ancient-oak-bark-height-v1.png',
  import.meta.url,
).href;

/** Borrow wood and register the two loaded textures and cloned material
 * with the caller's lifetime. own(resource) must return the resource. */
export async function createAncientOakBark({
  lifetime,
  wood,
  loader = new T.TextureLoader(),
}) {
  if (typeof lifetime?.own !== 'function' || !wood?.isMeshStandardMaterial) {
    throw new TypeError('Supply a material owner and a wood standard material');
  }
  let map, bumpMap;
  try {
    map = lifetime.own(await loader.loadAsync(ancientOakBarkURL));
    bumpMap = lifetime.own(await loader.loadAsync(ancientOakHeightURL));
  } catch (cause) {
    throw new Error('Ancient oak bark could not load. Reload to try again.', {
      cause,
    });
  }
  map.colorSpace = T.SRGBColorSpace;
  bumpMap.colorSpace = T.NoColorSpace;
  for (const texture of [map, bumpMap]) {
    texture.anisotropy = 8;
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    // The baked wood UVs use 6.5m tiles. This palette repeats every 52m,
    // letting broad ancient bark plates survive the distant menu camera.
    texture.repeat.setScalar(0.125);
  }
  const material = lifetime.own(wood.clone());
  material.name = 'Living Forest / colossal ancient oak bark';
  material.color.set('#ffffff');
  material.map = map;
  material.bumpMap = bumpMap;
  material.bumpScale = 1.5;
  material.roughness = 0.9;
  material.normalMap = material.roughnessMap = null;
  return material;
}
