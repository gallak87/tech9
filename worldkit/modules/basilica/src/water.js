import * as T from 'three';

function patch(source, chunk, body) {
  const marker = '#include <' + chunk + '>';
  if (!source.includes(marker))
    throw new Error('Missing cascade shader chunk ' + chunk);
  return source.replace(marker, body);
}
function validate(clock, width, height) {
  if (
    !Number.isFinite(clock?.value) ||
    ![width, height].every((x) => Number.isFinite(x) && x > 0)
  )
    throw new TypeError(
      'Supply a finite cascade clock and positive dimensions',
    );
}

const noise = `
float silverHash(vec2 p) {
 vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
 a+=dot(a,a.yzx+31.32);
 return fract((a.x+a.y)*a.z);
}
float silverNoise(vec2 p) {
 vec2 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(silverHash(i),silverHash(i+vec2(1.,0.)),f.x),
            mix(silverHash(i+vec2(0.,1.)),silverHash(i+vec2(1.,1.)),f.x),f.y);
}
`;

// Supply uv = [metres across, metres down], strandU = 0–1 across one
// flow and strandEnd = total stream length for pre-fitted outlet geometry.
export function createSilverCascadeMaterial({
  clock,
  ripple,
  clearRadius = 0,
  drift = 0,
}) {
  if (
    !ripple?.isTexture ||
    !Number.isFinite(clock?.value) ||
    ![clearRadius, drift].every((v) => Number.isFinite(v) && v >= 0)
  )
    throw new TypeError(
      'Supply a finite cascade clock, normal map and non-negative clear radius and drift',
    );

  const m = new T.MeshPhysicalMaterial({
    color: 0xffffff,
    ior: 1.333,
    roughness: 0.25,
    envMapIntensity: 0.66,
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    forceSinglePass: true,
  });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      waterTime: clock,
      cascadeNormal: { value: ripple },
      clearRadius: { value: clearRadius },
      cascadeDrift: { value: drift },
    });
    const fields =
      'uniform float waterTime, cascadeDrift; varying vec4 waterSheet;\n';
    shader.vertexShader =
      fields +
      'attribute float strandU,strandEnd;\n' +
      patch(
        shader.vertexShader,
        'begin_vertex',
        `
     #include <begin_vertex>
     waterSheet=vec4(uv,strandU,strandEnd);
     float flight=(sqrt(144.+19.62*uv.y)-12.)/9.81-waterTime;
     float contact=smoothstep(0.,9.,uv.y);
     transformed.z+=contact*(sin(uv.x*.69+flight*4.1)*.58+sin(uv.x*1.84+flight*6.2)*.23);
     transformed.x+=contact*(sin(uv.x*.32+flight*2.3)*.42+sin(uv.x*1.4+flight*4.8)*.18);
   `,
      );
    let frag =
      fields +
      'uniform float clearRadius; uniform sampler2D cascadeNormal;\n' +
      noise +
      shader.fragmentShader;
    frag = patch(
      frag,
      'map_fragment',
      `
     #include <map_fragment>
     float depthAlong=waterSheet.y;
     float age=clamp(depthAlong/max(1.,waterSheet.w),0.,1.);
     float airborne=smoothstep(0.,33.,depthAlong);
     // Gravity stretches suspended foam as it accelerates. The X coordinate
     // stays attached to the original crest even when a wake bends in space.
     float travel=(sqrt(144.+19.62*depthAlong)-12.)/9.81;
     float arrival=travel-waterTime;
     vec2 sheet=vec2(waterSheet.x*.31,arrival*4.25);
     float foot=max(length(dFdx(sheet)),length(dFdy(sheet)));
     float detail=1.-smoothstep(.10,.61,foot);
     float fine=1.-smoothstep(.026,.17,foot);
     float coarse=silverNoise(sheet*vec2(.53,1.07));
     float bend=silverNoise(sheet*vec2(.9,.55)+13.3);
     sheet.x+=(bend-.5)*(.32+age*.86);
     sheet.y+=(coarse-.5)*.62;
     float rope=mix(.5,silverNoise(sheet*vec2(2.28,2.05)+8.2),detail);
     float beads=mix(.5,silverNoise(sheet*vec2(5.5,5.1)+rope*.73),fine);
     float thread=mix(.5,silverNoise(sheet*vec2(11.3,5.7)+bend*.95),fine*detail);
     vec2 chop=texture2D(cascadeNormal,sheet*vec2(.135,.115)).rg*2.-1.;
     vec2 spray=texture2D(cascadeNormal,sheet*vec2(.68,.46)+14.8).rg*2.-1.;
     float density=coarse*.29+rope*.28+beads*.20+thread*.14+bend*.09+chop.r*.16+spray.g*.16;
     float ridge=smoothstep(.29,.69,density);
     float white=clamp(mix(.18,.41,airborne)+ridge*.55+chop.g*.26+spray.r*.15+(thread-.5)*.19,0.,1.);
     float rim=min(waterSheet.z,1.-waterSheet.z);
     float fray=airborne*(.055+.21*age);
     float lace=smoothstep(.01,.16+fray,rim+(density-.55)*(.12+fray*2.));
     lace*=smoothstep(0.,.095,rim);
     float aerated=smoothstep(.23,.52,density);
     float clear=clearRadius>0.?smoothstep(clearRadius,clearRadius+11.,abs(waterSheet.x)):1.;
     float thinning=mix(.94,.5,smoothstep(.48,.95,age));
     float tail=1.-smoothstep(.71,.98,age+(bend-.5)*.13);
     float foggyWake=1.-smoothstep(0.,9.,cascadeDrift)*smoothstep(.07,.57,age)*.39;
     diffuseColor.a=lace*tail*thinning*mix(.32,1.,aerated)*clear*foggyWake;
     diffuseColor.rgb=mix(vec3(.042,.105,.147),vec3(.64,.696,.728),white);
     vec2 flowSlope=(chop*.34+spray*.23)*(1.-white*.54);
   `,
    );
    frag = patch(
      frag,
      'emissivemap_fragment',
      `#include <emissivemap_fragment>
     totalEmissiveRadiance+=vec3(.354,.375,.39)*white*white;
   `,
    );
    frag = patch(
      frag,
      'roughnessmap_fragment',
      `#include <roughnessmap_fragment>
     roughnessFactor=mix(.14,.64,white);
   `,
    );
    shader.fragmentShader = patch(
      frag,
      'normal_fragment_begin',
      `#include <normal_fragment_begin>
     vec3 deltaX=dFdx(-vViewPosition),deltaY=dFdy(-vViewPosition);
     vec2 dx=dFdx(waterSheet.xy),dy=dFdy(waterSheet.xy);
     vec3 tangentU=deltaX*dy.y-deltaY*dx.y;
     tangentU*=sign(dx.x*dy.y-dx.y*dy.x)*inversesqrt(max(1.e-12,dot(tangentU,tangentU)));
     normal=normalize(normal+tangentU*flowSlope.x+cross(normal,tangentU)*flowSlope.y);
   `,
    );
  };
  m.customProgramCacheKey = () => 'basilica-silver-cascade-v1';
  return m;
}

