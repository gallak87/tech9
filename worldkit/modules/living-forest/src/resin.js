import * as T from 'three';

// The origin is the foot of the inner face of a 1.5 x 1.2 m cast rail.
// The shoulder hooks over the side of the slab, leaving the apron clear.
export function createResinClampGeometry() {
  const profile = [
    [0.16, 0.91],
    [0.16, 1.58],
    [0.4, 1.86],
    [1.45, 1.86],
    [1.88, 1.54],
    [1.88, -1.24],
    [1.55, -1.76],
    [1.31, -1.38],
    [1.31, 0.91],
  ];
  const positions = [];
  const ring = (z, bevel) =>
    profile.map(([x, y]) => [
      T.MathUtils.lerp(x, 1.48, bevel),
      y > 0.92 ? y - bevel : y + bevel,
      z,
    ]);
  const sections = [
    ring(-2.25, 0.21),
    ring(-1.8, 0),
    ring(1.8, 0),
    ring(2.25, 0.21),
  ];
  for (let j = 1; j < sections.length; j++) {
    const a = sections[j - 1],
      b = sections[j];
    for (let i = 0; i < a.length; i++) {
      const next = (i + 1) % a.length;
      positions.push(
        ...a[i],
        ...b[i],
        ...a[next],
        ...a[next],
        ...b[i],
        ...b[next],
      );
    }
  }
  const cap = sections[0];
  for (const [a, b, c] of T.ShapeUtils.triangulateShape(
    cap.map(([x, y]) => new T.Vector2(x, y)),
    [],
  )) {
    positions.push(...cap[c], ...cap[b], ...cap[a]);
    const end = sections.at(-1);
    positions.push(...end[a], ...end[b], ...end[c]);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function patch(shader, anchor, replacement) {
  if (!shader.includes(anchor))
    throw new Error('Missing resin shader anchor ' + anchor);
  return shader.replace(anchor, replacement);
}

const grain = `
  varying vec3 vResinP;
  float hashCast(vec2 p) {
    vec3 a = fract(p.xyx * vec3(.1031,.103,.0973));
    a += dot(a, a.yzx + 33.33);
    return fract((a.x+a.y)*a.z);
  }
  float castNoise(vec2 p) {
    vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hashCast(i),hashCast(i+vec2(1.,0.)),f.x),
               mix(hashCast(i+vec2(0.,1.)),hashCast(i+1.),f.x),f.y);
  }
  // Integrate a narrow inlay over the pixel footprint at grazing angles.
  float stripCast(float d,float radius,float width) {
    float w=max(width,.0001);
    return clamp((radius-abs(d))/w+.5,0.,min(1.,2.*radius/w));
  }
  vec3 resinShoulder(vec3 radiance, float limit) {
    return radiance/(1.+max(max(radiance.r,radiance.g),radiance.b)/limit);
  }
`;
const body = `
  float x=abs(vResinP.x);
  float s=vResinP.z;
  float dx=fwidth(vResinP.x), ds=fwidth(s);
  float joint=(fract(s/resinSpan)-.5)*resinSpan;
  vec2 p=vResinP.xz;
  float warp=castNoise(p*vec2(.28,.081));
  float swirl=castNoise(p*vec2(.72,.20)+2.6*warp);
  float thread=castNoise(p*vec2(9.4,4.2)+warp*9.+swirl*6.);
  float grainAmount=1.-smoothstep(.045,.22,dx+.45*ds);
  diffuseColor.rgb*=.72+warp*.23+swirl*.23+grainAmount*(thread-.5)*.18;
  vec3 castLight=vec3(0.);
  float castPolish=0.;
`;

const deckFinish = `
  float edge=resinHalfWidth-x;
  float band=abs(x-resinLane.x)-resinLane.y;
  castPolish=1.-smoothstep(-.02,.02+dx,band);
  float reveal=stripCast(band,.032,dx);
  float wire=stripCast(band-.092,.019,dx);
  float seat=stripCast(joint,.13,ds);
  float jointLine=stripCast(joint,.047,ds);
  float brass=stripCast(abs(joint)-.135,.026,ds);
  float rim=stripCast(edge-.56,.106,dx);
  float trim=stripCast(edge-.56,.29,dx);
  float guard=1.-smoothstep(.3,2.4,edge);
  // Dark bed under the edge guide and a flush bronze spline at every joint.
  diffuseColor.rgb *= mix(vec3(1.),vec3(1.13,1.3,1.26),castPolish);
  diffuseColor.rgb *= (1.-.32*guard)*(1.-.43*reveal)*(1.-.55*seat);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.027,.012),max(jointLine,trim)*.9);
  diffuseColor.rgb+=vec3(.26,.15,.056)*(.7*wire+brass);
  float light=1.-.86*stripCast(joint,.34,ds);
  castLight+=vec3(1.95,.95,.23)*rim*light + vec3(.15,.057,.005)*guard;
`;

const deckDepth = `
  vec3 lateral=normalize(vCastAcross);
  vec3 along=normalize(cross(lateral,normal));
  vec3 refracted=refract(-normalize(vViewPosition),normal,.675);
  vec2 ray=vec2(dot(refracted,lateral),dot(refracted,along));
  // Occluded growth bands inside the pour. The polished surface remains
  // opaque and can borrow the scene probe without a refraction target.
  vec3 inclusions=vec3(0.);
  float detail=1.-smoothstep(.48,2.4,ds);
  for (int i=0;i<6;i++) {
    if (float(i)>=resinLayers) break;
    float z=3.4*(float(i)+.5)/resinLayers;
    vec2 q=p+ray*z;
    float vein=sin(q.x*.93+1.54*sin(q.y*.27+z*.53)+swirl*1.5)+.26*cos(q.y*.61+z);
    float mist=.5+.5*sin(vein*5.9+z+warp*3.);
    float silk=stripCast(vein,.041,.04+fwidth(vein));
    vec2 cell=q*vec2(1.6,1.1)+z*3.9;
    float seed=hashCast(floor(cell));
    vec2 center=fract(cell)-vec2(.28+.43*seed,.46);
    float fleck=stripCast(length(center)-.078,.025,dx+ds)*step(.91,seed);
    inclusions+=vec3(1.,.54,.12)*exp(-vec3(.28,.54,1.08)*z)*(silk*.51+fleck*.86+.145*mist*mist);
  }
  inclusions*=detail*(.72+.58*guard)/resinLayers;
  diffuseColor.rgb+=inclusions;
  castLight+=inclusions*.57;
  // Cool sky bouncing off the coating at grazing angles over a warm substrate.
  float glancing=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
  diffuseColor.rgb*=1.-.28*glancing;
  castLight+=vec3(.018,.031,.057)*glancing;
  float transverse=stripCast(abs(joint)-.087,.049,ds)*sign(joint);
  float bevel=stripCast(abs(band)-.06,.04,dx)*sign(band)*sign(vResinP.x);
  normal=normalize(normal+along*.075*transverse+lateral*(.06*bevel+.008*(swirl-.5)));
`;
const wallFinish = `
  float y=vResinP.y;
  float dy=fwidth(y);
  float trim=stripCast(y-.91,.105,dy);
  float line=stripCast(y-.92,.033,dy);
  float socket=stripCast(joint,2.15,ds);
  float base=1.-smoothstep(.11,.5,y);
  float layered=.5+.5*sin(y*15.+warp*2.4+s*.14);
  diffuseColor.rgb*=mix(vec3(.38,.48,.42),vec3(1.25,1.29,1.04),1.-base);
  diffuseColor.rgb*=1.-.4*socket;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.062,.042,.023),trim);
  diffuseColor.rgb+=vec3(.078,.036,.01)*layered;
  castLight+=vec3(.55,.25,.045)*line;
`;
const sideFinish = `
  float y=vResinP.y;
  float dy=fwidth(y);
  float window=stripCast(y+1.37,.19,dy)*stripCast(joint,3.55,ds);
  float bed=stripCast(y+1.37,.43,dy);
  float layer=.5+.5*sin(y*10.+swirl*1.5);
  diffuseColor.rgb*=(.57+.35*layer)*(1.-.56*bed);
  diffuseColor.rgb*=1.-.6*stripCast(joint,.19,ds);
  float trim=(1.-smoothstep(-4.2,-3.5,y))*stripCast(x-10.,.44,dx);
  diffuseColor.rgb*=1.-.68*trim;
  castLight+=vec3(1.8,.68,.095)*(window+.18*trim*stripCast(x-10.,.081,dx));
`;
const sapFinish = `
  float t=resinTime*.5;
  float swirlPhase=s*.48-t+warp*3.1+sin(vResinP.x*1.1+swirl*2.);
  float current=pow(.5+.5*sin(swirlPhase),6.);
  vec2 drift=p*vec2(1.76,.23)+vec2(warp*1.45+sin(swirlPhase)*.16,-.21*t);
  float eddy=castNoise(drift);
  float eddyFine=castNoise(drift*2.7+vec2(swirl,eddy));
  float streak=stripCast(eddy+swirl*.31+eddyFine*.28-.9,.038,.14+fwidth(eddy));
  float pool=current*.42+streak*eddyFine*.36+eddy*.11+eddyFine*.09;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.46,.125,.013),pool*.79);
  castLight+=vec3(.14,.039,.006)*pool;
`;
const clampFinish = `
  varying vec3 vClampP;
`;

// Both the rail trim and the socket lights follow the same casting pitch.
function fitClamp(material) {
  material.customProgramCacheKey = () => 'forest-bronze-saddle-v1';
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      clampFinish +
      patch(
        shader.vertexShader,
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vClampP=position;',
      );
    shader.fragmentShader =
      clampFinish +
      patch(
        shader.fragmentShader,
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float tip=abs(vClampP.z);
      float trim=1.-smoothstep(.073,.092,abs(tip-1.31));
      float cap=smoothstep(1.56,1.8,vClampP.y);
      float notch=abs(vClampP.x-.91);
      float plate=max(notch-.373,tip-1.13);
      float seat=1.-smoothstep(-.02,.02+fwidth(plate),plate);
      float bolt=length(vec2(notch-.29, tip-1.56));
      float fastener=1.-smoothstep(.072,.074+fwidth(bolt),bolt);
      float slot=max(abs(vClampP.y-1.43)-.079,tip-1.);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.65,.36,.12),max(trim,.4*cap));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.032,.037,.039),max(cap*seat,fastener));
      diffuseColor.rgb+=vec3(.28,.21,.094)*fastener*(1.-smoothstep(.032,.055,bolt));
      diffuseColor.rgb*=.31+.69*smoothstep(-.76,1.14,vClampP.y);
      diffuseColor.rgb*=.22+.78*smoothstep(.025,.08,slot);
      float glow=1.-smoothstep(-.025,.025+fwidth(slot),slot);
      totalEmissiveRadiance+=vec3(2.,1.17,.32)*glow;
    `,
      );
  };
}

function finish(material, role, uniforms) {
  const deck = role === 'deck',
    sap = role === 'sap';
  const effect = {
    deck: deckFinish,
    side: sideFinish,
    rail: wallFinish,
    sap: sapFinish,
  }[role];
  material.customProgramCacheKey = () => 'forest-resin-v1-' + role;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader =
      `
      varying vec3 vResinP;
      ${deck ? 'attribute vec3 resinAcross; varying vec3 vCastAcross;' : ''}
      attribute vec2 roadCoord;
      ${!deck && !sap ? 'attribute float castHeight;' : ''}
    ` +
      patch(
        shader.vertexShader,
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      ${deck ? 'vCastAcross=normalMatrix*resinAcross;' : ''}
      vResinP=${sap || deck ? 'vec3(roadCoord.y,0.,roadCoord.x)' : 'vec3(roadCoord.y,castHeight,roadCoord.x)'};
    `,
      );
    let fragment =
      grain +
      `
      uniform float resinHalfWidth, resinSpan, resinLayers, resinTime;
      uniform vec2 resinLane;
      ${deck ? 'varying vec3 vCastAcross;' : ''}
    ` +
      shader.fragmentShader;
    fragment = patch(
      fragment,
      '#include <color_fragment>',
      '#include <color_fragment>\n' + body + effect,
    );
    fragment = patch(
      fragment,
      '#include <roughnessmap_fragment>',
      `
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor*(.8+.32*swirl+.16*thread)-.075*castPolish,.12,.95);
    `,
    );
    if (deck)
      fragment = patch(
        fragment,
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\n' + deckDepth,
      );
    fragment = patch(
      fragment,
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance+=castLight;',
    );
    fragment = patch(
      fragment,
      'vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;',
      'vec3 totalSpecular = resinShoulder(reflectedLight.directSpecular + reflectedLight.indirectSpecular*vec3(1.08,1.38,1.74), .52);',
    );
    shader.fragmentShader = patch(
      fragment,
      '( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat',
      'resinShoulder((clearcoatSpecularDirect + clearcoatSpecularIndirect*vec3(1.08,1.31,1.66)) * material.clearcoat, .27)',
    );
  };
}

