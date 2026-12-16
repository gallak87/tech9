import * as T from 'three';

// A jet strip, independent points of spray, and the mist at both ends all
// share a single batch. The source and velocity are constant down a strip.
// Only the show clock changes from frame to frame.
export function makeJets({ jets, span, radius }, material) {
  const pos = [],
    flow = [],
    control = [],
    uv = [],
    index = [];
  let high = 0;
  for (const jet of jets) {
    const { x, z, dx, dz, h, phase, width, tint = 0 } = jet;
    high = Math.max(high, h);
    function strip(count, kind) {
      for (let j = 0; j <= count; j++) {
        for (const side of [-1, 1]) {
          pos.push(x, 0.22, z);
          flow.push(dx, h, dz);
          control.push(phase, width, kind, tint);
          uv.push(side, j / count);
        }
        const i = pos.length / 3 - 1;
        if (j > 0) index.push(i - 3, i - 2, i, i - 3, i, i - 1);
      }
    }
    strip(h > 120 ? 44 : h > 40 ? 30 : 18, 0);
    strip(1, 1); // splash
    strip(1, 20); // spreading foam on the water
    strip(1, 2); // nozzle
    for (let drop = 0; drop < 16; drop++) strip(1, 3 + drop);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('flow', new T.Float32BufferAttribute(flow, 3));
  geometry.setAttribute('control', new T.Float32BufferAttribute(control, 4));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  const center = new T.Vector3(0, high * 0.5, 0);
  geometry.boundingSphere = new T.Sphere(
    center,
    Math.hypot(span + radius, high * 0.5) + 12,
  );
  return new T.Mesh(geometry, material);
}

const vertex = /* glsl */ `
  #include <fog_pars_vertex>
  attribute vec3 flow;
  attribute vec4 control;
  uniform float time;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vKind,vSeed;
  void main(){
    float phase=control.x;
    float width=control.y;
    float kind=control.z;
    float height=flow.y;
    float seed=dot(position.xz,vec2(.73,.53))+phase;
    float duration=sqrt(8.*height/9.81);
    float t=uv.y;
    float scatter=0.;
    if(kind>.5) t=kind<1.5?1.:0.;
    if(kind>19.5)t=1.;
    else if(kind>2.5){
      t=fract(time/duration+kind*.618034+seed);
      scatter=sin(kind*29.+seed);
    }

    // Each particle inherits pressure at its launch time. A pulse travels
    // up and over the arc, instead of lifting the whole stream at once.
    float clock=time-duration*t;
    float pressure=.84+.115*sin(.98*clock-phase)+.045*sin(clock*1.67-phase*2.);
    // Slower modulation keeps the tall finale fans smooth over the
    // much longer time it takes their water to come back down.
    if(control.w!=0.) pressure=.92+.08*sin(clock*.53-phase);
    float y=height*pressure;
    float u=4.*t*(1.-t);
    vec3 center=position+vec3(flow.x*t,u*y,flow.z*t);
    vec3 tangent=vec3(flow.x,4.*y*(1.-2.*t),flow.z);
    vec3 sideVector=normalize(cross(tangent,(cameraPosition-(modelMatrix*vec4(center,1.)).xyz)));
    float spread=(.54+2.4*t+.65*u)*width;
    if(kind<.5){
      center+=sideVector*spread*uv.x;
    }else if(kind>19.5){
      center.xz+=vec2(uv.x,uv.y*2.-1.)*width*6.8;
      center.y+=.16;
    }else if(kind>2.5){
      center+=sideVector*spread*scatter*1.23;
      center.y+=1.5*u*width*cos(kind*5.+seed);
    }
    vec4 mvPosition=modelViewMatrix*vec4(center,1.);
    if(kind>.5 && kind<19.5){
      vec2 quad=vec2(uv.x,uv.y*2.-1.);
      if(kind<2.5){
        float mist=kind<1.5?1.:.6;
        mvPosition.xy+=quad*vec2(5.3,4.6)*width*mist;
        mvPosition.y+=mist*width*1.62;
      }else{
        float size=width*(.09+.16*abs(scatter));
        mvPosition.xy+=quad*vec2(size,size*1.52);
      }
    }
    vUv=uv;
    vKind=kind;
    vSeed=seed;
    vec3 blue=vec3(.10,.91,1.9);
    vec3 champagne=vec3(1.72,1.03,.48);
    vec3 lamp=mix(blue,champagne,.5+.48*cos(phase*2.-clock*.48));
    vColor=mix(lamp,vec3(1.27,1.64,1.82),u*.82);
    if(control.w!=0.){
      vec3 dye=control.w>0.?vec3(.006,.82,1.83):vec3(1.72,.008,.61);
      float sparkle=kind>2.5?.28:.047;
      vColor=dye*(1.+.16*cos(phase-clock*.71))+sparkle*u;
    }
    gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
  }
`;

const fragment = /* glsl */ `
  #include <fog_pars_fragment>
  uniform sampler2D grain;
  uniform float time;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vKind,vSeed;
  void main(){
    float opacity;
    vec3 color=vColor;
    if(vKind<.5){
      float t=vUv.y, x=abs(vUv.x);
      vec2 uv=vec2(vUv.x*.037+vSeed,t*.21-time*.032);
      vec2 fibers=texture2D(grain,uv).rg;
      vec2 breakup=texture2D(grain,uv*vec2(1.7,3.5)).ba;
      float mist=(1.-x)*(1.-x);
      float stream=exp(-x*x*34.)*(1.-smoothstep(.08,.81,t));
      float spray=smoothstep(.14,.7,fibers.x*.5+breakup.y*.5);
      opacity=mix(.51,.24,t)*mist*(.47+1.48*spray);
      opacity+=stream*(.43+.74*fibers.y)+.25*spray*breakup.x*(1.-x);
      opacity*=1.-smoothstep(.937,1.,t)*.90;
      color*=1.04+.42*fibers.y;
    }else{
      vec2 point=vec2(vUv.x,vUv.y*2.-1.);
      float glow=max(0.,1.-dot(point,point));
      opacity=glow*glow;
      if(vKind>19.5){
        float grainValue=texture2D(grain,point*.076+vSeed-time*.013).x;
        float r=length(point)+.13*(grainValue-.5);
        float rings=.5+.5*sin(r*28.-time*4.7);
        opacity=glow*(.24+.39*rings)*(.23+grainValue);
      }else if(vKind<2.5){
        float noise=texture2D(grain,vUv*.04+vSeed-time*.003).r;
        opacity*=glow*(.18+.27*noise);
      }else{
        color*=1.34;
      }
    }
    #if defined(USE_FOG) && defined(FOG_EXP2)
      opacity*=exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
    #endif
    gl_FragColor=vec4(color,opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function sprayMaterial(uniforms) {
  return new T.ShaderMaterial({
    name: 'Jackpot / dancing spray and mist',
    vertexShader: vertex,
    fragmentShader: fragment,
    fog: true,
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...uniforms },
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
  });
}
