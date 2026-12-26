import * as T from 'three';
import { assembly, enamel } from '../environment/landmarks/assembly.js';
import { hazardAtPanel, hazardRules } from '../hazards.js';

// Clamp the three copper electrodes to the outside of the collector rail.
// Only their discharge reaches into the race corridor.
function emitter(rail) {
  const { box, stem, build } = assembly();
  const iron = '#232939',
    copper = '#ce7954',
    jacket = '#ed9429';
  box(rail + 2, 3.2, 0, 2.4, 9.4, 2.2, iron);
  for (const side of [-1, 1]) {
    box(rail + 2.35, 3.1, side * 1.1, 1.54, 8.6, 0.44, jacket);
    box(rail + 2.35, 3.5, side * 1.36, 1.04, 5.7, 0.12, iron);
    for (let i = 0; i < 6; i++) {
      box(
        rail + 2.35,
        1.5 + i * 0.8,
        side * 1.45,
        0.84,
        0.24,
        0.1,
        '#ffc040',
        2.2,
        0,
        0,
        0.36,
      );
    }
  }
  for (const y of [-0.45, 1, 7.55]) {
    box(rail + 2, y, 0, 3.16, 0.66, 3.1, iron);
    box(rail + 2, y, 0, 3.21, 0.19, 3.15, copper);
  }
  for (const y of [2.55, 4.45, 6.35]) {
    const ring = (start, end, radius, tint, light = 0) =>
      stem(
        [
          [rail + start, y, 0],
          [rail + end, y, 0],
        ],
        radius,
        tint,
        light,
        radius,
        1,
        12,
      );
    ring(0.08, 1.52, 0.42, copper);
    for (const x of [0.36, 0.7, 1.04]) ring(x, x + 0.18, 0.77, '#b0c0d2');
    ring(0.03, 0.26, 0.59, '#ffad32', 3.4);
  }
  return build();
}

// One transparent batch per deck groups the arrows, light on the wet road
// and a bowed curtain with its ends pinned to the mast and centre line.
function discharge(road, gate) {
  const vertices = [],
    coords = [],
    indices = [];
  const station = road.sample(gate.distance);
  const rail = road.width / 2;
  function patch(cols, rows, kind, point) {
    for (let i = 0; i <= rows; i++) {
      for (let j = 0; j <= cols; j++) {
        const u = j / cols,
          v = i / rows;
        const n = vertices.length / 3,
          a = n - cols - 2;
        vertices.push(...point(u, v).toArray());
        coords.push(u, v, kind);
        if (i && j) indices.push(a, a + 1, n, a, n, n - 1);
      }
    }
  }
  function pavement(x, along) {
    const f = road.sampleSurface(gate.distance + along, gate.side * x);
    return f.position.addScaledVector(f.up, 0.095);
  }
  // Leave the blue overdrive strip clear on the dragon branch.
  for (const [lead, centre] of [
    [290, 7],
    [239, 3],
    [142, -2],
    [88, -6],
    [37, -10],
  ]) {
    patch(4, 12, lead, (u, v) =>
      pavement(centre + (u - 0.5) * 16, (v - 0.5) * 26 - lead),
    );
  }
  patch(6, 16, 1, (u, v) => pavement(rail * u, 32 * (v - 0.78)));
  patch(24, 8, 0, (u, v) =>
    station.position
      .clone()
      .addScaledVector(station.right, gate.side * u * (rail + 0.1))
      .addScaledVector(station.up, v * 8.2)
      .addScaledVector(
        station.tangent,
        Math.sin(Math.PI * u) * (0.4 + 1.3 * v),
      ),
  );
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('signal', new T.Float32BufferAttribute(coords, 3));
  geo.setIndex(indices);
  return geo;
}

const vertexShader = /* glsl */ `
  attribute vec3 signal;
  varying vec3 cue;
  void main() {
    cue=signal;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`;
