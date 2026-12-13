import * as T from 'three';

function insert(source, chunk, section) {
  const marker = '#include <' + chunk + '>';
  if (!source.includes(marker))
    throw new Error('Expected habitat shader chunk ' + chunk);
  return source.replace(marker, marker + '\n' + section);
}

// The local key stays with the driver. The sun also illuminates the opposite
// side of the cylinder, whose normal points away from that directional light.
export function finishCylinderMaterial(material, { centerY, bounce = 0.32 }) {
  if (!material.isMeshStandardMaterial) return material;
  const previous = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  const radialBounce = { value: bounce };
  material.userData.orielRadialBounce = radialBounce;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.uniforms.orielRadialBounce = radialBounce;
    shader.uniforms.habitatAxisY = { value: centerY };
    shader.vertexShader =
      'varying vec3 orielWorld;\n' +
      insert(
        shader.vertexShader,
        'worldpos_vertex',
        `
    vec4 housing=vec4(transformed,1.);
    #ifdef USE_BATCHING
      housing=batchingMatrix*housing;
    #endif
    #ifdef USE_INSTANCING
      housing=instanceMatrix*housing;
    #endif
    orielWorld=(modelMatrix*housing).xyz;`,
      );
    shader.fragmentShader =
      'varying vec3 orielWorld;uniform float orielRadialBounce,habitatAxisY;\n' +
      insert(
        shader.fragmentShader,
        'lights_fragment_end',
        `
    vec3 radialSun=normalize(vec3(-orielWorld.x,habitatAxisY-orielWorld.y,.001));
    vec3 worldN=inverseTransformDirection(normal,viewMatrix);
    float axialDay=dot(worldN,radialSun);
    float across=smoothstep(220.,1800.,length(vViewPosition));
    float skyIrradiance=orielRadialBounce*(.51+.49*axialDay)+.42*across*max(axialDay,0.);
    reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.868,.687)*skyIrradiance;`,
      );
  };
  material.customProgramCacheKey = () => key + ':inward-day-1';
  return material;
}

const fields = `
  varying vec2 habitatUV;
  varying float groundLevel;
  uniform vec3 landscapeTint;
  uniform sampler2D plantingPlan;
  uniform vec2 cylinderSize;
  float basin(vec2 p, vec4 b){
    float da=(mod(p.x-b.x+3.14159265,6.2831853)-3.14159265)/b.z;
    float dz=(p.y-b.y)/b.w;
    return length(vec2(da,dz))/(1.+.055*sin(dz*15.+da*6.)+.04*sin(dz*27.-da*9.));
  }
  float fieldHash(vec2 p){
    vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));
    v+=dot(v,v.yzx+33.33);
    return fract((v.x+v.y)*v.z);
  }
  float furrowNoise(vec2 p,float period){
    vec2 a=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    vec2 b=vec2(mod(a.x+1.,period),a.y);
    a.x=mod(a.x,period);
    return mix(mix(fieldHash(a),fieldHash(b),f.x),mix(fieldHash(a+vec2(0.,1.)),fieldHash(b+vec2(0.,1.)),f.x),f.y);
  }
`;

const surface = `
 vec2 metres=vec2(hp.x*cylinderSize.x,hp.y);
 vec2 axis=vec2(sin(hp.x),-cos(hp.x));
 float elevation=groundLevel;
 float pixel=max(.001,length(fwidth(metres)));
 float nearField=1.-smoothstep(2.,9.,pixel);
 float lakeMask=1.-smoothstep(.995,1.008,lake);
 float farm=texture2D(plantingPlan,habitatUV).r;
 // A periodic circumferential coordinate closes the plantings around the seam.
 vec2 uvField=vec2(habitatUV.x*53.,metres.y*.011);
 uvField+=.29*sin(uvField.yx*vec2(.32,.355652));
 vec2 cell=floor(uvField);
 vec2 edge=abs(fract(uvField)-.5);
 float rim=max(edge.x,edge.y);
 float crop=fieldHash(cell);
 vec2 grove=vec2(habitatUV.x*1150.,metres.y*.183)+axis*6.;
 float canopy=furrowNoise(grove,1150.)+.38*furrowNoise(grove*3.,3450.);
 float cover=furrowNoise(grove*.08,92.)+.19*canopy;
 float groveMask=smoothstep(.44,.73,cover+.22*smoothstep(.39,.48,rim));
 float contour=elevation*.072+cover*.44;
 float band=abs(fract(contour)-.5);
 float stepAA=max(.016,fwidth(contour));
 float bank=(1.-smoothstep(.016,.063+stepAA,band))*(1.-smoothstep(.035,.46,stepAA));
 vec3 land=mix(vec3(.085,.155,.049),vec3(.254,.287,.094),crop*.58+.21*cover);
 vec3 woodland=mix(vec3(.012,.05,.027),vec3(.118,.23,.045),smoothstep(.38,1.16,canopy));
 land=mix(land,woodland,groveMask);
 vec2 lanes=abs(fract(uvField*vec2(24.,18.))-.5);
 float rows=mix(lanes.x,lanes.y,step(.5,crop));
 vec3 parcel=mix(vec3(.068,.146,.024),vec3(.413,.343,.121),crop*crop);
 parcel*=.84+nearField*(rows-.25)*.68;
 parcel=mix(parcel,woodland,smoothstep(.415,.47,rim));
 parcel=mix(parcel,vec3(.47,.35,.18),.64*smoothstep(.484,.5,rim)*nearField);
 land=mix(land,parcel,farm);
 float slope=1.-abs(dot(inverseTransformDirection(normalize(vNormal),viewMatrix).xy,axis));
 land=mix(land,vec3(.445,.329,.204)*(.67+canopy*.36),smoothstep(.055,.245,slope)*.84);
 land*=.67+.39*canopy+.13*cover-.24*bank;
 float beach=(1.-smoothstep(1.,1.044,lake));
 land=mix(land,vec3(.58,.459,.287)*(.58+.43*canopy),beach*.91);
 vec3 water=mix(vec3(.005,.097,.14),vec3(.014,.298,.291),smoothstep(.26,1.04,lake+.085*cover));
 water=mix(water,vec3(.16,.472,.406),smoothstep(.925,1.,lake)*.69);
 float wind=furrowNoise(vec2(grove.x*3.,metres.y*.081+cover*2.),3450.);
 float ruffle=furrowNoise(vec2(grove.x*6.,metres.y*.29+wind*4.),6900.);
 float sunPath=smoothstep(.79,.98,ruffle*.64+wind*.36);
 water*=.72+.21*cover+.11*canopy+nearField*(.22*wind+.21*ruffle-.165);
 water+=vec3(.32,.38,.31)*nearField*sunPath;
 diffuseColor.rgb*=landscapeTint*mix(land,water,lakeMask);
`;