export function createResinMaterials({
  shape = false,
  halfWidth = 14,
  jointSpacing = 20,
  laneCenter = 5,
  laneWidth = 3.6,
} = {}) {
  const uniforms = {
    resinHalfWidth: { value: halfWidth },
    resinSpan: { value: jointSpacing },
    resinLane: { value: new T.Vector2(laneCenter, laneWidth * 0.5) },
    resinLayers: { value: 6 },
    resinTime: { value: 0 },
  };
  const resin = (role, name, color, neutral, roughness, clearcoat) => {
    const material = new T.MeshPhysicalMaterial({
      name,
      color: shape ? neutral : color,
      roughness,
      clearcoat: shape ? 0 : clearcoat,
      clearcoatRoughness: role === 'sap' ? 0.112 : 0.156,
      metalness: 0.035,
      specularIntensity: 0.86,
      specularColor: 0xffecdb,
      emissive: shape ? 0 : 0x562006,
      emissiveIntensity: 0.105,
    });
    if (!shape) finish(material, role, uniforms);
    return material;
  };
  const amber = resin(
    'deck',
    'Polished amber',
    0xa95b17,
    0x88959c,
    0.235,
    0.65,
  );
  const milk = resin(
    'deck',
    'Clouded honey resin',
    0xac7642,
    0xc1c9cc,
    0.315,
    0.49,
  );
  const smoked = resin('deck', 'Smoked resin', 0x693919, 0x7b8b90, 0.365, 0.37);
  const core = resin(
    'side',
    'Deep amber cast',
    0xbb641a,
    0x7b8b90,
    0.315,
    0.37,
  );
  const curb = resin('rail', 'Amber curb', 0xad601b, 0xc1c9cc, 0.275, 0.45);
  const sap = resin('sap', 'Flowing caramel', 0x50200a, 0x7b8b90, 0.19, 0.68);
  const sapEdge = new T.MeshStandardMaterial({
    name: 'Pale gold sap margins / dry resin guidance',
    color: 0xffe5a0,
    emissive: 0xe8a329,
    emissiveIntensity: 0.45,
    roughness: 0.45,
  });
  const clamp = new T.MeshStandardMaterial({
    name: 'Cast bronze and darkened brass',
    color: 0x5f4d40,
    metalness: 0.56,
    roughness: 0.34,
  });
  if (!shape) fitClamp(clamp);
  const guide = new T.MeshStandardMaterial({
    color: 0xf2deb0,
    emissive: 0xcaa261,
    emissiveIntensity: shape ? 0 : 0.24,
    roughness: 0.78,
  });
  const materials = {
    amber,
    milk,
    smoked,
    core,
    curb,
    sap,
    sapEdge,
    clamp,
    guide,
  };
  let disposed = false;
  return {
    ...materials,
    setReflection(texture) {
      if (shape || disposed) return;
      for (const material of [amber, milk, smoked, core, curb, sap, clamp]) {
        material.envMap = texture;
        material.envMapIntensity = 1.14;
        material.needsUpdate = true;
      }
    },
    update({ time = 0, quality = 'high', reducedMotion = false } = {}) {
      uniforms.resinTime.value = reducedMotion ? 0 : time;
      uniforms.resinLayers.value = quality === 'low' ? 3 : 6;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const material of Object.values(materials)) material.dispose();
    },
  };
}
