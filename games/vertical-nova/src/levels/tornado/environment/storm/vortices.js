import * as T from 'three';
import { createLifetime } from '../../../../core/lifecycle.js';
import { seededRandom, sweepGeometry } from '../../../../track/geometry.js';
import { hazardZones, sampleVortex } from '../../hazards.js';
import { sunlight } from '../../sky.js';

// Each row draws its columns, flying straw and swept footprint in three
// batches. All three use the same banked road coordinates and sample.
const row = `
  uniform vec4 lanes[VORTEX_COUNT]; // lateral, core, spin, skirt
  uniform vec4 profiles[VORTEX_COUNT]; // height, lean x/z, phase
`;

const column = `
  ${row}
  float core,skirt,spin,seconds,reach,lateral;
  vec2 lean;
  void loadColumn(int i){
    lateral=lanes[i].x;
    core=lanes[i].y;
    spin=lanes[i].z;
    skirt=lanes[i].w;
    reach=profiles[i].x;
    lean=profiles[i].yz;
    seconds=profiles[i].w;
  }
  vec2 centre(float y) {
    vec2 curl=vec2(sin(y*.28-seconds*1.84),cos(y*.22-seconds*1.53));
    return vec2(lateral,0.)+smoothstep(0.,core*3.,y)*(lean*y+curl*(.13*core+.026*y));
  }
  float radius(float u) {
    return core*(.51+.42*(1.-smoothstep(.0,.2,u))+2.58*u*u*u);
  }
`;

