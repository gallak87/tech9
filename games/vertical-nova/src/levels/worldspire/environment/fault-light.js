import {
  BufferGeometry,
  Float32BufferAttribute,
  Points,
  ShaderMaterial,
  Vector3,
  AdditiveBlending,
} from 'three';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';
import { createAmbientClock } from '../../../presentation/ambient-clock.js';
import { mineralLayout } from './mineral-layout.js';

// Intermittent copper and turquoise inclusions in the outer shell. Inside
// the shaft a much larger amber vein splits at changes in the wall profile.
export function addFaultLight(material, blades) {
  appendShaderPatch(material, '/worldspire-fault-' + blades, (shader) => {
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      vec3 stoneP=mineralWorld;
      float chamber=smoothstep(4850.,5650.,stoneP.y)*(1.-smoothstep(7380.,7960.,stoneP.y));
      float warmth=chamber*(1.-smoothstep(580.,1020.,length(stoneP.xz)));
      float grainBias=(mineralMass-.044)*4.;
      float strike=dot(stoneP,vec3(.032,.004,.027))+strain*1.82+face*1.8+grainBias;
      float seamPhase=sin(.83*strike+face*3.15);
      strike+=seamPhase*.74;
      float crack=abs(sin(strike));
      float fork=smoothstep(.22,.78,strain);
      float branch=abs(sin(strike+fork*(face-.33)*2.65));
      float aa=clamp(fwidth(strike),.01,.21);
      float width=.037+.18*fork*fork+.041*seamPhase;
      float ribbon=1.-smoothstep(width*.22,width+aa,crack);
      ribbon=max(ribbon,(1.-smoothstep(.006,.064+aa,branch))*fork*.64);
      ribbon*=smoothstep(.37,.71,face)*smoothstep(.14,.47,strain-grainBias*.28)*(.69+.31*seamPhase);
      float glint=(1.-smoothstep(.02,.37,crack))*smoothstep(.13,.51,face);
      vec3 copper=vec3(.94,.26,.061);
      vec3 jade=vec3(.034,.32,.31);
      vec3 ore=mix(jade,copper,smoothstep(.2,.76,oxide+warmth));
      float oreRadiance=mix(.072,1.33,warmth);
      float exposedVein=${blades ? 'smoothstep(.14,.76,vColor.g)*.68' : '0.'};
      totalEmissiveRadiance+=ore*oreRadiance*(ribbon+glint*.12+exposedVein)*(.4+strain*.8);
      diffuseColor.rgb*=mix(vec3(.68,.74,.91),vec3(.91,.79,.76),strain);
      `,
    );
  });
}

// A set of narrow particle streams falls from the two inner fault lines.
// The small grains pick up amber light, thinning out before the track bends.
export function shaftDust(track) {
  const layout = mineralLayout(track);
  const points = [],
    seed = [];
  let n = 147;
  const rand = () => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0;
    return n / 4294967296;
  };
  for (const seat of layout.anchors) {
    if (seat.distance < layout.shaft.start || seat.distance > 12990) continue;
    const p = new Vector3(...seat.center).addScaledVector(
      new Vector3(...seat.normal),
      24,
    );
    for (let i = 0; i < 520; i++) {
      points.push(
        p.x + (rand() - 0.5) * 32,
        p.y + 65,
        p.z + (rand() - 0.5) * 31,
      );
      seed.push(rand(), rand());
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setAttribute('particle', new Float32BufferAttribute(seed, 2));
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += 540;
  const clock = createAmbientClock();
  const phase = { value: 0 };
  const dust = new Points(
    geometry,
    new ShaderMaterial({
      name: 'Worldspire / the falling silt',
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      uniforms: { phase },
      vertexShader: `
      attribute vec2 particle;
      uniform float phase;
      varying float strength;
      void main(){
        float h=fract(particle.x+phase*(.125+particle.y*.064));
        vec3 p=position;
        p.y-=460.*h;
        p.xz+=vec2(sin(h*3.+particle.x),cos(h*4.+particle.y))*h*28.;
        vec4 cam=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*cam;
        strength=smoothstep(0.,.13,h)*(1.-smoothstep(.36,1.,h))*smoothstep(16.,54.,-cam.z)*(1.-smoothstep(400.,900.,-cam.z));
        gl_PointSize=clamp((350.+particle.y*460.)/max(12.,-cam.z),1.,9.);
      }`,
      fragmentShader: `
      varying float strength;
      void main(){
        vec2 uv=gl_PointCoord-.5;
        float alpha=1.-smoothstep(.01,.25,dot(uv,uv));
        gl_FragColor=vec4(1.,.47,.16,.56*strength*alpha);
      }`,
    }),
  );
  dust.name = 'Worldspire / amber silt';
  return {
    dust,
    update(frame) {
      phase.value = clock(frame);
      dust.visible = !frame.settings?.reducedMotion;
    },
  };
}
