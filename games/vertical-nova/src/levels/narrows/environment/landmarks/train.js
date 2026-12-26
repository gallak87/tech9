import * as T from 'three';
import { assembly } from './assembly.js';
import {
  expressLine,
  expressPhase,
  expressProfile,
  expressRules,
} from '../../trains.js';

const steel = 0x425578,
  ink = 0x10172a,
  white = 0xe2e5fa,
  red = 0xe31132,
  gold = 0xffac22,
  cream = 0xffedbc;
const { length, spacing } = expressRules;
const coach = 20;

// Loft the body around a chamfered section. The end cars have wraparound
// glazing which dives from the roof into a low nose over the magnetic shoe.
function carriage(cab) {
  const { box, build, fit } = assembly();
  const profile = [
    [4.8, 3.3],
    [4.42, 4.1],
    [3.6, 4.42],
    [-3.6, 4.42],
    [-4.42, 4.1],
    [-4.8, 3.3],
    [-4.8, -3.36],
    [-3.85, -4.19],
    [3.85, -4.19],
    [4.8, -3.36],
  ];
  function shell(rows, color, light) {
    const vertices = [],
      indices = [],
      n = profile.length;
    for (const [z, w, h, y] of rows) {
      const start = vertices.length / 3;
      for (const [i, [a, b]] of profile.entries()) {
        vertices.push(a * w, y + b * h, z);
        if (!start) continue;
        const p = start + i,
          q = start + ((i + 1) % n);
        indices.push(p - n, q - n, p, p, q - n, q);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    fit(g, color, light);
    g.dispose();
  }
  const crown = [1.05, 1, 1, 0];
  shell([[-9.8, 1, 1, 0], cab ? crown : [9.8, 1, 1, 0]], white, 0.34);
  if (cab) {
    const nose = [9.38, 0.81, 0.48, -1.23];
    shell(
      [crown, [4, 0.99, 0.94, -0.21], [7, 0.93, 0.71, -0.84], nose],
      0x092035,
      0.66,
    );
    shell([nose, [9.91, 0.76, 0.41, -1.24], [10, 0, 0, -1.24]], red, 0.86);
  }
  const span = cab ? 10 : 19.4,
    z = cab ? -4.63 : 0;
  box(0, -4.48, 0, 7.68, 0.88, 18.95, ink, 0.2);
  box(0, -5, 0, 5.93, 0.43, 18.66, steel, 0.53);
  box(0, 4.55, z, 5.5, 0.45, span, ink, 0.27);
  box(0, 4.83, z, 3.52, 0.14, span, gold, 1.09);
  box(0, 0, -9.91, 8.24, 7.27, 0.37, ink);
  for (const side of [-1, 1]) {
    const x = side * 4.82;
    box(x, 0, z, 0.17, 6.68, span, red, 0.96);
    box(x + side * 0.13, -3, z, 0.13, 0.41, span, cream, 2.38);
    box(x + side * 0.13, 3.2, z, 0.13, 0.26, span, gold, 2.95);
    for (const deck of [-1, 1]) {
      const y = deck * 1.45;
      box(x + side * 0.16, y, z, 0.15, 2.34, span, ink, 0.32);
      for (let j = 0; j < (cab ? 3 : 6); j++) {
        const s = j * 3.17 - 7.87;
        const glass = deck > 0 ? 0xffce7c : 0x95e8ff;
        box(x + side * 0.26, y, s, 0.14, 1.72, 2.32, glass, 1.07);
        box(x + side * 0.35, y - 0.51, s + 0.24, 0.09, 0.79, 0.8, steel, 0.13);
      }
    }
    if (cab) {
      box(
        side * 4.77,
        0.45,
        3.2,
        0.27,
        4.6,
        4.45,
        0x20648c,
        0.72,
        -0.26,
        -0.07 * side,
      );
      box(
        side * 4.44,
        -2.46,
        4.86,
        0.52,
        0.55,
        8.31,
        gold,
        2.97,
        0.02,
        -0.15 * side,
      );
      box(
        side * 3.91,
        1.84,
        6.33,
        0.33,
        0.77,
        6.63,
        gold,
        2.13,
        0.54,
        -0.17 * side,
      );
      box(
        side * 2.03,
        -1.19,
        10.1,
        2.85,
        0.48,
        0.22,
        cream,
        4.21,
        0,
        0,
        0.24 * side,
      );
      box(side * 1.76, -1.94, 10.1, 2.35, 0.18, 0.23, red, 2.93);
    } else {
      box(x + side * 0.44, 0, 0, 0.21, 6.27, 2.18, red, 0.88);
      box(x + side * 0.57, 0.46, 0, 0.14, 2.51, 1.56, ink, 0.3);
      box(x + side * 0.68, 0.46, 0, 0.1, 2.5, 0.14, cream, 0.73);
    }
  }
  if (cab) {
    box(0, 2.27, 6.81, 6.25, 0.25, 4.8, 0x185075, 0.37, 0.54);
    box(0, 3.58, 4.95, 4.92, 0.28, 0.96, gold, 2.47, 0.54);
    box(0, -1.46, 9.86, 6.43, 1.69, 0.38, ink, 0.2);
  }
  return build();
}

// The entrance extends the straight approach beyond the first supported
// ceiling sample. Its enclosed platform hides the leading car's arrival.
const entrance = -63;
const runout = 32;
function railFrame(track, line, d) {
  const s = d < 0 ? line.start : line.station(d);
  const f = track.upper(s);
  if (d < 0) f.position.addScaledVector(f.tangent, d);
  const { lateral, height } = expressProfile(track, s);
  f.position.addScaledVector(f.right, lateral).addScaledVector(f.up, height);
  return f;
}

function guideway(track, line) {
  const { box, fit, build } = assembly();
  const cube = new T.BoxGeometry();
  const start = entrance,
    end = line.length + runout;
  const count = Math.ceil((end - start) / 5);
  const points = [];
  for (let i = 0; i <= count; i++) {
    const d = T.MathUtils.lerp(start, end, i / count);
    points.push(railFrame(track, line, d));
  }
  function beam(profile, tint, light) {
    const geometry = new T.BufferGeometry(),
      vertices = [],
      indices = [];
    const p = new T.Vector3();
    for (const f of points) {
      for (const [j, [x, y]] of profile.entries()) {
        const k = vertices.length / 3,
          n = profile.length;
        p.copy(f.position)
          .addScaledVector(f.right, x)
          .addScaledVector(f.up, y - expressRules.height);
        vertices.push(p.x, p.y, p.z);
        if (k >= n && j) indices.push(k - n - 1, k - 1, k - n, k - n, k - 1, k);
      }
    }
    geometry.setAttribute(
      'position',
      new T.Float32BufferAttribute(vertices, 3),
    );
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    fit(geometry, tint, light);
    geometry.dispose();
  }
  beam(
    [
      [-5.32, 0.1],
      [5.32, 0.1],
      [5.32, -1.5],
      [3.9, -2.35],
      [-3.9, -2.35],
      [-5.32, -1.5],
      [-5.32, 0.1],
    ],
    steel,
    0.22,
  );
  for (const side of [-1, 1]) {
    const x = side * 2.4;
    beam(
      [
        [x - 0.39, 0.06],
        [x - 0.39, 0.56],
        [x + 0.39, 0.56],
        [x + 0.39, 0.06],
      ],
      white,
      0.51,
    );
  }
  beam(
    [
      [5.34, -0.15],
      [5.34, -0.55],
    ],
    gold,
    2.24,
  );
  function fixture(d, x, y, w, h, depth, color, glow = 0) {
    const f = railFrame(track, line, d);
    const p = f.position
      .addScaledVector(f.right, x)
      .addScaledVector(f.up, y - expressRules.height);
    fit(
      cube,
      color,
      glow,
      new T.Matrix4().compose(p, f.quaternion, new T.Vector3(w, h, depth)),
    );
  }

  // Hang the guideway from the upper deck. The hangers shorten to flush
  // crossheads as the train completes its climb.
  for (let d = 6; d < line.length; d += 19) {
    const { lateral, height } = expressProfile(track, line.station(d));
    const reach = -lateral - 16.8;
    const drop = height - expressRules.height;
    fixture(
      d,
      reach / 2 - 1.9,
      -1.82 - drop,
      reach + 3.8,
      1.41,
      2.16,
      ink,
      0.32,
    );
    fixture(
      d,
      reach / 2 - 1.9,
      -2.61 - drop,
      reach + 3.8,
      0.21,
      1.65,
      gold,
      1.47,
    );
    if (drop > 0.1) {
      fixture(d, 0, -1.8 - drop / 2, 2.6, drop + 0.7, 1.92, steel, 0.48);
      fixture(d, 1.34, -1.8 - drop / 2, 0.16, drop, 0.53, gold, 1.45);
    }
  }

  // Elevated station houses with a deep throat, luminous jambs and a
  // street-level service core. Carriage centres enter behind the solid walls.
  for (const [a, b] of [
    [entrance, -6],
    [line.length, end],
  ]) {
    const mid = (a + b) / 2,
      depth = b - a;
    const mouth = a < 0 ? b : a;
    const p = railFrame(track, line, mid).position;
    const base = p.y - 7;
    box(p.x, base / 2, p.z, 11.2, base, depth * 0.85, ink, 0.45);
    box(p.x, base - 0.7, p.z, 13.1, 1.18, depth * 0.92, red, 0.75);
    for (const side of [-1, 1]) {
      fixture(mid, side * 6.41, 5.63, 0.98, 15, depth, ink, 0.63);
      fixture(mid, side * 6.94, 5.81, 0.22, 1.54, depth, red, 1.14);
      fixture(mouth, side * 6.54, 5.63, 1.46, 14.98, 1.48, steel, 0.7);
      fixture(mouth, side * 5.83, 5.63, 0.31, 14.82, 1.86, gold, 3);
      for (let i = 0; i < 5; i++) {
        const d = T.MathUtils.lerp(a, b, (i + 0.5) / 5);
        fixture(d, side * 7.21, 6.51, 0.48, 13.7, 1.21, steel, 0.4);
        fixture(d, side * 7.5, 6.5, 0.23, 10.8, 0.67, cream, 1.85);
      }
    }
    fixture(mid, 0, 12.85, 13.9, 1.74, depth, steel, 0.42);
    fixture(mouth, 0, 12.93, 14.31, 0.64, 1.05, gold, 2.51);
    fixture(a < 0 ? a : b, 0, 5.56, 12.44, 13.24, 0.42, ink, 0.2);
  }
  cube.dispose();
  return build();
}

function fleet(track, line, group, material, cars) {
  const count = Math.ceil((line.length + runout - entrance + length) / spacing);
  const n = length / coach;
  const cab = new T.InstancedMesh(carriage(true), material, count * 2);
  const body = new T.InstancedMesh(carriage(false), material, count * (n - 2));
  const centres = Array.from({ length: count * n }, () => new T.Vector3());
  cab.name = 'Kowloon Express / driving cabs';
  body.name = 'Kowloon Express / coaches';
  for (const mesh of [cab, body]) {
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    group.add(mesh);
  }
  const pose = new T.Matrix4(),
    right = new T.Vector3(),
    up = new T.Vector3();
  const turn = new T.Matrix4().makeRotationY(Math.PI);
  return (phase) => {
    cars.length = 0;
    body.count = cab.count = 0;
    for (
      let tail = phase - spacing;
      tail < line.length + runout;
      tail += spacing
    ) {
      for (let i = 0; i < n; i++) {
        const d = tail + (i + 0.5) * coach;
        if (d < entrance + coach / 2 || d > line.length + runout - coach / 2)
          continue;
        const f = railFrame(track, line, d);
        const p = centres[cars.length].copy(f.position);
        cars.push(p);
        // Articulated cars follow the rail chord, including the changing bank.
        const forward = railFrame(track, line, d + coach / 2)
          .position.sub(railFrame(track, line, d - coach / 2).position)
          .normalize();
        right.crossVectors(f.up, forward).normalize();
        up.crossVectors(forward, right);
        pose.makeBasis(right, up, forward).setPosition(p);
        if (i === 0) pose.multiply(turn);
        const mesh = i === 0 || i === n - 1 ? cab : body;
        mesh.setMatrixAt(mesh.count++, pose);
      }
    }
    for (const mesh of [cab, body]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  };
}

// Fold the ribbon over the barrier and down to the rear cab. UVs retain
// the final rail offset so the wake stretches smoothly over the climb.
function draftRibbon(track, line) {
  const vertices = [],
    chart = [],
    indices = [];
  const columns = [-32, -28, -24, -22, -20, -19, -18, -16, -12, -8, -3];
  const count = Math.ceil(line.length / 2);
  const point = new T.Vector3();
  const r = expressRules;
  for (let i = 0; i <= count; i++) {
    const d = (line.length * i) / count;
    const s = line.station(d);
    const f = track.upper(s);
    const profile = expressProfile(track, s);
    for (const [j, x] of columns.entries()) {
      const reach = T.MathUtils.smoothstep(-x, 16, 27);
      const lateral = x + reach * (profile.lateral - r.rail);
      const curl = T.MathUtils.lerp(
        0.19,
        r.height,
        T.MathUtils.smoothstep(-x, 16, 23),
      );
      const y = curl + reach * (profile.height - r.height);
      point
        .copy(f.position)
        .addScaledVector(f.right, lateral)
        .addScaledVector(f.up, y);
      const k = vertices.length / 3,
        n = columns.length;
      vertices.push(point.x, point.y, point.z);
      chart.push(x, d);
      if (i && j) indices.push(k - n - 1, k - 1, k - n, k - n, k - 1, k);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(chart, 2));
  geometry.setIndex(indices);
  const uniforms = {
    phase: { value: 0 },
    flow: { value: 0 },
    end: { value: line.length },
    train: { value: new T.Vector4(r.rail, r.spacing, r.lane, r.halfWidth) },
    wake: { value: new T.Vector4(r.crossover, r.entry, r.fade, r.wake) },
    terminalFade: { value: r.terminalFade },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: /* glsl */ `
      varying vec2 chart;
      void main(){
        chart=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 chart;
      uniform float phase, flow, end, terminalFade;
      uniform vec4 train,wake;
      float streak(float d,float width){
        float aa=max(.004,fwidth(d)*.55);
        return (1.-smoothstep(max(0.,width-aa),width+aa,abs(d)))*min(1.,width/aa);
      }
      void main(){
        float gap=mod(phase-chart.y,train.y);
        float fade=(1.-smoothstep(wake.z,wake.w,gap))*smoothstep(0.,terminalFade,end-chart.y-gap);
        float bend=smoothstep(0.,wake.y,gap);
        float width=mix(2.24,train.w,bend);
        float x=(chart.x-mix(train.x,train.z,bend))/width;
        float a=abs(x);
        float taper=1.-smoothstep(.72,1.,a);
        float plasma=.26*taper+.44*(1.-bend)*exp(-2.4*a);
        float stream=.65+.35*sin(gap*.22+flow+5.*x);
        float outer=streak(a-.76,.028)+.38*streak(a-.88,.014);
        float plumes=(.27*streak(a-.51,.021)+.18*streak(a-.31,.012))*stream;
        float shaft=exp(-10.*abs(a-.74))*.51;
        // Chevron noses point toward the departing train. Keep the central
        // channel transparent so the driver can read the surface beneath.
        float cycle=mod(gap-5.1*a,29.);
        float arrows=(streak(cycle-12.,1.13)+.66*streak(cycle-16.,.61))
          *(1.-smoothstep(.53,.68,a))*smoothstep(wake.x,wake.y,gap);
        float core=outer+arrows+plumes;
        vec3 light=vec3(1.47,.46,.015)*(plasma+shaft)+vec3(2.21,1.26,.145)*core;
        float alpha=fade*min(.91,plasma+shaft+core);
        if(alpha<.004)discard;
        gl_FragColor=vec4(light+vec3(.48,.14,.009)*taper,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Kowloon Express / slipstream';
  return mesh;
}

export function createTrain(track, group, material, cars) {
  const line = expressLine(track);
  const deck = new T.Mesh(guideway(track, line), material);
  deck.name = 'Kowloon Express / magnetic guideway';
  const ribbon = draftRibbon(track, line);
  group.add(deck, ribbon);
  const run = fleet(track, line, group, material, cars);
  return (time, quiet) => {
    const phase = expressPhase(time);
    ribbon.material.uniforms.phase.value = phase;
    ribbon.material.uniforms.flow.value = quiet ? 0 : time * 3;
    run(phase);
  };
}
