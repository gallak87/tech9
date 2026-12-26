import * as T from 'three';
import { seededRandom } from '../../track/geometry.js';

export const sunlight = new T.Vector3(0.59, 0.24, 1).normalize();

// Periodic four-octave noise, filtered even on a sliver of distant hillside.
export function mountainNoise() {
  const random = seededRandom(70362),
    size = 256;
  const field = new Uint8Array(size * size * 4);
  for (const [channel, n] of [9, 27, 73, 256].entries()) {
    const samples = Float32Array.from({ length: n * n }, random);
    const value = (x, y) => samples[(y % n) * n + (x % n)];
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const u = (i * n) / size,
          v = (j * n) / size;
        const x = Math.floor(u),
          y = Math.floor(v);
        const row = (r) =>
          T.MathUtils.lerp(
            value(x, r),
            value(x + 1, r),
            T.MathUtils.smoothstep(u - x, 0, 1),
          );
        field[(j * size + i) * 4 + channel] = Math.round(
          255 *
            T.MathUtils.lerp(
              row(y),
              row(y + 1),
              T.MathUtils.smoothstep(v - y, 0, 1),
            ),
        );
      }
  }
  const map = new T.DataTexture(field, size, size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

const skyShader = `
varying vec3 ray;
uniform vec3 sun;
uniform sampler2D grain;
float field(vec2 p){
  return dot(texture2D(grain,p),vec4(.56,.25,.13,.06));
}
void main(){
  vec3 d=normalize(ray);
  float y=clamp(d.y,.0,.96);
  float k=max(0.,dot(sun,d));
  vec3 c=mix(vec3(.09,.125,.32),vec3(.59,.32,.43),exp(-y*3.3));
  c=mix(c,vec3(1.43,.58,.32),exp(-y*8.)*(.42+.57*k));
  vec2 wind=d.xz/(y+.08)*vec2(.085,.24);
  float cirrus=field(wind+field(wind*.6)*.042)*.72+field(wind*2.7)*.28;
  float edge=field(wind*.9+vec2(.003,-.004));
  float wisps=smoothstep(.45,.74,cirrus)*smoothstep(.0,.08,y);
  c=mix(c,mix(vec3(.41,.23,.34),vec3(1.92,.72,.38),edge*.5+.5*k),wisps*.86);
  c+=vec3(1.,.52,.16)*(.83*pow(k,9.)+2.8*pow(k,135.)+4.*pow(k,1100.));
  c+=vec3(7.,6.,3.)*smoothstep(.99977,.999825,k);

  // Radial ravines spread out from the summit. Thin irregular fingers of
  // late snow follow the ravines farther down the fractured western face.
  float x=d.x-d.z*.035;
  float spread=abs(x);
  float altitude=.325-.85*max(0.,spread-.028)/(1.+1.9*spread);
  float f=field(vec2(x*1.6,.24))-.5;
  altitude+=.021*f+.004*sin(x*103.);
  float ridge=d.z>.65 ? 1.-smoothstep(altitude-.001,altitude+.001,d.y) : 0.;
  float u=x/max(.065,.40-y);
  vec2 uv=vec2(u,y);
  vec4 drift=texture2D(grain,vec2(x*3.4,y*4.1));
  uv.x+=.039*drift.g+.085*drift.r+.006*drift.b;
  uv.y+=.031*drift.g;
  vec4 ice=texture2D(grain,uv*vec2(.77,1.66));
  float gully=dot(ice,vec4(.22,.44,.23,.11));
  float snow=smoothstep(.252,.276,y+.097*(gully-.47)+.029*drift.b+.01*ice.a);
  float lit=smoothstep(-.08,.154,x+.079*(ice.r-.5)+.21*(gully-.49));
  vec3 rock=mix(vec3(.077,.069,.129),vec3(.54,.178,.158),lit)*(.54+.72*gully);
  vec3 cap=mix(vec3(.27,.24,.42),vec3(2.2,1.05,.57),lit)*(.27+1.02*gully);
  vec3 cone=mix(rock,cap,snow);
  cone=mix(cone,vec3(.89,.395,.305),.86*exp(-y*9.));
  c=mix(c,cone,ridge);
  // Successive ranks of foothills fade through the steam above the lake.
  for(int i=0;i<4;i++){
    float layer=float(i);
    vec2 p=normalize(d.xz+vec2(.00001))*(.45+.12*layer)+layer*.34;
    float h=.034-.042*layer+field(p)*.151+.039*field(p*2.3);
    h+=.045*sin(p.x*8.+p.y*3.)+.008*field(p*18.);
    h-=smoothstep(.65,1.,d.z)*.057;
    float a=1.-smoothstep(h-.0008,h+.0008,d.y);
    vec3 hills=mix(vec3(.35,.174,.206),vec3(.039,.026,.045),layer*.29);
    vec2 slope=p+vec2(.31,-.153)*d.y;
    float ridgeLight=field(slope*1.61+drift.r*.03);
    hills*=.69+ridgeLight*.63;
    hills+=vec3(.57,.28,.145)*pow(k,14.)*(1.-.2*layer);
    float mist=.12-.034*layer-d.y+.035*(drift.r-.5);
    hills+=vec3(.15,.074,.066)*smoothstep(-.03,.082,mist);
    c=mix(c,hills,a);
  }
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createAutumnSky() {
  const group = new T.Group(),
    grain = mountainNoise();
  const mat = new T.ShaderMaterial({
    depthWrite: false,
    side: T.BackSide,
    uniforms: { sun: { value: sunlight }, grain: { value: grain } },
    vertexShader: `varying vec3 ray;
      void main(){ray=position; gl_Position=(projectionMatrix*modelViewMatrix*vec4(position,1.)).xyww;}`,
    fragmentShader: skyShader,
  });
  const sky = new T.Mesh(new T.SphereGeometry(9800, 48, 24), mat);
  sky.frustumCulled = false;
  sky.renderOrder = 100;
  group.add(sky);
  return {
    group,
    ownedTextures: [grain],
    far: 13000,
    sunDirection: sunlight.clone(),
    sunColor: '#ffcc89',
    sunIntensity: 3.15,
    ambientSky: '#ffe2ed',
    ambientGround: '#dfaaa4',
    ambientIntensity: 0.87,
    fillColor: '#c5cffe',
    fillIntensity: 0.61,
    environmentIntensity: 0.42,
    update({ camera }) {
      if (camera) group.position.copy(camera.position);
    },
    dispose() {
      sky.geometry.dispose();
      mat.dispose();
      grain.dispose();
      group.clear();
    },
  };
}
