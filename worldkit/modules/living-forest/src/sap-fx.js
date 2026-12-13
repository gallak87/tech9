import * as T from 'three';

function patch(shader, anchor, code) {
  const marker = '#include <' + anchor + '>';
  if (!shader.includes(marker))
    throw new Error('Missing sap shader chunk ' + marker);
  return shader.replace(marker, marker + '\n' + code);
}

// Amber at the thin edges, burnt caramel along the longer optical path.
// A narrow amber return on the transmitted side keeps the dark underside
// legible without a transmission pass or a copy of the scene.
const scattering = `
  vec3 sapEye=normalize(vViewPosition);
  float sapFresnel=1.-clamp(abs(dot(normal,sapEye)),0.,1.);
  vec3 sapRay=reflect(-sapEye,normal);
  float sapGleam=pow(max(0.,dot(sapRay,normalize(vec3(-.73,.66,.28)))),50.);
  float sapAmber=sapFresnel*sapFresnel;
  totalEmissiveRadiance+=vec3(.54,.175,.016)*sapAmber
    +vec3(1.18,.86,.43)*sapGleam;
`;

/** Opaque amber glass finish for small pendant drops and strands. */
export function createSapMaterial() {
  const material = new T.MeshPhysicalMaterial({
    name: 'Sap / pendant amber',
    color: 0xd46b09,
    emissive: 0xff7b0b,
    emissiveIntensity: 0.13,
    metalness: 0,
    roughness: 0.19,
    clearcoat: 0.88,
    clearcoatRoughness: 0.12,
    envMapIntensity: 0.72,
  });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = patch(
      shader.fragmentShader,
      'emissivemap_fragment',
      scattering,
    );
  };
  return material;
}

const noise = `
  float sapHash(vec2 p) {
    vec3 k=fract(p.xyx*vec3(.1031,.11369,.13787));
    k+=dot(k,k.yzx+19.19);
    return fract((k.x+k.y)*k.z);
  }
  float sapNoise(vec2 p) {
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(sapHash(i),sapHash(i+vec2(1.,0.)),f.x),
      mix(sapHash(i+vec2(0.,1.)),sapHash(i+1.),f.x),f.y);
  }`;

const wetting = `
  // A pinned wet boundary with a moving current inside it. The narrow
  // threads shear toward -Z and descend the skin instead of scrolling UVs.
  float level=(sapLocal.y-sapLower)/sapHeight;
  float broad=sapNoise(sapLocal.xz*vec2(1.9,1.1));
  float drift=sapLocal.z+.67*sapFilmTime+.58*sapLocal.y;
  float across=sapLocal.x+.23*broad+.05*sin(drift*2.3);
  float fold=sapNoise(vec2(across*6.1,drift*.91));
  float thread=sapNoise(vec2(across*17.8,drift*1.72)+fold*.56);
  float runnel=.72*fold+.28*thread;
  float ridge=smoothstep(.18,.63,abs(sapLocal.x)+.16*smoothstep(1.2,2.5,abs(sapLocal.z)));
  float wetFront=.105+.29*broad+.46*runnel-.23*(1.-ridge);
  float thin=wetFront-level;
  float edge=1.-smoothstep(0.,.073,abs(thin));
  float density=smoothstep(-.035,.067,thin)*smoothstep(.21,.45,broad+.39*runnel);
  float bead=smoothstep(.68,.84,thread)*smoothstep(.27,.56,fold);
  float sapBump=.017*edge+.014*fold+.022*bead;
  diffuseColor.a*=density*(.46+.45*fold+.24*edge);
  diffuseColor.rgb=mix(vec3(.115,.014,.0011),vec3(.72,.164,.007),
    clamp(.06+.59*runnel+.38*edge+.26*bead,0.,1.));
`;

const relief = `
  vec3 sapX=dFdx(-vViewPosition),sapY=dFdy(-vViewPosition);
  vec3 sx=cross(sapY,normal),sy=cross(normal,sapX);
  float sapDet=dot(sapX,sx)*faceDirection;
  normal=normalize(max(.00000001,abs(sapDet))*normal-sign(sapDet)*
    (dFdx(sapBump)*sx+dFdy(sapBump)*sy));
  if(diffuseColor.a<.025)discard;
`;