const waterNormal = `
  vec2 phase=vec2((axis.x-axis.y)*cylinderSize.x,metres.y);
  float high=1.-smoothstep(.34,1.58,pixel);
  vec2 ripple=vec2(sin(phase.x*.48+phase.y*.27+cover*7.),cos(phase.x*.39+phase.y*.71))*nearField;
  ripple+=high*vec2(sin(phase.x*1.7-phase.y*2.46),cos(phase.x*2.31+phase.y*.95));
  vec3 tangent=vec3(-axis.y,axis.x,0.);
  vec3 bump=tangent*ripple.x+vec3(0.,0.,ripple.y);
  normal=normalize(normal+mat3(viewMatrix)*bump*(.028*lakeMask));`;

/** A shared UV domain for terraced land and lakes on the inner cylinder.
 * Basins are angular centre, axial centre, angular radius, axial radius.
 * A consumer can provide a red-channel crop mask after reserving its route. */
export function createCylindricalLandscape({
  radius,
  centerY,
  halfLength,
  basins,
}) {
  const material = finishCylinderMaterial(
    new T.MeshStandardMaterial({ vertexColors: false, roughness: 0.86 }),
    { centerY, bounce: 0.24 },
  );
  const plan = { value: null };
  material.userData.plantingPlan = plan;
  material.userData.landscapeTint = { value: new T.Color(1, 1, 1) };
  const compile = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.uniforms.plantingPlan = plan;
    shader.uniforms.landscapeTint = material.userData.landscapeTint;
    shader.uniforms.cylinderSize = { value: new T.Vector2(radius, halfLength) };
    shader.uniforms.reservoirs = {
      value: basins.map((b) => new T.Vector4(...b)),
    };
    shader.vertexShader =
      'uniform vec2 cylinderSize;uniform float habitatAxisY;varying float groundLevel;varying vec2 habitatUV;\n' +
      insert(
        shader.vertexShader,
        'uv_vertex',
        'habitatUV=uv;groundLevel=cylinderSize.x-length(position.xy-vec2(0.,habitatAxisY));',
      );
    const mask =
      'vec2 hp=vec2(habitatUV.x*6.2831853,(habitatUV.y*2.-1.)*cylinderSize.y);float lake=10.;' +
      basins
        .map((_, i) => 'lake=min(lake,basin(hp,reservoirs[' + i + ']));')
        .join('\n');
    let f =
      fields +
      'uniform vec4 reservoirs[' +
      basins.length +
      '];\n' +
      shader.fragmentShader;
    f = insert(f, 'color_fragment', mask + surface);
    f = insert(
      f,
      'roughnessmap_fragment',
      'roughnessFactor=mix(.93,.185,lakeMask);',
    );
    f = insert(f, 'metalnessmap_fragment', 'metalnessFactor=.29*lakeMask;');
    f = insert(
      f,
      'lights_fragment_maps',
      '#if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)\nradiance*=mix(1.,4.35,lakeMask);\n#endif',
    );
    shader.fragmentShader = insert(f, 'normal_fragment_maps', waterNormal);
  };
  material.customProgramCacheKey = () =>
    key + '-planted-slope-' + basins.length;
  return material;
}
