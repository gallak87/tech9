import * as T from 'three';
import { createMarqueeMap } from './environment/games/salon.js';

// At race scale the Strip sits between two mountain ridges. The studio
// reflection uses the same soft-box array as the casino's turned brass.
const skyFragment = /* glsl */ `
varying vec3 ray;
uniform bool probe;
uniform sampler2D marquee;
float hash(vec2 p) {
  vec3 a=fract(p.xyx*vec3(.1031,.11369,.13787));
  a+=dot(a,a.yzx+19.19);
  return fract((a.x+a.y)*a.z);
}
void main(){
  vec3 d=normalize(ray);
  float y=max(0.,d.y);
  float west=pow(max(0.,dot(d,vec3(-.8,.04,.598))),5.);
  vec3 glow=mix(vec3(.046,.058,.138),vec3(.19,.062,.069),west);
  vec3 col=mix(vec3(.0017,.0034,.017),glow,exp(-y*6.));
  col+=vec3(.002,.006,.031)*exp(-abs(y-.21)*6.);
  vec2 p=d.xz/(1.+y)*425.;
  float star=hash(floor(p));
  col+=vec3(.52,.62,.78)*smoothstep(.996,1.,star)*(1.-smoothstep(.01,.31,length(fract(p)-.5)))*smoothstep(.14,.4,y);
  if(d.y<.20){
    float spill=pow(1.-smoothstep(.01,.155,y),2.);
    col+=vec3(.224,.069,.031)*spill;
    col=mix(vec3(.01,.009,.024),col,smoothstep(-.006,.058,d.y));
  }
  if(probe){
    vec2 uv=vec2(.5+atan(d.x,d.z)/6.2831853,.5+.5*d.y);
    col+=texture2D(marquee,uv).rgb*3.4;
  }
  gl_FragColor=vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createMidnightSky() {
  const group = new T.Group(),
    map = createMarqueeMap();
  group.name = 'Jackpot / midnight over the basin';
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { probe: { value: true }, marquee: { value: map } },
    vertexShader: `varying vec3 ray;
    void main(){ray=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}`,
    fragmentShader: skyFragment,
  });
  const sky = new T.Mesh(new T.SphereGeometry(11500, 48, 24), mat);
  sky.frustumCulled = false;
  group.add(sky);
  return {
    group,
    ownedTextures: [map],
    far: 14000,
    sunDirection: new T.Vector3(-0.4, 0.8, 0.5).normalize(),
    sunColor: '#ffe3cc',
    sunIntensity: 2.1,
    ambientSky: '#bcbfe5',
    ambientGround: '#823952',
    ambientIntensity: 1.18,
    fillColor: '#8aabff',
    fillIntensity: 0.84,
    environmentIntensity: 1.1,
    update({ camera }) {
      mat.uniforms.probe.value = false;
      if (camera) group.position.copy(camera.position);
    },
    dispose() {
      map.dispose();
      sky.geometry.dispose();
      mat.dispose();
      group.clear();
    },
  };
}
