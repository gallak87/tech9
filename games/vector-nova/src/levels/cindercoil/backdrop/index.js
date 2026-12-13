import {
  ashSkyURL,
  createAshSkyMaterial,
} from '@worldkit/environment/volcanic';
import * as T from 'three';

/** Selected ash panorama; all nearby caldera forms remain authored geometry. */
export async function createCindercoilBackdrop({
  shape = false,
  loadTexture = (url) => new T.TextureLoader().loadAsync(url),
} = {}) {
  let texture;
  try {
    texture = shape
      ? new T.DataTexture(new Uint8Array([90, 105, 122, 255]), 1, 1)
      : await loadTexture(ashSkyURL);
    texture.needsUpdate = true;
  } catch (cause) {
    throw new Error(
      'The Cindercoil ash sky could not load. Reload to try again.',
      { cause },
    );
  }
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = T.RepeatWrapping;
  texture.wrapT = T.ClampToEdgeWrapping;
  texture.anisotropy = 4;
  const group = new T.Group();
  group.name = 'Cindercoil / cool slate clouds and muted horizon';
  const sunDirection = new T.Vector3(-0.4, 0.63, -0.48).normalize();
  const material = createAshSkyMaterial(texture, shape);
  const sky = new T.Mesh(new T.SphereGeometry(5000, 32, 16), material);
  sky.name = 'Cindercoil / selected ash panorama';
  sky.frustumCulled = false;
  sky.renderOrder = -1000;
  group.add(sky);
  let disposed = false;
  return {
    group,
    sunDirection,
    sunColor: '#ffd9b7',
    sunIntensity: 1.85,
    ambientSky: '#c1cbe6',
    ambientGround: '#a37f7a',
    ambientIntensity: 1.23,
    fillColor: '#b0d1e4',
    fillIntensity: 0.62,
    environmentIntensity: 0.38,
    far: 6500,
    ownedTextures: [texture],
    update({ camera } = {}) {
      if (camera) group.position.copy(camera.position);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      texture.dispose();
      sky.geometry.dispose();
      material.dispose();
      group.clear();
    },
  };
}
