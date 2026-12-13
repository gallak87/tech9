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

// Unit strip, origin at the flue. The spine rises in local Y and drifts
// downwind along -X. Only the cross section turns towards the viewer, so
// banking the camera never rolls the column away from its source.
export function createStackVapourMaterial(noise) {
  return new T.ShaderMaterial({
    name: 'Worldkit / condensed stack vapour',
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: { cloud: { value: noise }, time: { value: 0 } },
    vertexShader: `
      varying vec2 at;
      void main(){
        at=uv;
        vec3 spine=(modelMatrix*vec4(-.52*uv.y*uv.y,uv.y,0.,1.)).xyz;
        vec3 eye=cameraPosition-spine;
        vec3 across=vec3(eye.z,0.,-eye.x);
        across*=inversesqrt(max(.001,dot(across,across)));
        spine+=across*(uv.x-.5)*length(modelMatrix[0].xyz);
        gl_Position=projectionMatrix*viewMatrix*vec4(spine,1.);
      }`,
    fragmentShader: `
      varying vec2 at;
      uniform float time;
      uniform sampler2D cloud;
      void main(){
        float y=at.y;
        vec2 flow=vec2(at.x,y*1.35-time*.077);
        vec3 broad=texture2D(cloud,flow*.65).rgb;
        vec3 curl=texture2D(cloud,flow+vec2(.08*broad.r,-time*.025)).rgb;
        float radius=.115+.32*y;
        float x=abs(at.x-.5+(.03+.17*y)*(broad.r-.5));
        float edge=1.-smoothstep(.15*radius,radius,x);
        float vapour=smoothstep(.22,.71,dot(curl,vec3(.51,.29,.2))+.18*(broad.r-.5));
        float alpha=edge*(.35+.65*vapour)*smoothstep(0.,.09,y)*(1.-smoothstep(.18,.97,y));
        gl_FragColor=vec4(mix(vec3(.69,.78,.94),vec3(1.65,1.49,1.2),broad.g),.62*alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
