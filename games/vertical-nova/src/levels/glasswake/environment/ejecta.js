import * as T from 'three';
import { cometVariation as variation } from '@worldkit/environment/comet';
import { vents } from '../vents.js';
import { wind } from './wind.js';

// Ribbon meshes in road coordinates, with time only advecting the gas. The
// complete lane on the circuit remains fixed when particles are reduced.
export function createEjecta(
  track,
  stone,
  { vents: sites = vents, wind: windOptions } = {},
) {
  const group = new T.Group();
  const clock = { value: 0 };
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    blending: T.AdditiveBlending,
    uniforms: { clock, stone: { value: stone } },
    vertexShader: `
      varying vec2 v;varying float gas;
      attribute float vent;
      void main(){
        v=uv;gas=vent;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform sampler2D stone;uniform float clock;
      varying vec2 v;varying float gas;
      void main(){
        vec2 flow=vec2(v.x*.44,(v.y-clock*.36)*.33);
        vec4 n=texture2D(stone,flow);
        vec4 s=texture2D(stone,flow*vec2(3.,1.2)+.05*n.gb+vec2(0.,clock*-.047));
        float k=pow(max(0.,4.*v.x*(1.-v.x)),2.)*smoothstep(0.,.065,v.y)*(1.-smoothstep(.54,1.,v.y));
        float plume=.28*n.r+.6*s.r+.19*s.b;
        float streak=pow(max(0.,n.a),8.)*n.r+.65*smoothstep(.59,.82,s.a);
        gl_FragColor=vec4(mix(vec3(.04,.78,1.),vec3(.45,.82,1.),gas),
          k*mix(.28*plume+.54*streak,.103*plume+.086*streak,gas));
        #include <colorspace_fragment>
      }`,
  });
  const points = [],
    uv = [],
    type = [],
    indices = [];
  function sheet(count, vent, edge) {
    const first = points.length / 3;
    for (let i = 0; i <= count; i++) {
      for (let j = 0; j < 2; j++) {
        points.push(...edge(i / count, j).toArray());
        uv.push(j, i / count);
        type.push(vent);
      }
      const k = first + 2 * i;
      if (i < count) indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
    }
  }
  for (const { start, end, side, min, max } of track.currents ?? []) {
    for (let h = 0; h < 4; h++)
      sheet(90, 0, (t, j) => {
        const f = track.sample(start + (end - start) * t);
        const lateral =
          h === 0 ? (j ? min : max) : side * (16 + h * 2.7 + j * 1.6);
        return f.position
          .clone()
          .addScaledVector(f.right, lateral)
          .addScaledVector(
            f.up,
            0.48 +
              (h === 0
                ? 0
                : j * (1.2 + h * 0.66) + 0.45 * Math.sin(t * 13 + h)),
          );
      });
  }
  for (const { s, side, height } of sites) {
    const f = track.sample(s);
    const origin = f.position.clone().addScaledVector(f.right, side * 255);
    origin.y -= 152;
    for (let i = 0; i < 5; i++) {
      const a = i * 2.399;
      const x = variation(s + i) - 0.5;
      sheet(18, 1, (t, j) => {
        const p = origin.clone();
        const w = (j - 0.5) * (67 + t * 337) * (0.6 + variation(i + s));
        p.y += height * t;
        p.x += w * Math.sin(a) + x * 236 * t - t * t * 476;
        p.z += w * Math.cos(a) + x * 65 * t + 77 * t * t;
        return p;
      });
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('vent', new T.Float32BufferAttribute(type, 1));
  geometry.setIndex(indices);
  const ribbons = new T.Mesh(geometry, material);
  ribbons.name = 'Glasswake / sublimation jets and current streamers';
  ribbons.userData.aoExclude = true;
  const grains = wind(clock, windOptions);
  group.add(ribbons, grains.flow);
  return {
    group,
    update(t) {
      clock.value = t;
    },
    dispose() {
      grains.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
