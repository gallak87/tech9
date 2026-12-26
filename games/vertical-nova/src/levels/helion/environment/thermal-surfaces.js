import * as T from 'three';
import { HELION_ECLIPSE, sampleHelionFront } from '../thermal.js';
import { createThermalFootprint } from '@worldkit/environment/industrial';

const vertex = `varying vec2 thermalUv; void main(){thermalUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;

// Every flame row and ember samples the exact moving simulation footprint.
function surface(track, zone) {
  const rows = Math.max(2, Math.ceil((zone.end - zone.start) / 1.6));
  const columns =
    zone.kind === 'cooling' ? 14 : zone.kind === 'furnace' ? 9 : 6;
  const positions = new Float32Array((rows + 1) * (columns + 1) * 3);
  const uv = new Float32Array((rows + 1) * (columns + 1) * 2);
  const indices = [],
    frames = [];
  for (let i = 0; i <= rows; i++) {
    const s = T.MathUtils.lerp(zone.start, zone.end, i / rows);
    frames.push({ frame: track.sample(s), s });
    for (let j = 0; j <= columns; j++) {
      const index = i * (columns + 1) + j;
      uv[index * 2] = j / columns;
      uv[index * 2 + 1] = i / rows;
      if (i < rows && j < columns) {
        const a = index,
          b = a + columns + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute(
    'position',
    new T.BufferAttribute(positions, 3).setUsage(T.DynamicDrawUsage),
  );
  geometry.setAttribute('uv', new T.BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  const material = createThermalFootprint({
    span: zone.end - zone.start,
    cooling: zone.kind === 'cooling',
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = zone.label + ' / physical heat boundary';
  mesh.userData.aoExclude = true;
  geometry.boundingSphere = new T.Sphere().setFromPoints(
    frames.map(({ frame }) => frame.position),
  );
  geometry.boundingSphere.radius += track.width / 2 + 6;
  mesh.renderOrder = 4;
  const point = new T.Vector3();
  let stationary = false;
  function update(front, flow) {
    material.uniforms.flow.value = flow;
    material.uniforms.strength.value = front.strength;
    mesh.visible = front.strength > 0;
    if (!mesh.visible || stationary) return;
    stationary = zone.kind !== 'flare' && zone.kind !== 'eclipse';
    for (let i = 0; i <= rows; i++) {
      const { frame, s } = frames[i];
      const { min, max } = front.band(s);
      for (let j = 0; j <= columns; j++) {
        const u = j / columns;
        // Follow the bank closely enough for the film to clear the
        // raised ceramic cassettes without covering pickup markings.
        point
          .copy(frame.position)
          .addScaledVector(frame.right, T.MathUtils.lerp(min, max, u))
          .addScaledVector(frame.up, 0.095)
          .toArray(positions, (i * (columns + 1) + j) * 3);
      }
    }
    geometry.attributes.position.needsUpdate = true;
  }
  return {
    mesh,
    update,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
// Disconnected crossed tongues provide volume without a continuous fabric mesh.
function tongues(track, zone) {
  const rows = Math.ceil((zone.end - zone.start) / 6),
    columns = zone.kind === 'tooth' ? 3 : 7;
  const positions = new Float32Array(rows * columns * 2 * 5 * 3);
  const uv = new Float32Array(rows * columns * 2 * 5 * 2),
    indices = [],
    frames = [];
  const profile = [
    [-1, 0],
    [1, 0],
    [-0.58, 0.57],
    [0.38, 0.53],
    [-0.13, 1],
  ];
  for (let i = 0; i < rows; i++) {
    const s = T.MathUtils.lerp(zone.start + 1, zone.end - 1, (i + 0.5) / rows);
    for (let j = 0; j < columns; j++) {
      const shifted = T.MathUtils.clamp(
        s + Math.sin(i * 7.73 + j * 3.41) * 2.1,
        zone.start + 0.5,
        zone.end - 0.5,
      );
      frames.push({ frame: track.sample(shifted), s: shifted });
    }
    for (let j = 0; j < columns; j++)
      for (let side = 0; side < 2; side++) {
        const base = ((i * columns + j) * 2 + side) * 5;
        for (let k = 0; k < 5; k++) {
          uv[(base + k) * 2] = (profile[k][0] + 1) * 0.5;
          uv[(base + k) * 2 + 1] = profile[k][1];
        }
        indices.push(
          base,
          base + 1,
          base + 2,
          base + 1,
          base + 3,
          base + 2,
          base + 2,
          base + 3,
          base + 4,
        );
      }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute(
    'position',
    new T.BufferAttribute(positions, 3).setUsage(T.DynamicDrawUsage),
  );
  geometry.setAttribute('uv', new T.BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  const material = new T.ShaderMaterial({
    name: `Helion / ${zone.kind} separated plasma tongues`,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: { flow: { value: 0 }, strength: { value: 0 } },
    vertexShader: vertex,
    fragmentShader: `varying vec2 thermalUv;uniform float flow,strength;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
    void main(){vec2 p=thermalUv;float billow=noise(vec2(p.x*5.+sin(p.y*9.-flow)*.7,p.y*5.-flow*1.25));float thread=pow(.5+.5*sin(p.x*22.+billow*8.+p.y*3.),3.);float halfWidth=max(.04,mix(.5,.26,smoothstep(0.,.55,p.y))*(1.-smoothstep(.55,1.,p.y)));float edge=1.-smoothstep(.55,1.,abs(p.x-.5-sin(p.y*9.+flow)*.035)/halfWidth);float alpha=edge*smoothstep(.17,.6,billow)*(.48+thread*.4)*(1.-p.y*.5)*smoothstep(0.,.042,p.y)*smoothstep(0.,.10,1.-p.y)*strength;if(alpha<.035)discard;vec3 c=mix(vec3(.65,.009,.001),vec3(2.35,.53,.021),thread*.5+billow*.4+(1.-p.y)*.25);gl_FragColor=vec4(c,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = `${zone.label} / rising plasma`;
  geometry.boundingSphere = new T.Sphere().setFromPoints(
    frames.map(({ frame }) => frame.position),
  );
  geometry.boundingSphere.radius += track.width / 2 + 6;
  mesh.userData.aoExclude = true;
  mesh.renderOrder = 5;
  return {
    mesh,
    detail: true,
    update(front, phase) {
      mesh.visible = front.strength > 0;
      if (!mesh.visible) return;
      material.uniforms.flow.value = phase;
      material.uniforms.strength.value = front.strength;
      const point = new T.Vector3();
      for (let i = 0; i < rows; i++) {
        for (let j = 0; j < columns; j++) {
          const { frame, s } = frames[i * columns + j];
          const { min, max } = front.band(s);
          const seed = i * 7.73 + j * 3.41;
          const u = (j + 0.5 + 0.36 * Math.sin(seed)) / columns;
          const lateral = T.MathUtils.lerp(min, max, u);
          const width = Math.min(
            ((max - min) / columns) * 0.58,
            0.65 + 0.38 * (1 + Math.sin(seed * 1.9)),
          );
          const height =
            front.strength *
            T.MathUtils.smoothstep(max - min, 0, 4) *
            (0.55 +
              3.9 * (0.5 + 0.5 * Math.sin(seed * 1.7 + phase * 1.2)) ** 2);
          for (let side = 0; side < 2; side++)
            for (let k = 0; k < 5; k++) {
              const x = profile[k][0],
                y = profile[k][1];
              const sway = Math.sin(seed + phase * 0.6 + y * 2) * 0.32 * y;
              const px = T.MathUtils.clamp(
                lateral + (side === 0 ? x * width : sway) + sway,
                min,
                max,
              );
              point
                .copy(frame.position)
                .addScaledVector(frame.right, px)
                .addScaledVector(
                  frame.tangent,
                  side === 1 ? x * width : Math.sin(seed) * 0.4,
                )
                .addScaledVector(frame.up, 0.14 + y * height)
                .toArray(
                  positions,
                  (((i * columns + j) * 2 + side) * 5 + k) * 3,
                );
            }
        }
      }
      geometry.attributes.position.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
function embers(track, zone) {
  const count = 36,
    positions = new Float32Array(count * 3),
    frames = [];
  for (let i = 0; i < count; i++) {
    const s = T.MathUtils.lerp(zone.start + 1, zone.end - 1, (i + 0.5) / count);
    frames.push({ frame: track.sample(s), s });
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute(
    'position',
    new T.BufferAttribute(positions, 3).setUsage(T.DynamicDrawUsage),
  );
  const material = new T.PointsMaterial({
    color: '#ffae49',
    size: 0.2,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const mesh = new T.Points(geometry, material);
  mesh.name = `${zone.label} / contact embers`;
  geometry.boundingSphere = new T.Sphere().setFromPoints(
    frames.map(({ frame }) => frame.position),
  );
  geometry.boundingSphere.radius += track.width / 2 + 6;
  mesh.userData.aoExclude = true;
  return {
    mesh,
    detail: true,
    update(front, time, reducedMotion) {
      mesh.visible = front.strength > 0 && !reducedMotion;
      if (!mesh.visible) return;
      material.opacity = 0.72 * front.strength;
      const point = new T.Vector3();
      for (let i = 0; i < count; i++) {
        const { frame, s } = frames[i];
        const { min, max } = front.band(s);
        const u = (Math.sin(i * 17.3) * 43758.5) % 1;
        const phase = (((time * 0.31 + i * 0.618) % 1) + 1) % 1;
        point
          .copy(frame.position)
          .addScaledVector(frame.right, min + (max - min) * Math.abs(u))
          .addScaledVector(frame.up, min === max ? -1 : 0.2 + phase * 2.8)
          .toArray(positions, i * 3);
      }
      geometry.attributes.position.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
// The narrow white seam and paired turquoise darts identify the covered
// shoulder before the first fire tile. Ahead of the solar face, the same
// shadow continues upstream without heating the approach.
function cue(track, zone) {
  const width = track.width,
    half = width / 2;
  const { shelterEdge, warning, slant, pitch, opening } = HELION_ECLIPSE;
  const start = zone.warning ? zone.start - warning : zone.start;
  const rows = Math.ceil((zone.end - start) / 2),
    columns = Math.ceil(width / 4);
  const positions = [],
    uv = [],
    indices = [];
  const p = new T.Vector3();
  for (let i = 0; i <= rows; i++) {
    const s = T.MathUtils.lerp(start, zone.end, i / rows);
    const frame = track.sample(s);
    for (let j = 0; j <= columns; j++) {
      const x = (width * j) / columns - half;
      uv.push(x, s - zone.start);
      p.copy(frame.position)
        .addScaledVector(frame.right, x)
        .addScaledVector(frame.up, 0.07);
      positions.push(p.x, p.y, p.z);
      if (i < rows && j < columns) {
        const a = i * (columns + 1) + j,
          b = a + columns + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  const material = new T.ShaderMaterial({
    name: 'Helion / eclipse penumbra and cold lane guidance',
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: {
      eclipse: { value: zone.kind === 'eclipse' },
      travel: { value: 0 },
      pitch: { value: pitch },
      slant: { value: slant },
      edge: { value: shelterEdge },
      opening: { value: opening },
      warning: { value: warning },
    },
    vertexShader: vertex,
    fragmentShader: `varying vec2 thermalUv;
      uniform bool eclipse;
      uniform float travel,pitch,slant,edge,opening,warning;
      void main(){
        float x=thermalUv.x, s=thermalUv.y;
        float approach=smoothstep(-warning,-warning+54.,s);
        vec3 color=vec3(.003,.033,.057);
        float alpha=0.;
        float seam=abs(x-edge);
        float guide=1.-smoothstep(.13,.24+fwidth(x),seam);
        float centre=abs(x-edge+9.);
        float d=abs(mod(s+centre*1.12,28.)-14.);
        float arrows=(1.-smoothstep(.92,1.21+fwidth(s),abs(d-2.)))
          *(1.-smoothstep(3.2,3.6,centre));
        vec3 mint=vec3(.13,1.23,1.12);
        if(x<edge) {
          alpha=s<0.?.24:.34;
          guide=max(guide,arrows*.86);
        } else if(eclipse) {
          float lag=mod(s-slant*x-travel+pitch*.5,pitch)-pitch*.5;
          float into=opening*.5-abs(lag);
          if(into>=0.){
            alpha=.74;
            guide=max(guide,1.-smoothstep(1.3,3.8+fwidth(s),into));
          }
        }
        color=mix(color,mint,guide);
        alpha=mix(alpha,.94,guide)*approach;
        if(alpha<.01)discard;
        gl_FragColor=vec4(color,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = zone.label + ' / shadow and refuge';
  mesh.userData.aoExclude = true;
  mesh.renderOrder = 3;
  return {
    mesh,
    update(front) {
      material.uniforms.travel.value = front.travel ?? 0;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

export function createThermalSurfaces(track) {
  const group = new T.Group();
  group.name = 'Helion / explicit cooling and heat boundaries';
  const runs = [];
  function add(zone) {
    const parts = [surface(track, zone)];
    if (zone.kind !== 'cooling') {
      parts.push(tongues(track, zone), embers(track, zone));
      if (zone.kind !== 'tooth') parts.push(cue(track, zone));
    }
    runs.push({ zone, parts });
    group.add(...parts.map((part) => part.mesh));
  }
  for (const zone of track.thermalZones ?? []) {
    if (zone.kind === 'shelter') continue;
    add(zone);
    for (const [start, end] of zone.furnaces ?? [])
      add({ kind: 'tooth', label: 'Solar furnace ' + start, start, end });
  }
  let disposed = false;
  function update({ time = 0, state, mode, settings = {} }) {
    const clock = state?.time ?? time;
    const flow = settings.reducedMotion ? 0 : clock;
    const here =
      state && mode === 'racing' ? state.distance % track.length : null;
    for (const { zone, parts } of runs) {
      // The emissive footprint always remains. Save moving detail for nearby runs.
      const delta = Math.abs(here - (zone.start + zone.end) / 2);
      const far = here != null && Math.min(delta, track.length - delta) > 1450;
      const front = sampleHelionFront(zone, clock, track.width);
      for (const part of parts) {
        if (far && part.detail) part.mesh.visible = false;
        else part.update(front, flow, settings.reducedMotion);
      }
    }
  }
  update({});
  return {
    group,
    update,
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const { parts } of runs) parts.forEach((part) => part.dispose());
      group.clear();
    },
  };
}
