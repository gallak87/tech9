import * as T from 'three';
import { getCollisionHull } from '../../../ships/collision-hulls.js';
import { seededRandom } from '../../../track/geometry.js';
import { contactRadius, contactY } from './bonsho.js';

// The outermost vertex of the selected chassis is the physical attachment.
// Work in the rendered mount so steering roll and ship changes move it too.
const mounts = new Map();
function wingtip(ship, side) {
  const id = ship.group.userData.shipId;
  const key = id + side;
  if (!mounts.has(key)) {
    const { vertices } = getCollisionHull(id);
    let outer = 0;
    for (let i = 3; i < vertices.length; i += 3)
      if (side * (vertices[i] - vertices[outer]) > 0) outer = i;
    mounts.set(key, new T.Vector3().fromArray(vertices, outer));
  }
  return mounts.get(key);
}

// Expand the filament in the view plane at both ends. Its core retains
// subpixel coverage even at the far end of the arc, in both presets.
const beamVertex = /* glsl */ `
  uniform vec3 pin, shoe;
  varying vec2 trace;
  void main(){
    vec3 a=(viewMatrix*vec4(pin,1.)).xyz;
    vec3 b=(viewMatrix*vec4(shoe,1.)).xyz;
    vec3 span=b-a;
    vec3 up=normalize(cross(span,a));
    vec3 p=mix(a,b,uv.x);
    float t=uv.y*2.-1.;
    trace=vec2(uv.x,t);
    p+=up*t*max(.42,-p.z*.018);
    gl_Position=projectionMatrix*vec4(p,1.);
  }
`;
const beamFragment = /* glsl */ `
  varying vec2 trace;
  uniform float phase;
  void main(){
    float d=abs(trace.y);
    float band=max(.06,.68*fwidth(trace.y));
    float heart=1.-smoothstep(.02,.02+band,d);
    float halo=exp(-6.7*d);
    float flow=.83+.17*sin(trace.x*34.+phase*31.);
    vec3 c=vec3(4.,2.17,.43)*heart+vec3(1.47,.48,.031)*halo*flow;
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function sparkGeometry() {
  const random = seededRandom(73192);
  const p = [],
    phase = [];
  for (let i = 0; i < 28; i++) {
    const a = random() * Math.PI * 2;
    const width = 0.017 + 0.029 * random();
    const ray = 0.37 + 1.22 * random();
    const c = Math.cos(a),
      s = Math.sin(a);
    const start = random();
    const speed = 2.93 + 1.8 * random();
    for (const side of [-1, 1, 0]) {
      p.push(c * ray, s * ray, width * side);
      phase.push(start, speed, side === 0 ? 0.42 : 0);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geo.setAttribute('arc', new T.Float32BufferAttribute(phase, 3));
  return geo;
}

const sparkVertex = /* glsl */ `
  attribute vec3 arc;
  uniform vec3 pin;
  uniform float phase, burst;
  varying float energy;
  void main(){
    float t=fract(arc.x+phase*arc.y);
    vec3 p=(viewMatrix*vec4(pin,1.)).xyz;
    vec2 ray=position.xy;
    energy=1.-t;
    p.xy+=ray*(t+arc.z*.46)*burst+vec2(ray.y,-ray.x)*position.z*energy;
    p.y-=.23*t*t;
    gl_Position=projectionMatrix*vec4(p,1.);
  }`;

const sparkFragment = /* glsl */ `
  varying float energy;
  uniform float brightness;
  void main(){
    gl_FragColor=vec4(vec3(4.,1.51,.12)*energy*brightness,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function createTether(group, track) {
  const uniforms = {
    pin: { value: new T.Vector3() },
    shoe: { value: new T.Vector3() },
    phase: { value: 0 },
    brightness: { value: 0 },
    burst: { value: 0 },
  };
  function effect(name, geometry, vertexShader, fragmentShader) {
    const mesh = new T.Mesh(
      geometry,
      new T.ShaderMaterial({
        uniforms,
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        forceSinglePass: true,
      }),
    );
    mesh.name = 'Momiji / ' + name;
    mesh.frustumCulled = false;
    mesh.visible = false;
    group.add(mesh);
    return mesh;
  }
  const line = effect('sling', new T.PlaneGeometry(), beamVertex, beamFragment);
  const sparks = effect(
    'pickup arc',
    sparkGeometry(),
    sparkVertex,
    sparkFragment,
  );
  return function update({ motion, ship, time, settings, reviewing }) {
    const sling = motion?.sling;
    const visible = sling && !reviewing && ship?.group.visible;
    const age = visible ? Math.max(0, time - sling.time) : Infinity;
    const still = settings?.reducedMotion;
    line.visible = Boolean(visible && sling.active);
    sparks.visible = !still && (line.visible || (age < 0.26 && sling.timed));
    if (!line.visible && !sparks.visible) return;
    const { center, side } = track.bells.find((b) => b.id === sling.id);
    const pin = uniforms.pin.value;
    pin.copy(wingtip(ship, side));
    (ship.airframe ?? ship.group).localToWorld(pin);
    // Tangency is radial. Stop the beam precisely on the near rim.
    uniforms.shoe.value
      .subVectors(pin, center)
      .setY(0)
      .setLength(contactRadius)
      .add(center)
      .setY(center.y + contactY);
    uniforms.phase.value = still ? 0 : time;
    uniforms.brightness.value = line.visible ? 1.13 : 2.8 * (1 - age / 0.26);
    uniforms.burst.value = line.visible
      ? 0.71 + Math.max(0, 1 - 4 * age)
      : 1 + age * 6;
  };
}
