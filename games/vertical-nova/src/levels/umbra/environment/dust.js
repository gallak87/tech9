import * as T from 'three';
import { seededRandom } from '../../../track/geometry.js';
import { tidalResponse, airborneGravity } from '../track/forces.js';

// A grain picks up speed towards the loaded edge. Each head and taper use the
// actual force in the local road frame, including the null through the roll.
export function createTidalDust(track) {
  const random = seededRandom(71623);
  const points = [],
    paths = [],
    phase = [],
    corners = [],
    indices = [];
  for (const zone of [...track.tidalZones, ...track.jumps]) {
    const start = zone.takeoff ?? zone.start;
    const end = zone.landingStart ?? zone.end;
    const flight = zone.takeoff !== undefined;
    for (let s = start; s < end; s += 1.3 + random() * 2) {
      if (!flight && track.isGap(s)) continue;
      const frame = track.sample(s);
      const over = !flight && random() < 0.32;
      const offset = over
        ? 0
        : (random() > 0.5 ? 1 : -1) * (track.width / 2 + 16 + random() * 15);
      const pull = flight
        ? airborneGravity({ jump: zone, position: frame.position }).dot(
            frame.right,
          )
        : tidalResponse(track, s, offset).lateralAcceleration;
      if (Math.abs(pull) < 0.8) continue;
      const path = frame.right
        .clone()
        .multiplyScalar(Math.sign(pull) * (over ? 41 : 24));
      const mid = frame.position
        .clone()
        .addScaledVector(frame.right, offset)
        .addScaledVector(
          frame.up,
          over ? 0.35 + random() * 0.8 : 2 + random() * 21,
        );
      const i = points.length / 3;
      const seed = random();
      const strength = Math.min(1, Math.abs(pull) / 18);
      for (const [u, v] of [
        [0, -1],
        [1, -1],
        [1, 1],
        [0, 1],
      ]) {
        points.push(...mid.toArray());
        paths.push(...path.toArray());
        phase.push(seed, strength, over ? 0.55 : 1);
        corners.push(u, v);
      }
      indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
  }
  const geometry = new T.BufferGeometry();
  for (const [name, data] of Object.entries({
    position: points,
    path: paths,
    phase,
    uv: corners,
  }))
    geometry.setAttribute(
      name,
      new T.Float32BufferAttribute(data, name === 'uv' ? 2 : 3),
    );
  geometry.setIndex(indices);
  const material = new T.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    depthWrite: false,
    transparent: true,
    side: T.DoubleSide,
    forceSinglePass: true,
    blending: T.AdditiveBlending,
    vertexShader: `
      attribute vec3 path,phase;
      uniform float time;
      varying float intensity;
      varying vec2 coord;
      void main(){
        float t=fract(phase.x+time*(.38+.48*phase.y));
        float travel=t*(.52+.48*t);
        float lengthRatio=(.021+.13*phase.y)*(.32+travel)*(.68+.4*phase.x);
        vec4 p=modelViewMatrix*vec4(position+path*(travel-.5+(uv.x-1.)*lengthRatio),1.);
        // Give each grain an accelerating, slightly curved trail.
        p.xy+=vec2(.28,.34)*sin(phase.x*27.0+travel*2.0+uv.x*.42);
        vec2 d=(modelViewMatrix*vec4(path,0.)).xy;
        p.xy+=vec2(-d.y,d.x)/max(length(d),.001)*uv.y*(.019+.063*uv.x)*phase.z;
        gl_Position=projectionMatrix*p;
        intensity=phase.y*phase.z*smoothstep(.0,.2,t)*(1.-smoothstep(.82,1.,t))*
          (1.-smoothstep(180.,360.,-p.z));
        coord=uv;
      }`,
    fragmentShader: `
      varying float intensity;
      varying vec2 coord;
      void main(){
        // Subpixel trails can interpolate just outside the quad. A negative
        // base raised to 1.5 poisons the bloom chain even at zero intensity.
        float head=clamp(coord.x,0.,1.);
        float spark=head*sqrt(head)*max(0.,1.-coord.y*coord.y);
        gl_FragColor=vec4(3.2,1.52,.46,clamp(intensity,0.,1.)*spark);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Umbra / dust drawn across the tide';
  return {
    mesh,
    update(time, reduced) {
      material.uniforms.time.value = reduced ? 0 : time;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
