import * as T from 'three';
import { assetURL } from '../../assets/url.js';

export const sunlight = new T.Vector3(-0.97, 0.24, 0.12).normalize();

export async function createSupercellSky({
  shape = false,
  loadTexture = (u) => new T.TextureLoader().loadAsync(u),
} = {}) {
  const map = shape
    ? new T.DataTexture(new Uint8Array([167, 181, 186, 255]), 1, 1)
    : await loadTexture(assetURL('assets/levels/tornado/sky.png'));
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = T.RepeatWrapping;
  map.needsUpdate = true;
  const group = new T.Group();
  group.name = 'Tornado Alley / sunset beneath the shelf cloud';
  group.userData.aoExclude = true;
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { clouds: { value: map }, key: { value: sunlight } },
    vertexShader: `varying vec3 ray;
 void main(){ray=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}`,
    fragmentShader: `varying vec3 ray;
 uniform sampler2D clouds;
 uniform vec3 key;
 void main(){
 vec3 d=normalize(ray);
 // Pin the sun disc to the key and blend through a strip of rain at the wrap.
 float u=fract(atan(d.z,d.x)/6.2831853+.799);
 float v=.415+asin(clamp(d.y,-1.,1.))*.463;
 vec3 col=texture2D(clouds,vec2(u*.958,v)).rgb;
 if(u<.043)col=mix(texture2D(clouds,vec2(.958+u*.958,v)).rgb,col,smoothstep(0.,.043,u));
 float light=max(dot(d,key),0.);
 col=col*(1.+.95*smoothstep(.38,.95,light)) + vec3(1.,.61,.26)*(pow(light,140.)*.72+pow(light,4100.)*12.);
 col=mix(col,vec3(.038,.058,.065),smoothstep(.80,1.,d.y));
 vec3 haze=mix(vec3(.138,.15,.137),vec3(.65,.37,.176),pow(light,3.));
 col=mix(haze,col,smoothstep(-.066,.105,d.y));
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  const sky = new T.Mesh(new T.SphereGeometry(14000, 48, 32), mat);
  sky.frustumCulled = false;
  group.add(sky);
  group.renderOrder = 1;
  return {
    group,
    ownedTextures: [map],
    far: 17000,
    sunDirection: sunlight.clone(),
    sunColor: '#ffd592',
    sunIntensity: 4.4,
    ambientSky: '#ccdfef',
    ambientGround: '#8e7e72',
    ambientIntensity: 1.06,
    fillColor: '#a2bfd3',
    fillIntensity: 0.52,
    environmentIntensity: 0.93,
    update({ camera }) {
      if (camera) group.position.copy(camera.position);
    },
    dispose() {
      sky.geometry.dispose();
      mat.dispose();
      map.dispose();
      group.clear();
    },
  };
}
