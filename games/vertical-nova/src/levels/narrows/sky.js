import * as T from 'three';

const cloud = /*glsl*/ `
varying vec3 ray;
float hash(vec2 p){
 vec3 r=fract(p.xyx*.1031);
 r+=dot(r,r.zyx+33.33);
 return fract((r.x+r.y)*r.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
void main(){
 vec3 d=normalize(ray);
 vec2 p=d.xz/(max(.0,d.y)+.09)*2.7;
 float n=noise(p)*.51+noise(p*2.36)*.28+noise(p*5.15)*.14+noise(p*9.78)*.07;
 vec3 city=mix(vec3(.024,.139,.207),vec3(.29,.044,.119),smoothstep(-.6,.8,d.x));
 vec3 col=mix(vec3(.0018,.005,.018),city,exp(-abs(d.y)*5.5)*(.42+.9*n));
 vec3 key=normalize(vec3(-.55,.71,.41));
 col+=vec3(.12,.24,.4)*pow(max(0.,dot(d,key)),6.)*smoothstep(.21,.86,n);
 col+=vec3(.012,.017,.031)*smoothstep(.28,.71,n);
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
export function createSky() {
  const group = new T.Group();
  const dome = new T.Mesh(
    new T.SphereGeometry(4600, 40, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 ray;
  void main(){ray=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}`,
      fragmentShader: cloud,
    }),
  );
  dome.frustumCulled = false;
  group.add(dome);
  return {
    group,
    far: 5400,
    sunDirection: new T.Vector3(-0.55, 0.71, 0.41).normalize(),
    sunColor: '#bacbff',
    sunIntensity: 1.62,
    ambientSky: '#c2d1ff',
    ambientGround: '#c34788',
    ambientIntensity: 1.07,
    fillColor: '#7fdfff',
    fillIntensity: 0.72,
    environmentIntensity: 1.05,
    update({ camera }) {
      if (camera) group.position.copy(camera.position);
    },
    dispose() {
      dome.material.dispose();
      dome.geometry.dispose();
      group.clear();
    },
  };
}
