import * as T from 'three';
import {
  forestSkyURL,
  createForestSkyMaterial,
} from '@worldkit/environment/living-forest/palette';

export async function createVesperBackdrop({
  afternoon = false,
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
  texture.name = afternoon
    ? 'Vesper Forest / storm clouds'
    : 'Vesper Forest / blue-hour panorama';
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = T.RepeatWrapping;
  texture.wrapT = T.ClampToEdgeWrapping;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  const group = new T.Group();
  group.name = afternoon
    ? 'Vesper Forest / clouds and distant forest after the rain'
    : 'Vesper Forest / clouds and distant forest at dusk';
  const sunDirection = (
    afternoon
      ? new T.Vector3(0.76, 0.52, 0.42)
      : new T.Vector3(-0.62, 0.55, -0.48)
  ).normalize();
  const geometry = new T.SphereGeometry(5000, 32, 16);
  const material = createForestSkyMaterial(texture);
  // Re-light the borrowed blue-hour cloud field with a low honey-coloured
  // break in the clouds. The editor keeps the original panorama and lighting.
  if (afternoon)
    material.fragmentShader = material.fragmentShader
      .replace('+.18)', '+.675)')
      .replace('radiance*.85', 'lit')
      .replace(
        'gl_FragColor=vec4(lit',
        `
      vec3 sun=normalize(vec3(.76,.52,.42));
      float d=max(0., dot(direction,sun));
      float haze=1.-smoothstep(.0,.45,direction.y);
      vec3 lit=mix(vec3(.075,.234,.34),vec3(.46,.57,.66),haze)
        + pow(radiance,vec3(.73))*vec3(1.2,.98,.81);
      lit+=vec3(1.,.57,.18)*(pow(d,6.)*.41+pow(d,70.)*.93+pow(d,1700.)*4.);
      lit=mix(lit,vec3(.4,.52,.6),smoothstep(.04,.27,-direction.y));
      gl_FragColor=vec4(lit`,
      );
  const sky = new T.Mesh(geometry, material);
  sky.frustumCulled = false;
  sky.renderOrder = -1000;
  group.add(sky);
  let disposed = false;
  return {
    group,
    sunDirection,
    sunColor: afternoon ? '#ffdda1' : '#ffe5c1',
    sunIntensity: afternoon ? 3.65 : 2.58,
    ambientSky: afternoon ? '#c1dcff' : '#aed6ef',
    ambientGround: afternoon ? '#786459' : '#426269',
    ambientIntensity: afternoon ? 0.92 : 0.89,
    fillColor: '#91b8cf',
    fillIntensity: afternoon ? 0.52 : 0.36,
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
