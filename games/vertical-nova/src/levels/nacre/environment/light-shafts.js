import * as T from 'three';
import { groundFrame } from '../../../environment/placement.js';
import { seededRandom } from './geometry.js';

// Sparse shafts below breaks in the storm. The long axis is physical and
// shared with the caustic projection. Only the cross-section faces the eye.
// One depth-tested batch, no depth texture, camera pass or local lights.
function shafts(track) {
  const random = seededRandom(31570);
  const fields = [];
  const stations = [4320];
  for (
    let s = track.surfaceCrossings[0] + 35;
    s < track.surfaceCrossings[1];
    s += 78 + random() * 100
  )
    stations.push(s);
  for (const s of stations) {
    const frame = groundFrame(track, s);
    const origin = frame.position
      .clone()
      .addScaledVector(frame.right, s === 4320 ? -65 : (random() - 0.5) * 138);
    for (let i = 0; i < 5; i++) {
      const phase = random() * 21;
      const width = i ? 4 + random() * 12 : 58;
      const center = origin
        .clone()
        .addScaledVector(frame.right, i ? (random() - 0.5) * 64 : 0);
      fields.push({ center, phase, width });
    }
  }
  return fields;
}

// Project these same light cones on the surface triangles once. A normalized
// byte per vertex carries the static footprint, animated refraction is shared
// with the reef shader. No extra lights, camera or per-frame spatial query.
export function deckExposure(track) {
  const lights = shafts(track);
  return ({ x, y, z }) => {
    if (y >= 0) return 0;
    let sum = 0;
    for (const { center, width } of lights) {
      const dy = y - center.y;
      const dx = x - center.x - dy * 0.38;
      const dz = z - center.z + dy * 0.26;
      const radius = width * (0.75 - (0.74 * y) / 212);
      const d = (dx * dx + dz * dz) / (radius * radius);
      if (d < 1) sum += (1 - d) * (1 - d) * (width > 50 ? 0.75 : 0.46);
    }
    return Math.round(Math.min(1, sum) * 255);
  };
}

export function createTrenchLight(track, time) {
  const positions = [],
    beam = [],
    indices = [];
  for (const { center, phase, width } of shafts(track)) {
    const base = positions.length / 3;
    for (const depth of [0, 1]) {
      const y = -depth * 212;
      for (const side of [-1, 1]) {
        positions.push(
          center.x + (y - center.y) * 0.38,
          y,
          center.z - (y - center.y) * 0.26,
        );
        beam.push(side, depth, phase, width);
      }
    }
    indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('beam', new T.Float32BufferAttribute(beam, 4));
  geometry.setIndex(indices);
  const material = new T.ShaderMaterial({
    transparent: true,
    forceSinglePass: true,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    depthWrite: false,
    uniforms: { time, immersion: { value: 0 } },
    vertexShader: `
      attribute vec4 beam;
      varying vec4 vShaft;
      void main(){
        vec3 ray=vec3(.38,1.,-.26);
        vec3 facing=cross(cameraPosition-position,ray);
        vec3 axis=facing*inversesqrt(max(1.e-5,dot(facing,facing)));
        vec3 world=position+axis*beam.x*beam.w*(.75+.74*beam.y);
        vec4 eye=modelViewMatrix*vec4(world,1.);
        vShaft=vec4(beam.xyz,-eye.z);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      varying vec4 vShaft;
      uniform float time;
      uniform float immersion;
      void main(){
        float x=vShaft.x,h=vShaft.y,t=vShaft.z+time*.19;
        float veil=smoothstep(16.,65.,vShaft.w)*(1.-smoothstep(185.,435.,vShaft.w));
        float falloff=(1.-smoothstep(.14,1.,h))*smoothstep(.0,.18,h);
        float fan=1.-smoothstep(.0,1.,abs(x));
        float bands=.74+.16*sin(x*13.+t)+.10*sin(x*29.-t*.77+sin(h*4.));
        gl_FragColor=vec4(vec3(.25,.74,1.),immersion*veil*falloff*fan*bands*.09);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Nacre / refracted light in the trench';
  mesh.userData.aoExclude = true;
  mesh.userData.reflectionExclude = true;
  // Draw after the depth-writing transparent ocean or the ceiling can
  // overpaint the upper half of a shaft in front of it.
  mesh.renderOrder = 3;
  mesh.visible = false;
  return mesh;
}
