import * as T from 'three';
import { assetURL } from '../../../assets/url.js';

export async function createVesperBackdrop({
  loadTexture = (url) => new T.TextureLoader().loadAsync(url),
} = {}) {
  let texture;
  try {
    texture = await loadTexture(
      assetURL('assets/levels/vesper-forest/vesper-night-sky-v1.png'),
    );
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
  const material = new T.ShaderMaterial({
    name: 'Vesper Forest / panorama radiance',
    side: T.BackSide,
    depthWrite: false,
    uniforms: { panorama: { value: texture } },
    vertexShader:
      'varying vec3 ray; void main(){ray=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 ray;
      uniform sampler2D panorama;
      const float PI=3.141592653589793;
      void main(){
        vec3 direction=normalize(ray);
        // Face the warm opening in the clouds toward the authored key light.
        float u=fract(atan(direction.z,direction.x)/(2.*PI)+.18);
        float v=asin(clamp(direction.y,-1.,1.))/PI+.5;
        const float overlap=.04;
        float panoramaU=u*(1.-overlap);
        // Explicit gradients keep mip choice continuous across the overlap.
        vec3 dx=dFdx(direction),dy=dFdy(direction);
        float longitudeScale=(1.-overlap)/(2.*PI*max(dot(direction.xz,direction.xz),.000001));
        float latitudeScale=1./(PI*sqrt(max(1.-direction.y*direction.y,.000001)));
        vec2 uvDx=vec2((direction.x*dx.z-direction.z*dx.x)*longitudeScale,dx.y*latitudeScale);
        vec2 uvDy=vec2((direction.x*dy.z-direction.z*dy.x)*longitudeScale,dy.y*latitudeScale);
        vec3 radiance=textureGrad(panorama,vec2(panoramaU,v),uvDx,uvDy).rgb;
        if(panoramaU<overlap){
          vec3 opposite=textureGrad(panorama,vec2(panoramaU+1.-overlap,v),uvDx,uvDy).rgb;
          radiance=mix(opposite,radiance,smoothstep(0.,overlap,panoramaU));
        }
        // Blend the polar rows toward their average to keep clouds from pinching.
        float poleV=direction.y>0.?.99:.01;
        vec3 pole=(textureLod(panorama,vec2(.125,poleV),3.).rgb+
          textureLod(panorama,vec2(.375,poleV),3.).rgb+
          textureLod(panorama,vec2(.625,poleV),3.).rgb+
          textureLod(panorama,vec2(.875,poleV),3.).rgb)*.25;
        radiance=mix(radiance,pole,smoothstep(.93,.995,abs(direction.y)));
        gl_FragColor=vec4(radiance*.85,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new T.Mesh(geometry, material);
  sky.frustumCulled = false;
  sky.renderOrder = -1000;
  group.add(sky);
  let disposed = false;
  return {
    group,
    sunDirection,
    sunColor: '#ffe1ae',
    sunIntensity: 3.3,
    ambientSky: '#b5d9df',
    ambientGround: '#22383a',
    ambientIntensity: 0.65,
    fillColor: '#91b8cf',
    fillIntensity: 0.3,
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
