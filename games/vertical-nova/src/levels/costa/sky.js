import * as T from 'three';
import { costaNoise } from './grain.js';

export function createRivieraSky() {
  const group = new T.Group(),
    grain = costaNoise();
  const sunDirection = new T.Vector3(-0.8, 1, -0.38).normalize();
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { grain: { value: grain }, sun: { value: sunDirection } },
    vertexShader: `varying vec3 ray;
   void main(){ray=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}`,
    fragmentShader: `varying vec3 ray;
   uniform vec3 sun;
   uniform sampler2D grain;
   float cloud(vec2 p){
     vec4 n=texture2D(grain,p);
     return n.r*.57+n.g*.26+n.b*.12+n.a*.05;
   }
   void main(){
     vec3 d=normalize(ray);
     float y=max(0.,d.y), k=max(dot(d,sun),0.);
     vec3 c=mix(vec3(.007,.112,.58),vec3(.39,.68,1.),exp(-y*6.8));
     c+=vec3(.12,.19,.31)*pow(k,5.);
     vec2 p=d.xz/(y+.11)*.22;
     float a=cloud(p);
     float density=smoothstep(.59,.73,a)*smoothstep(.01,.125,y)*(1.-smoothstep(.28,.62,y));
     float light=clamp((a-cloud(p+vec2(.017,.025)))*1.9+.42,0.,1.);
     c=mix(c,mix(vec3(.72,.84,.98),vec3(1.72,1.63,1.61),light),density);
     c+=vec3(1.,.91,.7)*(.22*pow(k,10.)+1.2*pow(k,350.)+6.*smoothstep(.9996,.9998,k));
     c=mix(vec3(.14,.31,.5),c,smoothstep(-.1,.002,d.y));
     gl_FragColor=vec4(c,1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
   }`,
  });
  const sky = new T.Mesh(new T.SphereGeometry(10500, 40, 20), mat);
  sky.frustumCulled = false;
  group.add(sky);
  return {
    group,
    ownedTextures: [grain],
    far: 13500,
    sunDirection,
    sunColor: '#fff0d9',
    sunIntensity: 2.86,
    ambientSky: '#cfe6ff',
    ambientGround: '#f5c2a7',
    ambientIntensity: 0.63,
    fillColor: '#dceeff',
    fillIntensity: 0.44,
    environmentIntensity: 0.37,
    update({ camera }) {
      if (camera) group.position.copy(camera.position);
    },
    dispose() {
      grain.dispose();
      sky.geometry.dispose();
      mat.dispose();
      group.clear();
    },
  };
}