const fragmentShader = /* glsl */ `
  varying vec3 cue;
  uniform float clock;
  uniform bool low;
  float wave(float x) { return abs(fract(x)*2.-1.)-.5; }
  float edge(float d) {
    float aa=max(.001,fwidth(d)*.65);
    return 1.-smoothstep(-aa,aa,d);
  }
  vec4 curtain(vec2 uv) {
    vec2 m=uv*vec2(19.,8.2);
    float x=uv.x;
    float noise=wave(x*7.+clock*.42)+wave(x*12.1-clock*.55)*.65;
    if(!low) noise+=wave(x*27.6+clock*.72)*.43+wave(x*52.2-clock)*.25;
    float charge=0.;
    for(int i=0;i<3;i++) {
      float k=float(i);
      float y=2.55+1.9*k;
      float arc=y*sqrt(x)+sin(3.14159*x)*
        (noise*(.78+.18*k)+wave(10.8*x+k*.36+clock*.34)*.68);
      float d=abs(m.y-arc);
      charge+=edge(d-.075)+.54*exp(-d*3.4);
    }
    float roof=m.y-6.35*sqrt(x);
    float veil=1.-smoothstep(-.7,1.3,roof);
    float fray=noise*.025+uv.y;
    float stripes=edge(abs(wave(x*9.+fray*2.))-.13);
    vec3 amber=vec3(1.,.235,.007);
    vec3 light=amber*(.34+.22*stripes+charge*3.4)+vec3(1.,.88,.44)*charge*charge;
    float opacity=clamp(.45*veil+charge,.0,1.);
    // A dark safety diamond separates the warning from the city behind it.
    vec2 p=m-vec2(10.,3.75);
    float diamond=abs(p.x)+abs(p.y);
    float plate=edge(diamond-3.05);
    float trim=edge(abs(diamond-2.72)-.15);
    float mark=max(edge(max(abs(p.x)-.23,abs(p.y-.45)-1.06)),
                   edge(length(p-vec2(0.,-1.22))-.29));
    light=mix(light,vec3(.022,.009,.003)+amber*trim*3.+vec3(4.,2.2,.44)*mark,plate);
    return vec4(light,max(plate,opacity));
  }
  void main() {
    vec2 uv=cue.xy;
    if (cue.z<.5) {
      gl_FragColor=curtain(uv);
      // Clear the chase camera as the craft crosses the discharge.
      gl_FragColor.a *= smoothstep(13., 26., 1. / gl_FragCoord.w);
    } else if (cue.z<2.) {
      float d=abs(uv.y-.78);
      float pool=exp(-d*7.)*(.62+.23*wave(uv.x*17.+uv.y*2.));
      float flare=edge(d-.023);
      gl_FragColor=vec4(vec3(1.,.245,.008)*(1.+3.*flare),pool+flare*.44);
    } else {
      // U increases into the blocked half. The illuminated stroke and
      // trailing pulses both travel toward decreasing U on either deck.
      float y=abs(uv.y-.5)*2.;
      float q=uv.x-.26*y;
      float d=min(min(abs(q-.10),abs(q-.35)),abs(q-.60));
      float mask=edge(d-.087)*edge(y-.91);
      float stroke=edge(d-.061)*edge(y-.86);
      float sweep=1.+.38*cos(q*7.+clock*5.+cue.z*.013);
      vec3 light=vec3(.11,3.2,.55)*stroke*sweep;
      gl_FragColor=vec4(vec3(.006,.041,.029)+light,mask);
    }
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createHazards(track, shape = false) {
  const group = new T.Group();
  group.name = 'Neon Narrows / broken feeders';
  const hardware = emitter(track.width / 2);
  const metal = enamel();
  const uniforms = { clock: { value: 0 }, low: { value: shape } };
  const light = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
  });
  const gates = [];
  for (const { panelId } of hazardRules) {
    for (let lap = 0; lap < 2; lap++) {
      const gate = hazardAtPanel(track, panelId, lap * track.length);
      const road = track.forSurface(gate.upper ? 'ceiling' : null);
      const f = road.sample(gate.distance);
      const part = new T.Group();
      part.name = gate.id + (gate.upper ? ' / ceiling' : ' / floor');
      const mast = new T.Mesh(hardware, metal);
      mast.position.copy(f.position);
      mast.quaternion.copy(f.quaternion);
      mast.scale.x = gate.side;
      const arcs = new T.Mesh(discharge(road, gate), light);
      part.add(mast, arcs);
      group.add(part);
      part.visible = lap === 0;
      gates.push({ lap, part, mast, arcs });
    }
  }
  return {
    group,
    update(frame) {
      const lap = Math.max(0, Math.floor(frame.state.distance / track.length));
      uniforms.clock.value =
        shape || frame.settings?.reducedMotion ? 0 : frame.time;
      uniforms.low.value = shape || frame.settings?.quality === 'low';
      const eye = frame.camera?.position;
      for (const gate of gates) {
        gate.part.visible =
          gate.lap === lap % 2 &&
          (!eye || eye.distanceToSquared(gate.mast.position) < 850 ** 2);
      }
    },
    dispose() {
      for (const { arcs } of gates) arcs.geometry.dispose();
      hardware.dispose();
      metal.dispose();
      light.dispose();
      group.clear();
    },
  };
}