/** Apply to a duplicate of an opaque surface. Coordinates are in metres,
 * +Y up and -Z downstream. Borrowed Three uniforms describe the clock in
 * seconds, world-to-object matrix, bottom height and vertical span. */
export function createSapCoatingMaterial({
  time = { value: 0 },
  inverse = { value: new T.Matrix4() },
  lower = { value: 0 },
  height = { value: 1 },
} = {}) {
  if (
    !inverse?.value?.isMatrix4 ||
    ![time?.value, lower?.value, height?.value].every(Number.isFinite) ||
    height.value <= 0
  )
    throw new TypeError(
      'Sap coating requires a local matrix, finite clock, base and positive height',
    );
  const material = new T.MeshPhysicalMaterial({
    name: 'Sap / moving amber film',
    emissive: 0xe96708,
    emissiveIntensity: 0.105,
    roughness: 0.205,
    metalness: 0,
    clearcoat: 0.68,
    clearcoatRoughness: 0.145,
    transparent: true,
    opacity: 0.91,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      sapFilmTime: time,
      sapInverse: inverse,
      sapLower: lower,
      sapHeight: height,
    });
    shader.vertexShader =
      'uniform mat4 sapInverse; varying vec3 sapLocal;\n' +
      patch(
        shader.vertexShader,
        'begin_vertex',
        `
      sapLocal=(sapInverse*modelMatrix*vec4(position,1.)).xyz;
      transformed+=normal*.008;`,
      );
    let fragment =
      `uniform float sapFilmTime,sapLower,sapHeight;
      varying vec3 sapLocal;\n` +
      noise +
      '\n' +
      patch(shader.fragmentShader, 'color_fragment', wetting);
    fragment = patch(fragment, 'normal_fragment_maps', relief);
    shader.fragmentShader = patch(
      fragment,
      'emissivemap_fragment',
      scattering +
        `
      totalEmissiveRadiance+=vec3(.32,.106,.008)*(edge+.72*bead);
    `,
    );
  };
  return material;
}

/** A shallow collecting meniscus on a UV-mapped surface. The material
 * borrows a seconds clock and exposes local right and forward uniforms. */
export function createSapPoolMaterial({ time = { value: 0 } } = {}) {
  if (!Number.isFinite(time?.value))
    throw new TypeError('Supply a finite sap clock');
  return new T.ShaderMaterial({
    name: 'Sap / gathering meniscus',
    uniforms: {
      sapTime: time,
      resinRight: { value: new T.Vector3(1, 0, 0) },
      resinForward: { value: new T.Vector3(0, 0, 1) },
    },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    vertexShader: `
      varying vec2 poolUv;
      varying vec3 poolWorld,poolUp;
      void main(){
        poolUv=uv;
        vec4 world=modelMatrix*vec4(position,1.);
        poolWorld=world.xyz;
        poolUp=normalize(mat3(modelMatrix)*normal);
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:
      noise +
      `
      uniform vec3 resinRight,resinForward;
      uniform float sapTime;
      varying vec2 poolUv;
      varying vec3 poolWorld,poolUp;
      void main(){
        vec2 p=poolUv*2.-1.;
        vec2 current=vec2(p.x,p.y+sapTime*.19);
        float body=sapNoise(current*vec2(5.,2.));
        float eddy=sapNoise(current*vec2(19.,7.)+body);
        float radius=length(p);
        float skin=.72+.165*body+.097*eddy-radius-.072*p.y;
        float coverage=smoothstep(0.,.072,skin);
        if(coverage<.02)discard;
        float rim=1.-smoothstep(.0,.085,abs(skin-.061));
        float curl=pow(.5+.5*sin(skin*42.+body*4.+sapTime*2.4),8.)*(1.-smoothstep(.04,.38,skin));
        vec3 n=normalize(poolUp+(resinRight*p.x+resinForward*p.y)*(.37*rim+.17*curl+.13*eddy));
        vec3 v=normalize(cameraPosition-poolWorld);
        float shine=pow(max(dot(n,normalize(v+normalize(vec3(-.62,.55,-.48)))),0.),42.);
        vec3 c=mix(vec3(.08,.009,.001),vec3(.355,.072,.003),body*.7+eddy*.24);
        c+=vec3(.42,.134,.016)*(rim*eddy+curl*.43)+vec3(.68,.43,.21)*shine;
        gl_FragColor=vec4(c,coverage*.59);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
