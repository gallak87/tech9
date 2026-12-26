import * as T from 'three';

// A racetrack profile is a circle swept along a line. The same basin with
// zero straight length and a dry island frames the Horseshoe statue.
export function makeBasin({ radius, span, hole, finale }, material) {
  const pos = [],
    uv = [],
    tint = [],
    shape = [],
    index = [];
  const n = radius > 100 ? 96 : 48;
  const stride = span === 0 ? n * 2 + 1 : (n + 1) * 2 + 1;
  const length = 4 * span + 2 * Math.PI * radius;
  const spacing = length / Math.round(length / 3);
  function profile(r, h, color, join = true) {
    const first = pos.length / 3;
    for (let j = 0; j < stride; j++) {
      const half = span === 0 ? 0 : Math.floor(j / (n + 1));
      const step = j - half * (n + 1);
      const a = half * Math.PI + (Math.PI * step) / n;
      const x = half === 1 ? -span : span;
      pos.push(x + r * Math.sin(a), h, -r * Math.cos(a));
      tint.push(...color);
      shape.push(span, radius, hole);
      uv.push(r, (2 * span * half + a * radius) / spacing);
      if (join && j > 0) {
        const i = first + j;
        if (hole > 0 || first > stride || step === 0)
          index.push(i - stride - 1, i - stride, i);
        index.push(i - stride - 1, i, i - 1);
      }
    }
  }
  const edge = [0.04, 0.018, 0.027],
    gold = [0.88, 0.4, 0.095],
    glow = [0.33, 2.6, 3.7];
  const bronze = [0.19, 0.054, 0.012],
    black = [0.004, 0.008, 0.014],
    water = [-1, finale ? 1 : 0, 0];
  if (hole > 0) {
    profile(hole, 0, black, false);
    profile(hole, 0.44, gold);
    profile(hole + 0.6, 0.47, bronze);
    profile(hole + 1, 0.43, glow);
    profile(hole + 1.2, 0.2, glow);
  }
  profile(hole ? hole + 1.2 : 0, 0.2, water, false);
  profile(radius - 1.7, 0.2, water);
  profile(radius - 1.7, 0.2, glow, false);
  profile(radius - 1.6, 0.41, glow);
  profile(radius - 1.35, 0.45, gold);
  profile(radius - 1.15, 0.47, bronze);
  profile(radius - 1.05, 0.47, edge);
  profile(radius - 0.4, 0.47, black);
  profile(radius - 0.3, 0.47, bronze);
  profile(radius - 0.12, 0.44, gold);
  profile(radius, 0.32, edge);
  profile(radius, 0, black);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('basin', new T.Float32BufferAttribute(shape, 3));
  geometry.setIndex(index);
  return new T.Mesh(geometry, material);
}

const vertex = /* glsl */ `
  #include <fog_pars_vertex>
  attribute vec3 basin;
  varying vec3 vBasin,vEye,vColor;
  varying vec2 vLocal,vUv;
  void main(){
    vec4 point=modelMatrix*vec4(position,1.);
    vec4 mvPosition=viewMatrix*point;
    vEye=cameraPosition-point.xyz;
    vBasin=basin;
    vLocal=position.xz;
    vColor=color;
    vUv=uv;
    gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
  }
`;

const fragment = /* glsl */ `
  #include <fog_pars_fragment>
  uniform sampler2D grain;
  uniform float time;
  varying vec3 vBasin,vEye,vColor;
  varying vec2 vLocal,vUv;

  float capsule(vec2 p){
    return length(vec2(max(0.,abs(p.x)-vBasin.x),p.y));
  }
  vec3 water(){
    // Two crossing swells run under a fine wind ripple. In grazing views
    // the reflected bands break up as the normal tips toward the camera.
    vec2 p=vLocal;
    vec2 ripple=texture2D(grain,p*vec2(.003,.009)+time*.002).rg-.5;
    ripple+=texture2D(grain,p.yx*vec2(.008,.012)-time*.003).ba-.5;
    vec3 eye=normalize(vEye);
    vec3 ray=reflect(-eye,normalize(vec3(ripple.x*.12,1.,ripple.y*.12)));
    float fresnel=pow(clamp(1.-eye.y,0.,1.),3.);
    vec2 azimuth=ray.xz/(.001+length(ray.xz));
    float theta=atan(azimuth.x,azimuth.y);
    float radius=capsule(p+.22*ripple);
    float edge=vBasin.y-radius;
    if(vBasin.z>0.) edge=min(edge,radius-vBasin.z);
    vec3 aqua=vec3(.014,.54,.77);
    vec3 gold=vec3(1.,.42,.095);
    if(vColor.g>.5){
      // Pools of reflected colour beneath the alternating banks.
      float bank=p.x/(vBasin.x*.415);
      float tint=smoothstep(-.64,.64,cos(bank*3.14159+ripple.y*.78));
      aqua=mix(vec3(.91,.012,.39),vec3(.009,.72,1.26),tint);
      gold=vec3(.85,.03,.58);
    }

    // Underwater lamps and the champagne pinstripe on the mosaic floor.
    vec3 body=vec3(.008,.05,.12)+aqua*.085;
    body+=aqua*(.92*exp(-edge*.31)+.32*exp(-abs(edge-15.)*.18));
    body+=gold*.66*exp(-abs(edge-5.)*2.);
    body*=.91+.5*ripple.x;

    // Reflect the bulb rows as broken vertical streaks. The apparent height
    // of the source depends on the distance across the basin, so the streak
    // shortens and folds into the rim as the driver rises over a jump.
    vec2 farSide=p+azimuth*edge;
    float reach=edge+max(0.,vBasin.y-capsule(farSide));
    float height=abs(ray.y)*reach/(.05+length(ray.xz));
    float along=(vBasin.x<.5?theta*18.:p.x+azimuth.x*reach);
    float column=sin(along*.74+1.74*ripple.x);
    float windows=pow(max(0.,.5+.5*sin(theta*89.+ripple.y*2.)),6.);
    float crest=.5+.5*cos(along*.17);
    float spray=pow(abs(column),6.)*(1.-smoothstep(10.,34.+22.*crest,height));
    vec3 reflection=vec3(.075,.063,.16)+aqua*(.38+.84*spray);
    reflection+=gold*(windows+.12)*(.74+.26*cos(height*2.2));
    reflection+=vec3(.48,.77,1.)*spray*.82;
    return body+reflection*(.11+.75*fresnel);
  }
  void main(){
    vec3 lit;
    if(vColor.r<0.){
      lit=water();
    }else{
      float dotLight=length(vec2(fract(vUv.y)-.5,vUv.x-vBasin.y+.73));
      lit=vColor+vec3(4.,2.2,.7)*(1.-smoothstep(.09,.21,dotLight));
    }
    gl_FragColor=vec4(lit,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export function waterMaterial(uniforms) {
  return new T.ShaderMaterial({
    name: 'Jackpot / champagne coping and reflective water',
    vertexShader: vertex,
    fragmentShader: fragment,
    vertexColors: true,
    fog: true,
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...uniforms },
  });
}