/** Each stream uses [centre/width, span/width, drop/height]. +X runs
 * across the lip and gravity acts down -Y. The caller owns the returned
 * geometry and material. The shared seconds clock and normal map are borrowed. */
export function createSilverCascade({
  clock,
  ripple,
  width,
  height,
  streams,
  drift = 0,
  clearRadius = 0,
  runout = 22,
}) {
  validate(clock, width, height);
  if (
    !ripple?.isTexture ||
    ![drift, clearRadius, runout].every(Number.isFinite) ||
    clearRadius < 0 ||
    clearRadius >= width * 0.5 ||
    drift < 0 ||
    !Array.isArray(streams) ||
    !streams.length ||
    streams.some(
      (row) =>
        !Array.isArray(row) ||
        row.length !== 3 ||
        !row.every(Number.isFinite) ||
        row[1] <= 0 ||
        row[2] <= 0 ||
        row[2] > 1,
    )
  )
    throw new TypeError('Supply a normal texture and finite stream dimensions');
  const positions = [],
    ends = [],
    strandUV = [],
    uv = [],
    indices = [];
  const columns = 12,
    rows = 58;
  streams.forEach(([center, span, end], n) => {
    const offset = positions.length / 3;
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= columns; i++) {
        const q = j / rows,
          u = i / columns - 0.5,
          down = q * height * end;
        const time = (Math.sqrt(144 + 19.62 * down) - 12) / 9.81;
        const spread = 1 - 0.25 * q + 0.64 * q * q;
        const lateral = width * (center + u * span * spread);
        const corrugation =
          Math.sin(u * 11 + time * 2 + n) * 0.87 +
          Math.sin(u * 28 - time * 1.31 + n * 3.1) * 0.4;
        const x =
          lateral +
          Math.sin(q * (8 + drift) + n * 2) * q * (2 + drift) +
          corrugation * Math.min(1, time) * 0.68;
        const z =
          runout * q * q +
          ((n % 3) - 1) * q * 5 +
          corrugation * (0.17 + Math.min(1, time) * 0.69 + q * 1.9);
        positions.push(x, -down, z);
        ends.push(height * end);
        strandUV.push(i / columns);
        uv.push(lateral, down);
        if (j < rows && i < columns) {
          const a = offset + j * (columns + 1) + i;
          indices.push(
            a,
            a + columns + 1,
            a + 1,
            a + 1,
            a + columns + 1,
            a + columns + 2,
          );
        }
      }
  });
  const geometry = new T.BufferGeometry();
  for (const [name, array, size] of [
    ['position', positions, 3],
    ['uv', uv, 2],
    ['strandEnd', ends, 1],
    ['strandU', strandUV, 1],
  ])
    geometry.setAttribute(name, new T.Float32BufferAttribute(array, size));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += 2;
  return {
    geometry,
    material: createSilverCascadeMaterial({
      clock,
      ripple,
      clearRadius,
      drift,
    }),
  };
}

