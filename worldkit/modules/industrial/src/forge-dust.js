import * as T from 'three';

// The consumer supplies an age since the tooling struck and owns the noise
// map. Two irregular rolls break off the leading edge of the platen.
export function createForgeDustMaterial(noise) {
  return new T.ShaderMaterial({
    name: 'Worldkit / press scale and die dust',
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: { cloud: { value: noise }, age: { value: 0 } },
    vertexShader: `
      varying vec2 at;
      uniform float age;
      void main(){
        at=uv;
        vec3 p=position;
        float spread=1.-exp(-age*4.);
        p.z-=spread*(1.3+3.*sin(uv.x*9.+.3)+uv.y*3.);
        p.x*=.92+.08*spread;
        p.y*=.21+.79*spread;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec2 at;
      uniform sampler2D cloud;
      uniform float age;
      void main(){
        float x=at.x-.5;
        vec2 st=vec2(x*1.84,at.y*.45)-vec2(sign(x)*age*.095,age*.23);
        vec3 n=texture2D(cloud,st).rgb;
        float turbulence=dot(n,vec3(.49,.33,.18));
        float plume=.37+.63*smoothstep(.0,.32,abs(x));
        float edge=1.-smoothstep(.33,.495,abs(x));
        float density=smoothstep(.2,.71,turbulence-at.y*.64+plume*.17);
        float window=smoothstep(0.,.045,age)*(1.-smoothstep(.12,1.86,age));
        vec3 haze=mix(vec3(.31,.21,.14),vec3(1.54,1.08,.69),n.g*.65+at.y*.7);
        gl_FragColor=vec4(haze,edge*density*plume*window*.77*(1.-smoothstep(.63,1.,at.y)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// Project on the actual die and neighboring steel to keep the shadow tight
// through the rapidly changing clearance, including on single-sample views.
export function createDieContactMaterial({ width, depth, distance, lateral }) {
  return new T.ShaderMaterial({
    name: 'Worldkit / die occlusion',
    transparent: true,
    depthWrite: false,
    uniforms: {
      load: { value: 0 },
      centre: { value: new T.Vector2(distance, lateral) },
      span: { value: new T.Vector2(depth / 2, width / 2) },
    },
    vertexShader: `
      attribute vec2 roadCoord;
      varying vec2 point;
      uniform vec2 centre;
      void main(){
        point=roadCoord-centre;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 point;
      uniform vec2 span;
      uniform float load;
      void main(){
        float rim=length(max(abs(point)-span,0.));
        float occlusion=exp(-rim*mix(.28,.71,load));
        gl_FragColor=vec4(.014,.008,.004,load*.82*occlusion);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
