import { saffronSun } from '../environment/sunlight.js';
import { assetURL } from '../../../assets/url.js';
import * as T from 'three';

/** Selected dry panorama; all nearby dunes and fossil forms remain authored geometry. */
export async function createSaffronBackdrop({
  shape = false,
  track,
  loadTexture = (url) => new T.TextureLoader().loadAsync(url),
} = {}) {
  let texture;
  try {
    texture = shape
      ? new T.DataTexture(new Uint8Array([90, 105, 122, 255]), 1, 1)
      : await loadTexture(assetURL('assets/levels/saffron/saffron-sky-v2.png'));
    texture.needsUpdate = true;
  } catch (cause) {
    throw new Error(
      'The Saffron dry sky could not load. Reload to try again.',
      { cause },
    );
  }
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = T.RepeatWrapping;
  texture.wrapT = T.ClampToEdgeWrapping;
  texture.anisotropy = 4;
  const group = new T.Group();
  group.name = 'Saffron / lavender daylight and warm dry horizon';
  const sunDirection = saffronSun.clone();
  // Only the Horizon course frames the existing moon over the grazer.
  // Workshop and Ossuary retain their own panorama orientation.
  const heading =
    track?.landmarks?.vistaStart == null
      ? null
      : track.sample(track.landmarks.vistaStart + 780).tangent;
  const yaw = heading
    ? 0.628 / 0.96 - Math.atan2(heading.z, heading.x) / (Math.PI * 2) - 0.026
    : 0.59;
  const material = new T.ShaderMaterial({
    name: 'Saffron / dry sky radiance',
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      desertSky: { value: texture },
      yaw: { value: yaw },
      shape: { value: shape ? 1 : 0 },
    },
    vertexShader: `varying vec3 ray; void main(){ ray=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader: `varying vec3 ray; uniform sampler2D desertSky; uniform float shape, yaw;
      const float PI=3.141592653589793;
      void main(){
        vec3 direction=normalize(ray);
        float u=fract(atan(direction.z,direction.x)/(2.*PI)+yaw);
        float v=asin(clamp(direction.y,-1.,1.))/PI+.5;
        // Overlap the panorama ends so imperfect authored edge matches cannot
        // create a visible meridian. Source pixels remain unchanged.
        float overlap=.04;
        float panoramaU=u*(1.-overlap);
        // Analytic UV derivatives stay continuous across the longitude wrap;
        // implicit derivatives there select a visibly wrong, tiny mip level.
        vec3 dx=dFdx(direction),dy=dFdy(direction);
        float longitudeScale=(1.-overlap)/(2.*PI*max(dot(direction.xz,direction.xz),.000001));
        float latitudeScale=1./(PI*sqrt(max(1.-direction.y*direction.y,.000001)));
        vec2 uvDx=vec2((direction.x*dx.z-direction.z*dx.x)*longitudeScale,dx.y*latitudeScale);
        vec2 uvDy=vec2((direction.x*dy.z-direction.z*dy.x)*longitudeScale,dy.y*latitudeScale);
        // Reframe the single lunar disk painted into the panorama. Compress
        // its angular diameter to clear the road and place it above the Vista.
        // Smooth falloff leaves the wrapped meridian and both poles intact.
        float lower=.099*smoothstep(.418,.535,v)*(1.-smoothstep(.64,.91,v));
        vec2 offset=vec2(panoramaU-.628,v+lower-.679);
        float radius2=dot(offset*vec2(4.,1.),offset);
        vec2 lens=offset*.98*exp(-radius2/.029);
        lens.y+=lower;
        uvDx+=dFdx(lens);
        uvDy+=dFdy(lens);
        panoramaU+=lens.x;
        v+=lens.y;
        vec3 radiance=textureGrad(desertSky,vec2(panoramaU,v),uvDx,uvDy).rgb;
        if(panoramaU<overlap){
          vec3 opposite=textureGrad(desertSky,vec2(panoramaU+1.-overlap,v),uvDx,uvDy).rgb;
          radiance=mix(opposite,radiance,smoothstep(0.,overlap,panoramaU));
        }
        // The source pole rows carry longitude detail; blend their mean at the
        // upper cap rather than pinching those clouds into a bright star.
        float poleV=direction.y>0. ? .99 : .01;
        vec3 poleColor=(textureLod(desertSky,vec2(.125,poleV),3.).rgb+textureLod(desertSky,vec2(.375,poleV),3.).rgb+textureLod(desertSky,vec2(.625,poleV),3.).rgb+textureLod(desertSky,vec2(.875,poleV),3.).rgb)*.25;
        radiance=mix(radiance,poleColor,smoothstep(.83,.985,abs(direction.y)));
        radiance*=1.12;
        radiance=mix(radiance,mix(vec3(.17,.21,.26),vec3(.08,.12,.19),max(0.,direction.y)),shape);
        gl_FragColor=vec4(radiance,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new T.Mesh(new T.SphereGeometry(12000, 32, 16), material);
  sky.name = 'Saffron / selected dry panorama';
  sky.frustumCulled = false;
  sky.renderOrder = -1000;
  group.add(sky);
  let disposed = false;
  return {
    group,
    sunDirection,
    sunColor: '#fff0d0',
    sunIntensity: 3.15,
    ambientSky: '#d5c4e4',
    ambientGround: '#b48b58',
    ambientIntensity: 0.3,
    fillColor: '#cfbde2',
    fillIntensity: 0.12,
    environmentIntensity: 0.44,
    far: 15000,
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
