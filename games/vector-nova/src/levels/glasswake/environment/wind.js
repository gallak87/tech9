import * as T from 'three';
import { variation } from './nucleus.js';

// Solar wind carries flecks off the illuminated faces into the ion tail.
// Each strand is one world-space streak, fading before it re-enters.
export function wind(clock) {
  const positions = [],
    colour = [];
  for (let i = 0; i < 5300; i++) {
    const k = 5 * i;
    const phase = variation(k);
    const y = variation(k + 1) * 1930 - 410;
    const z = variation(k + 2) * 2600 - 1050;
    const speed = 0.021 + variation(k + 3) * 0.029;
    const brightness = 0.08 + variation(k + 4) ** 4 * 0.56;
    for (let end = 0; end < 2; end++) {
      positions.push(phase, y, z);
      colour.push(speed, brightness, end);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('stream', new T.Float32BufferAttribute(colour, 3));
  const shader = new T.ShaderMaterial({
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    uniforms: { clock },
    vertexShader: `
      attribute vec3 stream;
      uniform float clock;
      varying float opacity;
      void main(){
        float age=fract(position.x+clock*stream.x);
        float run=age*5200.+stream.z*stream.x*265.;
        vec3 p=vec3(3610.-run,position.y+run*.085,position.z+run*.21);
        float d=length(p-cameraPosition);
        opacity=stream.y*(1.-stream.z)*smoothstep(.0,.1,age)*(1.-smoothstep(.86,1.,age))
            *smoothstep(56.,180.,d)*(1.-smoothstep(1050.,2300.,d));
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying float opacity;
      void main(){gl_FragColor=vec4(.62,.83,1.,opacity);}
    `,
  });
  const flow = new T.LineSegments(geo, shader);
  flow.name = 'Glasswake / solar wind';
  flow.frustumCulled = false;
  return {
    flow,
    dispose() {
      geo.dispose();
      shader.dispose();
    },
  };
}