// A single wind-sheared shell, eroded at grazing angles. Reuse the parent
// storm's packed billow field and gradients without marching through a
// volume that can fill the entire view on impact.
const dust = {
  vertexShader:
    column +
    `
    varying vec3 flow,eye;
    varying vec2 radial;
    varying float height,fastSide;
    void main(){
      loadColumn(gl_InstanceID);
      fastSide=spin;
      float u=position.y+.5;
      height=u*u;
      float y=height*reach-.7;
      radial=position.xz;
      float turn=spin*(seconds*2.3-6.8*log(1.+height*4.));
      mat2 shear=mat2(cos(turn),sin(turn),-sin(turn),cos(turn));
      vec2 q=shear*radial;
      float flare=.17*(1.-smoothstep(.0,.084,height));
      vec2 axis=centre(y)+radial*radius(height)*(1.18+flare+.05*q.x);
      vec3 p=vec3(axis.x,y,axis.y);
      flow=vec3(q.x,y/core-seconds*1.14,q.y);
      eye=transpose(mat3(modelMatrix))*(cameraPosition-modelMatrix[3].xyz)-p;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }
  `,
  fragmentShader: `
    uniform highp sampler3D field;
    uniform vec3 sun;
    uniform float satellite;
    varying vec3 flow,eye;
    varying vec2 radial;
    varying float height,fastSide;
    void main(){
      vec4 cloud=texture(field,flow*vec3(.32,.31,.32));
      vec4 strands=texture(field,flow*vec3(.56,1.48,.56)+cloud.r*.14);
      float ridge=cloud.r*.64+strands.r*.36-.5;
      vec3 normal=vec3(radial.x,0.,radial.y);
      float facing=max(0.,dot(normal,normalize(eye)));
      float alpha=smoothstep(.14,.79,facing+ridge*.94);
      alpha*=smoothstep(.06,.32,facing)*(1.-smoothstep(.45,.93,height-ridge*.21));
      alpha*=.67+.33*smoothstep(.0,.06,height);
      alpha*=smoothstep(7.,23.,length(eye))*(1.-smoothstep(360.,610.,length(eye)));
      float dirt=1.-smoothstep(.02,.31,height+ridge*.08);
      vec3 g=.6*cloud.gba+.4*strands.gba-.5;
      vec3 n=normalize(normal+g*2.6);
      float direct=clamp(.51+.49*dot(n,sun),0.,1.);
      float scatter=(1.-facing)*(.35+.14*sun.z);
      float fleck=max(.12,1.+1.9*ridge+.65*(strands.r-.5));
      vec3 ambient=mix(vec3(.092,.045,.017),vec3(.015,.026,.029),satellite);
      ambient=mix(ambient,vec3(.076,.034,.012),dirt);
      vec3 rim=mix(vec3(.96,.51,.18),vec3(.82,.64,.43),satellite);
      rim=mix(rim,vec3(.95,.41,.095),dirt);
      float light=direct*direct*.39+scatter+max(0.,-radial.x*fastSide)*dirt*.23;
      gl_FragColor=vec4((ambient+rim*light)*fleck,.985*alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

// Chaff spirals in from the skirt, then rides the updraft. The longer,
// sunlit streaks follow the race-direction flow on the fast side.
const streaks = 3;
const segments = 16;
const strawCount = 108;
const wheat = {
  side: T.DoubleSide,
  forceSinglePass: true,
  vertexShader:
    column +
    `
    attribute vec4 seed;
    varying vec4 tint;
    varying float feather;
    void main(){
      loadColumn(gl_InstanceID%VORTEX_COUNT);
      int particle=gl_InstanceID/VORTEX_COUNT;
      // The first instances form unbroken strips on the forward flank.
      // Keep the strips as a static direction cue in reduced motion.
      if(particle<${streaks * segments}) {
        float strip=float(particle/${segments});
        float u=(float(particle%${segments})+float(gl_VertexID>=2))/${segments}.;
        float v=gl_VertexID==1||gl_VertexID==2 ? 1. : -1.;
        float phase=strip*2.67-seconds*3.;
        float a=mix(-1.4,1.18,u)+.21*sin(phase);
        float swell=sin(u*3.14159);
        float r=mix(core,skirt,.37+strip*.24)+.17*sin(a*3.+phase);
        float y=.51+.58*strip+u*u*3.1+.26*cos(phase+3.3*u);
        y+=v*swell*(.34+.11*sin(phase+5.*u));
        vec3 p=vec3(lateral-spin*cos(a)*r,y,sin(a)*r);
        vec4 view=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*view;
        feather=v;
        float fade=smoothstep(5.,14.,-view.z)*swell*(.78+.22*cos(u*12.+phase));
        tint=vec4(3.6,1.44,.21,fade);
        return;
      }
      feather=0.;
      float age=fract(seed.x+seconds*(.31+.37*seed.z));
      float y=.28+age*age*mix(7.,reach*.68,seed.w*seed.w);
      float a=6.283185*seed.y-spin*age*mix(5.,11.,seed.z);
      vec2 direction=vec2(cos(a),sin(a));
      float r=mix(skirt*(.77+.23*seed.w),radius(y/reach)*(1.+.67*seed.z),smoothstep(.0,.52,age));
      float bright=smoothstep(-.2,.85,-direction.x*spin);
      float w=.14+.39*seed.w*seed.w+.54*bright;
      vec2 point=centre(y)+direction*r+spin*vec2(direction.y,-direction.x)*position.x*w;
      vec3 p=vec3(point.x,y+position.y*(.047+.096*seed.z)+position.x*(.07+.24*age),point.y);
      vec4 view=modelViewMatrix*vec4(p,1.);
      float fade=smoothstep(.0,.14,age)*(1.-smoothstep(.64,1.,age))*smoothstep(5.,14.,-view.z);
      vec3 color=mix(vec3(.16,.062,.016),vec3(2.,1.16,.34),.67*seed.z+.33*bright);
      tint=vec4(color,fade*(.57+.43*bright));
      gl_Position=projectionMatrix*view;
    }
  `,
  fragmentShader: `
    varying vec4 tint;
    varying float feather;
    void main(){
      // An ochre edge keeps the fast side readable across wet-road glints.
      float edge=abs(feather);
      vec3 color=mix(tint.rgb,vec3(.14,.049,.012),smoothstep(.12,.69,edge));
      gl_FragColor=vec4(color,tint.a*(1.-smoothstep(.44,1.,edge)));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

// Sweep the footprint across the actual bank, including changes in grade
// across the skirt. The fast side picks up amber streaks of blown straw.
const footprint = {
  vertexShader: `
    attribute vec2 roadCoord;
    uniform float distanceAlong;
    varying vec2 offset;
    void main(){
      offset=roadCoord.yx-vec2(0.,distanceAlong);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }
  `,
  fragmentShader: `
    ${row}
    uniform highp sampler3D field;
    varying vec2 offset;
    void main(){
      int nearest=0;
      for(int j=1;j<VORTEX_COUNT;j++){
        if(abs(offset.x-lanes[j].x)<abs(offset.x-lanes[nearest].x)) nearest=j;
      }
      vec4 lane=lanes[nearest];
      float core=lane.y,spin=lane.z,skirt=lane.w,seconds=profiles[nearest].w;
      vec2 delta=offset-vec2(lane.x,0.);
      float r=length(delta);
      float turn=spin*(seconds*2.4+r*.41);
      vec2 q=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*delta;
      float dirt=texture(field,vec3(q*.038,r*.19)).r;
      float haze=1.-smoothstep(core*.76,skirt,r);
      float straw=smoothstep(.46,.84,dirt)*smoothstep(.68*core,core,r);
      float fast=smoothstep(-.3,.7,-delta.x*spin/core);
      vec3 shade=mix(vec3(.016,.009,.004),vec3(1.4,.73,.17),straw*(.25+.75*fast));
      gl_FragColor=vec4(shade,.72*haze);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

function chaff(count) {
  const g = new T.InstancedBufferGeometry();
  const random = seededRandom(4315);
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1, 0, 0, 0, 1, 0, 1, 0, 0, 0, -1, 0], 3),
  );
  g.setIndex([0, 1, 2, 2, 3, 0]);
  g.setAttribute(
    'seed',
    new T.InstancedBufferAttribute(
      Float32Array.from(
        { length: 4 * count * (strawCount + streaks * segments) },
        random,
      ),
      4,
    ),
  );
  return g;
}

export function createVortices({ track, settings = {}, field }) {
  const group = new T.Group();
  group.name = 'Tornado Alley / road vortices';
  group.userData.aoExclude = true;
  const life = createLifetime();
  const batches = new Map();
  function geometryFor(count) {
    if (!batches.has(count)) {
      const cylinder = new T.CylinderGeometry(1, 1, 1, 20, 26, true);
      const shell = life.own(new T.InstancedBufferGeometry().copy(cylinder));
      shell.instanceCount = count;
      const straw = life.own(chaff(count));
      const bounds = new T.Sphere(new T.Vector3(0, 22, 0), 65);
      shell.boundingSphere = straw.boundingSphere = bounds;
      batches.set(count, { shell, straw });
    }
    return batches.get(count);
  }
  const vortices = hazardZones(track)
    .filter((zone) => zone.kind === 'vortex')
    .map((zone) => {
      const { distance, id, count } = zone;
      const { shell, straw } = geometryFor(count);
      const frame = track.sample(distance);
      const { position, right, up, tangent, quaternion } = frame;
      const root = new T.Group();
      root.name = 'Tornado Alley / ' + id + ' vortex';
      root.position.copy(position);
      root.quaternion.copy(quaternion);
      const random = seededRandom(Math.round(1171 * distance));
      const freight = id.startsWith('freight-');
      const variations = Array.from({ length: count }, (_, i) => ({
        height: (freight ? 6.5 : 7.7) + (i % 2) * 1.9 + random() * 2.1,
        sway: (random() - 0.5) * 0.16,
        phase: random() * 17,
        rate: 0.83 + random() * 0.34,
      }));
      const lanes = Array.from({ length: count }, () => new T.Vector4());
      const profiles = Array.from({ length: count }, () => new T.Vector4());
      const uniforms = {
        field: { value: field },
        lanes: { value: lanes },
        profiles: { value: profiles },
        sun: {
          value: sunlight.clone().applyQuaternion(quaternion.clone().invert()),
        },
        satellite: { value: freight ? 0 : 1 },
        distanceAlong: { value: distance },
      };
      function mesh(label, geometry, shader) {
        const material = new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          defines: { VORTEX_COUNT: count },
          uniforms,
          ...shader,
        });
        const o = new T.Mesh(geometry, life.own(material));
        material.name = o.name = root.name + ' / ' + label;
        return o;
      }
      const h = track.width / 2;
      const deck = sweepGeometry(
        track,
        [
          [-h, 0.07],
          [h, 0.07],
        ],
        {
          start: distance - 12,
          end: distance + 12,
          step: 2,
          transverseStep: 4,
        },
      );
      const contact = mesh('dust skirt', life.own(deck), footprint);
      const cloud = mesh('twisting column', shell, dust);
      const flecks = mesh('lifted wheat', straw, wheat);
      cloud.renderOrder = 1;
      flecks.renderOrder = 2;
      root.add(cloud, flecks);
      group.add(root, contact);
      return (time, lap, reducedMotion, camera) => {
        const range = camera?.position
          ? camera.position.distanceToSquared(position)
          : 0;
        root.visible = range < 690 ** 2;
        contact.visible = range < 340 ** 2;
        if (!root.visible) return;
        for (let i = 0; i < count; i++) {
          const { lateral, core, skirt, spin } = sampleVortex(
            zone,
            time,
            lap,
            i,
          );
          const { height, sway, phase, rate } = variations[i];
          // Lean away from the opening, leaving sky between the two
          // bordering columns even when the road itself is banked.
          lanes[i].set(lateral, core, spin, skirt);
          profiles[i].set(
            core * height,
            (0.32 * right.y) / up.y + sway + 0.14 * spin,
            (0.54 * tangent.y) / up.y - sway,
            phase + (reducedMotion ? 0 : time * rate),
          );
        }
        flecks.visible = contact.visible;
      };
    });
  function update(frame = {}) {
    const {
      time = 0,
      lap = 1,
      camera,
      quality = frame.settings?.quality ?? settings.quality,
      reducedMotion = frame.settings?.reducedMotion ?? settings.reducedMotion,
    } = frame;
    const particles = reducedMotion ? 0 : quality === 'low' ? 36 : strawCount;
    for (const [count, batch] of batches)
      batch.straw.instanceCount = count * (streaks * segments + particles);
    for (const set of vortices) set(time, lap, reducedMotion, camera);
  }
  update();
  return {
    group,
    update,
    dispose() {
      life.dispose();
      group.clear();
    },
  };
}
