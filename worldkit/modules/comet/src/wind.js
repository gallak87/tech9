import * as T from 'three';
import { cometVariation as variation } from './variation.js';

// Solar wind carries flecks off the illuminated faces into the ion tail.
// Each strand is one world-space streak, fading before it re-enters.
// Origin is the centre of the source rectangle in the world YZ plane.
// Borrow the clock uniform so separate gas and dust layers stay in phase.
export function createSolarWind({
  clock,
  origin: [sourceX, sourceY, sourceZ],
  length,
  width,
  height,
  count,
}) {
  const bottom = sourceY - height / 2;
  const back = sourceZ - width / 2;
  const positions = [],
    colour = [];
  for (let i = 0; i < count; i++) {
    const k = 5 * i;
    const phase = variation(k);
    const y = variation(k + 1) * height + bottom;
    const z = variation(k + 2) * width + back;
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
    uniforms: { clock, sourceX: { value: sourceX }, span: { value: length } },
    vertexShader: `
      attribute vec3 stream;
      uniform float clock, sourceX, span;
      varying float opacity;
      void main(){
        float age=fract(position.x+clock*stream.x);
        float run=age*span+stream.z*stream.x*265.;
        vec3 p=vec3(sourceX-run,position.y+run*.085,position.z+run*.21);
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
  flow.name = 'Comet / solar wind';
  flow.frustumCulled = false;
  let disposed = false;
  return {
    flow,
    dispose() {
      if (disposed) return;
      disposed = true;
      geo.dispose();
      shader.dispose();
    },
  };
}
