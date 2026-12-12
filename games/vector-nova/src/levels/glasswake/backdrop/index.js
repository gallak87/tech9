import { auroraSkyURL, createAuroraMaterial } from '@worldkit/environment/ice';
import * as T from 'three';
import { sampleGlasswakeWeather } from '../weather/state.js';

export async function createGlasswakeBackdrop({ shape = false, track } = {}) {
  const texture = shape
    ? null
    : await new T.TextureLoader().loadAsync(auroraSkyURL).catch((reason) => {
        const detail =
          reason instanceof Error ? reason.message : 'image request failed';
        throw new Error(`Glasswake aurora sky failed to load: ${detail}`, {
          cause: reason,
        });
      });
  if (texture) {
    texture.colorSpace = T.SRGBColorSpace;
    texture.wrapS = T.RepeatWrapping;
    texture.anisotropy = 4;
  }
  const group = new T.Group();
  group.name = 'Glasswake / generated auroral sky';
  group.userData.spaceBackdrop = true;
  group.userData.aoExclude = true;
  const material = createAuroraMaterial(texture, {
    neutral: shape,
    stormVeil: Boolean(track),
  });
  const sky = new T.Mesh(new T.SphereGeometry(7200, 48, 28), material);
  sky.frustumCulled = false;
  sky.renderOrder = -1000;
  group.add(sky);
  let disposed = false;
  return {
    group,
    far: 11000,
    sunDirection: new T.Vector3(-0.58, 0.38, 0.72).normalize(),
    sunColor: '#e7f2ff',
    sunIntensity: shape ? 2.4 : 2.8,
    ambientSky: '#b4cedf',
    ambientGround: '#345168',
    ambientIntensity: shape ? 1.6 : 0.8,
    fillColor: '#b7cfea',
    fillIntensity: 0.48,
    environmentIntensity: 0.5,
    ownedTextures: texture ? [texture] : [],
    update({ camera, state, reviewing = false, time = 0, settings = {} }) {
      if (disposed) return;
      if (camera) group.position.copy(camera.position);
      material.uniforms.storm.value =
        shape || reviewing || !track || !state
          ? 0
          : sampleGlasswakeWeather(track, state, settings).storm;
      material.uniforms.clock.value = settings.reducedMotion ? 0 : time;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      texture?.dispose();
      sky.geometry.dispose();
      material.dispose();
      group.clear();
    },
  };
}