function sprayMesh(clock, centres, contact) {
  const p = [],
    uv = [],
    source = [],
    seed = [],
    indices = [];
  for (const [i, [x, y, z, size]] of centres.entries()) {
    const n = p.length / 3;
    for (const v of [0, 1])
      for (const u of [0, 1]) {
        p.push(u - 0.5, v - 0.5, 0);
        uv.push(u, v);
        source.push(x, y, z);
        seed.push(i * 0.618, size, 0.76 + ((i * 1.73) % 1) * 0.45);
      }
    indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
  }
  const geometry = new T.BufferGeometry();
  for (const [name, array, size] of [
    ['position', p, 3],
    ['uv', uv, 2],
    ['sprayOrigin', source, 3],
    ['spraySeed', seed, 3],
  ])
    geometry.setAttribute(name, new T.Float32BufferAttribute(array, size));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  // The geometry contains unit cards. Their positions and full projected
  // extents are applied by the shader, so include drift in their culling bound.
  const bounds = new T.Box3(),
    point = new T.Vector3();
  for (const [x, y, z, size] of centres) {
    const margin = size * (contact ? 2.4 : 3);
    bounds.expandByPoint(point.set(x - margin, y - margin, z - margin));
    bounds.expandByPoint(point.set(x + margin, y + margin, z + margin));
  }
  geometry.boundingSphere = bounds.getBoundingSphere(new T.Sphere());
  const material = new T.MeshStandardMaterial({
    color: '#e1e7ed',
    transparent: true,
    depthWrite: false,
    roughness: 0.92,
    emissive: '#717882',
    emissiveIntensity: 0.81,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.waterTime = clock;
    const fields = 'varying vec2 puffUV; varying vec2 lifeSeed;\n';
    const motion = contact
      ? 'vec3(sin(t*5.+spraySeed.x)*.75,sin(t*3.141593)*spraySeed.y*.72,t*spraySeed.y*.83)'
      : 'vec3(sin(t*4.+spraySeed.x)*.32,-t*(.86+t*.71),t*.59)*spraySeed.y';
    let vert =
      fields +
      'uniform float waterTime; attribute vec3 sprayOrigin,spraySeed;\n' +
      shader.vertexShader;
    vert = patch(
      vert,
      'defaultnormal_vertex',
      'vec3 transformedNormal=vec3(0.,0.,1.);',
    );
    vert = patch(
      vert,
      'begin_vertex',
      `
     #include <begin_vertex>
     float t=fract(waterTime*spraySeed.z*${contact ? '.65' : '.37'}+spraySeed.x);
     lifeSeed=vec2(t,spraySeed.x);
     puffUV=uv;
     transformed=sprayOrigin+${motion};
   `,
    );
    shader.vertexShader = patch(
      vert,
      'project_vertex',
      `
     vec4 mvPosition=modelViewMatrix*vec4(transformed,1.);
     float size=length(modelMatrix[0].xyz)*spraySeed.y*(.8+t*.75);
     mvPosition.xy+=position.xy*size;
     gl_Position=projectionMatrix*mvPosition;
   `,
    );
    shader.fragmentShader =
      fields +
      noise +
      patch(
        shader.fragmentShader,
        'map_fragment',
        `
     #include <map_fragment>
     vec2 p=(puffUV-.5)*2.;
     vec2 q=p*2.6+vec2(lifeSeed.y*7.,lifeSeed.x*1.41);
     float cloud=silverNoise(q)*.53+silverNoise(q*2.31)*.31+silverNoise(q*5.17)*.16;
     float body=1.-smoothstep(.07,.98,length(p)+(cloud-.5)*.68);
     float life=sin(lifeSeed.x*3.141593);
     diffuseColor.a=body*life*mix(.36,1.,cloud)*${contact ? '.63' : '.32'};
     diffuseColor.rgb*=.64+cloud*.47;
   `,
      );
  };
  material.customProgramCacheKey = () =>
    'basilica-fall-mist-v1-' + Number(contact);
  return new T.Mesh(geometry, material);
}

/** Aeration relative to a fall crest. clearRadius keeps two side plumes
 * apart. Caller disposes the mesh geometry and material, clock is shared. */
export function createCascadeSpray({
  clock,
  width,
  height,
  clearRadius = 0,
  runout = 22,
}) {
  validate(clock, width, height);
  if (
    !Number.isFinite(runout) ||
    !Number.isFinite(clearRadius) ||
    clearRadius < 0 ||
    clearRadius >= width * 0.5
  )
    throw new RangeError('Keep a finite opening inside the fall');
  const centres = [];
  for (let i = 0; i < 80; i++) {
    const q = 0.048 + (i / 80) * 0.83;
    const span =
      (width * 0.5 - clearRadius) * (0.41 + 0.59 * Math.sin(i * 17.1) ** 2);
    const x = (i % 2 ? 1 : -1) * (span + clearRadius);
    const z = runout * q * q + Math.cos(i * 3.7) * width * 0.069;
    const size =
      width * (0.098 + q * 0.18) * (0.73 + Math.sin(i * 11.93) ** 2 * 0.41);
    centres.push([x, -height * q, z, size]);
  }
  return sprayMesh(clock, centres, false);
}

/** A rolling plume and low bubbles seated on the receiver waterline. */
export function createCascadeFoam({ clock, width, length }) {
  validate(clock, width, length);
  const centres = [];
  for (let i = 0; i < 56; i++) {
    const a = i * 2.399963,
      r = Math.sqrt((i + 0.5) / 56);
    centres.push([
      Math.cos(a) * r * width * 0.46,
      -0.12,
      Math.sin(a) * r * length * 0.47 + r * r * length * 0.11,
      width * (0.14 + 0.24 * (1 - r)),
    ]);
  }
  return sprayMesh(clock, centres, true);
}
