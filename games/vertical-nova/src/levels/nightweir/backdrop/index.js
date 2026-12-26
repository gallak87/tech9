import { createGorgeHorizon } from '@worldkit/environment/industrial';
import * as T from 'three';
import { assetURL } from '../../../assets/url.js';
const HAZE = '#465f75';

// Nightweir's races share the storm light. The two routes keep their own
// reflection distance, motion blur and occlusion settings.
export function nightweirLighting() {
  return {
    world: 'nightweir',
    background: '#243a4a',
    fog: { color: HAZE, density: 0.00077 },
    sunShadowSize: 2048,
    sunShadowExtent: 250,
    bloomStrength: 0.16,
    bloomThreshold: 1.15,
    fillHeight: 110,
  };
}

export async function createNightweirBackdrop({
  shape = false,
  gorge = false,
  descent = false,
  loadTexture = (u) => new T.TextureLoader().loadAsync(u),
} = {}) {
  const texture = shape
    ? new T.DataTexture(new Uint8Array([160, 180, 198, 255]), 1, 1)
    : await loadTexture(assetURL('assets/levels/nightweir/sky-v1.png'));
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = T.RepeatWrapping;
  texture.wrapT = T.ClampToEdgeWrapping;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  const group = new T.Group();
  group.name = 'Nightweir / storm dusk above the harbor';
  group.userData.aoExclude = true;
  const horizon = gorge && !shape ? createGorgeHorizon() : null;
  const material = new T.ShaderMaterial({
    name: 'Nightweir / distant sky radiance',
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      panorama: { value: texture },
      range: { value: horizon },
      valleyHaze: { value: new T.Color(gorge ? HAZE : '#657682') },
    },
    vertexShader:
      'varying vec3 ray; void main(){ray=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',
    defines: horizon ? { GORGE: 1, DESCENT: descent } : {},
    fragmentShader: `uniform sampler2D range; varying vec3 ray;uniform sampler2D panorama;uniform vec3 valleyHaze;
      void main(){vec3 d=normalize(ray);float u=fract(atan(d.z,d.x)/6.2831853+.15);float v=asin(clamp(d.y,-1.,1.))/3.14159265+.5;
      vec3 color=texture2D(panorama,vec2(u*.96,v)).rgb;
      if(u<.042)color=mix(texture2D(panorama,vec2(.96+u*.96,v)).rgb,color,smoothstep(0.,.042,u));
      vec3 pole=vec3(.015,.025,.045);if(d.y<0.)pole=vec3(.025,.045,.065);
      color=mix(color,pole,smoothstep(.95,1.,abs(d.y)));
      color=mix(color,valleyHaze,(1.-smoothstep(-.24,.025,d.y))*.94);
      #ifdef GORGE
        // Distant ridges soften into the same haze as the real gorge walls.
        #ifdef DESCENT
          float horizon=.472;
        #else
          float horizon=.55;
        #endif
        vec4 ridge=texture2D(range,vec2(u,clamp(d.y+horizon,0.,1.)));
        color=mix(color*vec3(.51,.66,.86),ridge.rgb,ridge.a);
        #ifdef DESCENT
        // Match the fully fogged water and rock at the far clip. High
        // above the basin the waterline is well below the optical horizon.
        float mist=smoothstep(-.025,.083,d.y+.013*sin(53.*u)+.006*sin(118.*u));
        color=mix(valleyHaze,color,mist);
        #else
        color=mix(color,valleyHaze,1.-smoothstep(-.32,-.05,d.y));
        #endif
      #endif
      gl_FragColor=vec4(color,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const geometry = new T.SphereGeometry(20000, 48, 32),
    sky = new T.Mesh(geometry, material);
  sky.frustumCulled = false;
  // Let the opaque city reject covered sky fragments.
  group.renderOrder = 1;
  group.add(sky);
  let disposed = false;
  return {
    group,
    ownedTextures: horizon ? [texture, horizon] : [texture],
    sunDirection: new T.Vector3(-0.65, 0.42, -0.6).normalize(),
    sunColor: gorge ? '#e8edfa' : '#c9d8e1',
    sunIntensity: gorge ? 2.46 : 2.2,
    ambientSky: gorge ? '#a9cfff' : '#a7c2d0',
    ambientGround: gorge ? '#596b80' : '#52666d',
    ambientIntensity: gorge ? 1.52 : 1.04,
    fillColor: gorge ? '#bbd7ee' : '#85a5bb',
    fillIntensity: gorge ? 0.87 : 0.5,
    environmentIntensity: gorge ? 0.96 : 0.8,
    far: 26000,
    update({ camera } = {}) {
      if (camera) group.position.copy(camera.position);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      horizon?.dispose();
      texture.dispose();
      geometry.dispose();
      material.dispose();
      group.clear();
    },
  };
}
