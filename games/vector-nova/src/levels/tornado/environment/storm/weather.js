import * as T from 'three';

// A rear storm front and another across the eastern horizon. The curtains
// occupy world space so that a driver looking through the turn sees parallax.
const storms = [
  { x: -1430, z: -1840, dx: 1850, dz: -1230 },
  { x: 5140, z: 2170, dx: -500, dz: 1790 },
  { x: -1800, z: 2260, dx: -540, dz: -1280 },
];

function curtains(field, seconds, charge) {
  const points = [],
    uv = [],
    bank = [];
  for (const [i, { x, z, dx, dz }] of storms.entries()) {
    for (const [a, b] of [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 0],
      [1, 1],
      [-1, 1],
    ]) {
      points.push(x + a * dx, -130 + 1680 * b, z + a * dz);
      uv.push((a + 1) * 0.5, b);
      bank.push(i);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('bank', new T.Float32BufferAttribute(bank, 1));
  const material = new T.ShaderMaterial({
    name: 'Tornado Alley / trailing sheets of rain',
    side: T.DoubleSide,
    forceSinglePass: true,
    transparent: true,
    depthWrite: false,
    uniforms: { seconds, field, charge },
    vertexShader: `
      attribute float bank;
      uniform vec3 charge;
      varying float haze,seed;
      varying vec2 st;
      void main(){
        seed=bank;
        haze=charge[int(bank)];
        st=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      uniform highp sampler3D field;
      uniform float seconds;
      varying vec2 st;
      varying float haze,seed;
      void main(){
        vec3 p=vec3(st.x-st.y*.071,st.y+seconds*.021,seed*.348);
        float ridges=texture(field,p*vec3(1.84,.36,1.)).r;
        float rain=texture(field,p*vec3(10.,.67,1.)+ridges*.036).r;
        float veil=texture(field,p*vec3(120.,1.,1.)).r;
        float mass=clamp(ridges*.66+rain*.26+veil*.15-.16,.0,1.);
        float outward=smoothstep(.0,.24,min(st.x,1.-st.x));
        float fade=1.-smoothstep(.39,1.,st.y);
        float glow=exp(-length((st-vec2(.5,.56))*vec2(15.,4.7)))*haze;
        vec3 shade=mix(vec3(.066,.086,.088),vec3(.165,.20,.215),rain);
        shade+=vec3(.43,.68,.98)*glow;
        gl_FragColor=vec4(shade,outward*fade*min(.78,mass*.35+glow*.66));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Tornado Alley / storm curtains';
  mesh.renderOrder = -4;
  return mesh;
}

// Midpoint displacement over tilted channels, with smaller descending forks.
// The expanded strip normal stays transverse even through an inverted view.
function discharge(rand, charge) {
  const points = [],
    sides = [],
    data = [];
  function trace(a, b, depth, strength, bank) {
    if (depth > 0) {
      const jitter = a.distanceTo(b) * 0.23;
      const mid = a.clone().lerp(b, 0.5);
      mid.x += (rand() - 0.5) * 2 * jitter;
      mid.z += (rand() - 0.5) * 2 * jitter;
      mid.y += (rand() - 0.5) * jitter;
      trace(a, mid, depth - 1, strength, bank);
      trace(mid, b, depth - 1, strength, bank);
      if (
        (depth === 5 || depth === 3 || depth === 6) &&
        strength > 0.23 &&
        rand() < 0.61
      ) {
        const sign = rand() < 0.5 ? -1 : 1;
        const end = mid
          .clone()
          .add(
            new T.Vector3(
              sign * jitter * 3.1,
              -jitter * (0.8 + rand() * 2),
              jitter * (rand() - 0.5) * 4,
            ),
          );
        trace(mid, end, depth - 1, strength * 0.37, bank);
      }
      return;
    }
    const side = b.clone().sub(a).normalize();
    for (const [p, k] of [
      [a, 1],
      [a, -1],
      [b, 1],
      [b, 1],
      [a, -1],
      [b, -1],
    ]) {
      points.push(p.x, p.y, p.z);
      sides.push(side.x, side.y, side.z);
      data.push(k, strength, bank);
    }
  }
  for (const [i, { x, z }] of storms.entries()) {
    trace(new T.Vector3(x, 995, z), new T.Vector3(x + 57, 10, z - 72), 7, 1, i);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setAttribute('along', new T.Float32BufferAttribute(sides, 3));
  g.setAttribute('energy', new T.Float32BufferAttribute(data, 3));
  const m = new T.ShaderMaterial({
    name: 'Tornado Alley / lightning channels and corona',
    depthWrite: false,
    transparent: true,
    side: T.DoubleSide,
    forceSinglePass: true,
    blending: T.AdditiveBlending,
    uniforms: { charge },
    vertexShader: `
      attribute vec3 along,energy;
      uniform vec3 charge;
      varying float lateral,light;
      void main(){
        lateral=energy.x;
        light=charge[int(energy.z)]*energy.y;
        vec3 transverse=normalize(cross(cameraPosition-position,along));
        vec3 p=position+transverse*energy.x*18.*sqrt(energy.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader: `
      varying float lateral,light;
      void main(){
        float x=abs(lateral);
        float pixel=max(.06,fwidth(lateral));
        float glow=exp(-x*4.5);
        float core=(1.-smoothstep(.03,.09+pixel*.63,x))*min(1.,.18/pixel);
        gl_FragColor=vec4(light*(core*vec3(4.,4.8,5.4)+glow*vec3(.18,.40,.72)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new T.Mesh(g, m);
  mesh.name = 'Tornado Alley / branching lightning';
  mesh.renderOrder = -3;
  return mesh;
}

function showers(rand, seconds) {
  const position = [];
  for (let i = 0; i < 1300; i++) {
    const x = rand(),
      y = rand(),
      z = rand();
    position.push(x, y, z, x, y, z);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  const amount = { value: 0 };
  const m = new T.ShaderMaterial({
    name: 'Tornado Alley / suspended crosswind rain',
    transparent: true,
    depthWrite: false,
    uniforms: { seconds, amount },
    vertexShader: `
      uniform float seconds;
      uniform float amount;
      varying float visibility;
      void main(){
        vec3 velocity=vec3(22.,-32.,5.);
        // Periodic in world metres. Soft fades at the volume faces and a dry
        // core around the camera keep streaks from crossing the instruments.
        vec3 offset=mod(position*80.+velocity*seconds-cameraPosition+40.,80.)-40.;
        float range=length(offset);
        visibility=amount*smoothstep(7.,17.,range)*(1.-smoothstep(26.,40.,range));
        vec3 p=cameraPosition+offset+velocity*(float(gl_VertexID%2)-.5)*(.031+.027*position.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader: `
      varying float visibility;
      void main(){
        gl_FragColor=vec4(.65,.74,.82,.18*visibility);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const lines = new T.LineSegments(g, m);
  lines.name = 'Tornado Alley / rain squall across the ridge';
  lines.frustumCulled = false;
  lines.renderOrder = 2;
  return { lines, amount };
}

export function createWeather(group, track, rand, { field, seconds, flash }) {
  const charge = { value: new T.Vector3() };
  const bolt = discharge(rand, charge);
  const { lines, amount } = showers(rand, seconds);
  group.add(curtains(field, seconds, charge), bolt, lines);
  const { highline, esses, inversion, underpass } = track.landmarks;
  return function update(distance, reducedMotion, low) {
    const smooth = T.MathUtils.smoothstep;
    // One flash per exposed reach. Spatial envelopes keep review, pause and
    // replay deterministic and never produce a full-screen white-out.
    function pulse(center) {
      const t = distance - center;
      return reducedMotion ? 0 : smooth(t, -31, 0) * (1 - smooth(t, 0, 118));
    }
    const highlineFlash = pulse(highline + 55);
    charge.value.set(
      pulse(esses + 420),
      Math.max(pulse(100), pulse(2050)),
      Math.max(highlineFlash, pulse(underpass + 65)),
    );
    flash.value = Math.max(charge.value.x, highlineFlash);
    bolt.visible = charge.value.lengthSq() > 0.00001;
    amount.value = reducedMotion
      ? 0
      : smooth(distance, esses - 75, esses + 380) *
        (1 - smooth(distance, esses + 830, inversion - 90));
    lines.geometry.setDrawRange(0, low ? 1472 : 2600);
    lines.visible = amount.value > 0.001;
  };
}
