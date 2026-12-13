import * as T from 'three';
import {
  forestSkyURL,
  createForestSkyMaterial,
} from '@worldkit/environment/living-forest/ancient-tree';

export async function createVesperBackdrop({
  loadTexture = (url) => new T.TextureLoader().loadAsync(url),
} = {}) {
  let texture;
  try {
    texture = await loadTexture(forestSkyURL);
  } catch (cause) {
    throw new Error(
      'The Vesper Forest sky could not load. Reload to try again.',
      {
        cause,
      },
    );
  }
  texture.name = 'Vesper Forest / blue-hour panorama';
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = T.RepeatWrapping;
  texture.wrapT = T.ClampToEdgeWrapping;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  const group = new T.Group();
  group.name = 'Vesper Forest / clouds and distant forest at dusk';
  const sunDirection = new T.Vector3(-0.62, 0.55, -0.48).normalize();
  const geometry = new T.SphereGeometry(5000, 32, 16);
  const material = createForestSkyMaterial(texture);
  const sky = new T.Mesh(geometry, material);
  sky.frustumCulled = false;
  sky.renderOrder = -1000;
  group.add(sky);
  let disposed = false;
  return {
    group,
    sunDirection,
    sunColor: '#ffe5c1',
    sunIntensity: 2.58,
    ambientSky: '#aed6ef',
    ambientGround: '#426269',
    ambientIntensity: 0.89,
    fillColor: '#91b8cf',
    fillIntensity: 0.36,
    environmentIntensity: 0.6,
    far: 6500,
    ownedTextures: [texture],
    update({ camera } = {}) {
      if (!disposed && camera) group.position.copy(camera.position);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      texture.dispose();
      geometry.dispose();
      material.dispose();
      group.clear();
    },
  };
}
