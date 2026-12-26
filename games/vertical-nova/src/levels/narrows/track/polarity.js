import * as T from 'three';
import { RACE_FIELD_SIZE } from '../../../race/roster.js';

// A single indexed batch for the two pairs of coils, two shock fronts and
// the short fan of sparks. X runs along a ribbon, Y across it, Z identifies
// the strand. The vertex shader bends them in each ship's local frame.
function ribbons() {
  const vertices = [],
    indices = [];
  function strip(id, segments) {
    for (let i = 0; i <= segments; i++) {
      const j = vertices.length / 3;
      vertices.push(i / segments, -1, id, i / segments, 1, id);
      if (i) indices.push(j - 2, j - 1, j, j, j - 1, j + 1);
    }
  }
  for (let i = 0; i < 4; i++) strip(i, 48);
  for (let i = 4; i < 6; i++) strip(i, 96);
  for (let i = 6; i < 50; i++) strip(i, 1);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  return geo;
}

const vertexShader = /* glsl */ `
  attribute vec4 signalData;
  uniform bool quiet;
  uniform bool low;
  uniform bool cockpit;
  varying vec3 tint;
  varying float power;
  varying float edge;
  void main(){
    float u=position.x, strand=position.z;
    edge=position.y;
    float roll=signalData.x, age=signalData.y;
    float side=mod(strand,2.)*2.-1.;
    bool highDeck=signalData.z>0.;
    tint=highDeck?vec3(1.,.016,.29):vec3(.014,1.,.63);
    bool shock=signalData.z<0.;
    if(shock)tint=vec3(1.,.275,.022);
    float direction=highDeck?1.:-1.;
    float turn=6.2831853;
    vec3 p;
    if(strand<4.){
      // Two open arcs wrap aft from the wing tips. Leave the windscreen
      // clear as the bow turns through the opposite road's colour.
      float coil=step(2.,strand);
      float spin=quiet?0.:direction*(roll-.5)*1.6;
      float a=(u-.5)*2.5+spin+coil*.34;
      float sweep=sin(3.14159*u);
      float radius=3.55+coil*.78+edge*(.37+.16*sweep);
      if(!quiet) radius+=1.55*sin(roll*3.14159);
      bool visor=cockpit&&signalData.w==1.;
      p=vec3(side*cos(a)*radius,sin(a)*radius*.86,7.8-u*12.+coil*.84);
      if(shock){
        // Fractured current peels off the wing tips and trails aft.
        float jitter=quiet?0.:fract(sin((strand+1.)*27.3+u*312.)*431.)-.5;
        p=vec3(side*(2.65+.86*coil+jitter+.44*sin(18.*u)),
               .65+jitter*1.3+sin(u*9.+coil)*.5,4.-u*11.-age*12.);
      }
      if(visor) {
        p.z+=7.;
        p.y=p.y*.62+1.;
      }
      float front=quiet?.45:fract(roll*1.8+coil*.22);
      power=sweep*(1.-coil*.48)*(.52+1.75*exp(-abs(u-front)*11.));
      power*=smoothstep(0.,.12,roll)*(1.-smoothstep(.88,1.,roll));
      if(shock)power=sweep*(1.-smoothstep(0.,.34,age))*(1.6-coil);
      if(quiet||low)power*=1.-coil;
    }else if(strand<6.){
      float echo=strand-4.;
      float t=clamp((age-echo*.045)/.32,0.,1.);
      float a=u*turn;
      float radius=quiet?5.:2.+13.*(1.-(1.-t)*(1.-t));
      radius+=edge*(.58+.7*t);
      p=vec3(cos(a)*radius,-.44+.1*echo,sin(a)*radius+1.6);
      power=(1.-t)*(1.-t)*mix(3.,1.25,echo)*step(.001,t);
      if(quiet) power*=smoothstep(0.,.14,t);
      if(quiet||low)power*=1.-echo;
      if(shock)power=0.;
    }else{
      float seed=fract(strand*.618034);
      float t=clamp(age*(2.7+seed*1.6),0.,1.);
      float a=fract(strand*.347)*turn;
      vec2 ray=vec2(cos(a),sin(a));
      float r=2.+(t*.8+.16*u)*(4.+seed*10.);
      vec2 point=ray*r+vec2(-ray.y,ray.x)*edge*(.05+.1*u);
      p=vec3(point.x,.03+t*(1.-t)*(2.+seed*6.),point.y-9.*t);
      power=(age>0.&&!quiet&&!low)?(1.-t)*u*3.:0.;
    }
    power*=signalData.w*(quiet?.28:1.);
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
  }
`;
const fragmentShader = /* glsl */ `
  varying vec3 tint;
  varying float power;
  varying float edge;
  void main(){
    float core=exp(-abs(edge)*11.);
    float halo=1.-smoothstep(0.,1.,abs(edge));
    gl_FragColor=vec4((tint*(.8*halo+3.6*core)+vec3(.91*core))*power,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createPolarityField() {
  const geometry = ribbons();
  const data = new T.InstancedBufferAttribute(
    new Float32Array(RACE_FIELD_SIZE * 4),
    4,
  );
  geometry.setAttribute('signalData', data);
  const uniforms = {
    quiet: { value: false },
    low: { value: false },
    cockpit: { value: false },
  };
  const material = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    side: T.DoubleSide,
    transparent: true,
    forceSinglePass: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const mesh = new T.InstancedMesh(geometry, material, RACE_FIELD_SIZE);
  mesh.name = 'Narrows / magnetic capture';
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.visible = false;
  const matrix = new T.Matrix4(),
    scale = new T.Vector3(1, 1, 1);
  function add({ motion, ship, state }, intensity) {
    const polarity = motion?.polarity;
    if (!polarity || !ship?.group || mesh.count >= RACE_FIELD_SIZE) return;
    const { shift, lockedAt, arcAt, upper } = polarity;
    const shock =
      !shift && arcAt != null && (lockedAt == null || arcAt > lockedAt);
    const start = shock ? arcAt : lockedAt;
    const age = start == null || shift ? -1 : state.time - start;
    if (!shift && (age < 0 || age >= 0.37)) return;
    const i = mesh.count++;
    data.setXYZW(
      i,
      shift ? shift.elapsed / shift.duration : 1,
      age,
      shock ? -1 : Number(shift?.upper ?? upper),
      intensity,
    );
    mesh.setMatrixAt(
      i,
      matrix.compose(ship.group.position, ship.group.quaternion, scale),
    );
  }
  return {
    mesh,
    update(frame) {
      mesh.count = 0;
      mesh.visible = false;
      if (frame.reviewing || !['racing', 'paused'].includes(frame.mode)) return;
      uniforms.quiet.value = !!frame.settings?.reducedMotion;
      uniforms.low.value = frame.settings?.quality === 'low';
      uniforms.cockpit.value = !!frame.cockpit;
      add(frame, 1);
      for (const rival of frame.rivals ?? []) add(rival, 0.46);
      if (!mesh.count) return;
      data.needsUpdate = mesh.instanceMatrix.needsUpdate = true;
      mesh.visible = true;
    },
    dispose() {
      mesh.dispose();
      material.dispose();
      geometry.dispose();
    },
  };
}
