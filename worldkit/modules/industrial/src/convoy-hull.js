// Local metres survive merged primitives, instance motion and camera rebasing.
// Sample wear at two scales. The larger sample follows the direction of runoff.
const plating = `
#ifndef CONVOY_WHEEL
vec3 armourNormal=abs(cross(dFdx(industrialLocal),dFdy(industrialLocal)));
vec2 plateP=armourNormal.y>max(armourNormal.x,armourNormal.z)?industrialLocal.zx:
  (armourNormal.x>armourNormal.z?industrialLocal.zy:industrialLocal.xy);
vec2 plateFoot=max(fwidth(plateP),vec2(.002));
float platePixel=max(plateFoot.x,plateFoot.y);
float plateNear=1.-smoothstep(.6,3.2,platePixel);
float plateFine=1.-smoothstep(.15,.85,platePixel);
float plateCloud=industrialNoise(plateP*.058+vec2(143.8,7.2));
float plateDust=industrialNoise(plateP*vec2(.58,.082)+18.6);
float plateDrip=texture2D(industrialDetail,plateP/vec2(12.,59.)+.38).r;
#ifdef CONVOY_ENAMEL
  float platePits=1.-smoothstep(.26,.61,min(detailLuma,plateDrip));
#else
  float platePits=smoothstep(.23,.51,max(detailLuma,plateDrip));
#endif
float plateRelief=0.;
#ifdef CONVOY_ALLOY
  float burnish=plateDust*.29+platePits*.32;
  diffuseColor.rgb*=mix(vec3(.72,.61,.5),vec3(1.31,1.28,1.22),plateCloud+burnish);
  roughnessFactor=clamp(roughnessFactor+.12-burnish*.53,.22,.7);
#else
  // Split each course at a different station. Worn rims, bolt seats and
  // runoff use the resulting physical distance to the nearest cut edge.
  vec2 course=plateP+vec2(4.3,-1.6);
  vec2 bay=floor(course/vec2(32.,10.8));
  vec2 p=mod(course,vec2(32.,10.8));
  float split=10.+12.*industrialHash(bay+137.);
  float flank=step(split,p.x);
  float span=mix(split,32.-split,flank);
  p.x-=split*flank;
  float patina=industrialHash(bay*2.+vec2(flank,0.));
  vec2 edge=min(p,vec2(span,10.8)-p);
  float rim=min(edge.x,edge.y);
  vec2 reveal=(1.-smoothstep(vec2(.02),vec2(.14)+plateFoot*.53,edge))*
    min(vec2(1.),vec2(.31)/plateFoot);
  float cut=max(reveal.x,reveal.y)*plateNear;
  float roll=(1.-smoothstep(.08,.41+platePixel*.45,rim))*plateNear;
  float socket=length(edge-vec2(.68,.74));
  float bolt=(1.-smoothstep(.12,.32+platePixel*.45,socket))*plateFine;
  float pin=(1.-smoothstep(.04,.13+platePixel*.32,socket))*plateFine;
  float leak=(1.-smoothstep(.12,.58,abs(edge.x-.68)))*
      smoothstep(6.,10.,p.y)*step(p.y,10.1)*plateFine;
  float stain=max(leak,(1.-smoothstep(0.,3.8,rim))*(.18+.73*plateDust+.25*plateCloud));
  float scour=clamp(platePits*.58+roll*.54+bolt*.85,0.,1.);
  float salt=smoothstep(.35,.86,plateDust+.15*platePits);
  float shadow=1.-.77*cut-.19*bolt;
  float exposed=clamp(roll-cut*.85+pin,0.,1.);
  #ifdef CONVOY_ENAMEL
    diffuseColor.rgb*=.72+.23*plateCloud+.22*patina;
    diffuseColor.rgb*=1.-vec3(.36,.46,.56)*clamp(stain*.69+salt*.27+platePits*.35,0.,1.);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.106,.074),scour*.79);
    diffuseColor.rgb+=exposed*vec3(.17,.14,.095);
    roughnessFactor=clamp(roughnessFactor+.06+salt*.10+stain*.17-exposed*.24,.31,.83);
  #else
    diffuseColor.rgb*=.9+.4*plateCloud+.48*patina;
    diffuseColor.rgb+=vec3(.064,.052,.038)*(stain*.42+salt*.25+scour*.94);
    diffuseColor.rgb+=exposed*vec3(.093,.076,.058);
    roughnessFactor=clamp(roughnessFactor+.12+salt*.08-exposed*.28,.28,.78);
    // Deep louvres inside a cast return, on selected machinery bays.
    float inset=min(edge.x-1.5,edge.y-2.1);
    float vent=step(.68,patina)*smoothstep(-.18,.05+platePixel*.35,inset)*plateNear;
    float blade=sin((p.y-.18)*7.)*(1.-smoothstep(.24,.84,plateFoot.y));
    diffuseColor.rgb*=1.-vent*.74;
    diffuseColor.rgb+=vec3(.075,.072,.061)*vent*smoothstep(.26,.93,blade);
    plateRelief+=vent*(blade*.066-.125);
  #endif
  #ifdef CONVOY_FREIGHT
    float phase=abs(fract(plateP.x/1.82+.32)-.5);
    float rib=(1.-smoothstep(.085,.17+plateFoot.x*.14,phase))*
      (1.-smoothstep(.37,1.3,plateFoot.x))*smoothstep(.18,.7,rim);
    diffuseColor.rgb*=1.-rib*.45;
    plateRelief-=rib*.122;
  #endif
  diffuseColor.rgb*=shadow;
  plateRelief-=cut*.094+roll*.034+bolt*.091-pin*.085;
  metalnessFactor=mix(metalnessFactor,.78,scour*.75);
#endif
#endif
`;

// Three's bump-map path is optional. Apply the signed relief after the
// substrate's normal detail, independent of whether the mesh supplies UVs.
const bevels = `
#if !defined(CONVOY_WHEEL) && !defined(CONVOY_ALLOY)
{
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
  vec3 a=cross(dy,normal),b=cross(normal,dx);
  float determinantPlate=dot(dx,a);
  vec3 gradient=(a*dFdx(plateRelief)+b*dFdy(plateRelief))*
    sign(determinantPlate)/max(abs(determinantPlate),.00000001);
  normal=normalize(normal-gradient*inversesqrt(1.+dot(gradient,gradient)));
}
#endif
`;
const kinds = {
  armour: { CONVOY_ENAMEL: 1 },
  freight: { CONVOY_ENAMEL: 1, CONVOY_FREIGHT: 1 },
  machinery: {},
  alloy: { CONVOY_ALLOY: 1 },
};

function after(shader, chunk, source) {
  const token = '#include <' + chunk + '>';
  if (!shader.includes(token))
    throw new Error('Missing convoy shader chunk ' + token);
  return shader.replace(token, token + '\n' + source);
}

/** Bind after an industrial part finish. No textures or geometry are owned. */
export function bindConvoyHull(material, kind = 'armour') {
  if (!Object.hasOwn(kinds, kind))
    throw new TypeError('Unknown convoy hull surface');
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.defines = { ...material.defines, ...kinds[kind] };
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    shader.fragmentShader = after(
      shader.fragmentShader,
      'metalnessmap_fragment',
      plating,
    );
    shader.fragmentShader = after(
      shader.fragmentShader,
      'normal_fragment_maps',
      bevels,
    );
  };
  material.customProgramCacheKey = () => key + '-convoy-hull-v1-' + kind;
}

// The sidewall is revolved around local X. Circumferential detail remains
// coherent under a long shutter without painting static studs on the rim.
const tyre = `
float wall=length(convoyWheelCoord.yz);
float across=abs(convoyWheelCoord.x);
float footprint=max(fwidth(wall),.0001);
float closeWheel=1.-smoothstep(.012,.087,footprint);
#ifdef CONVOY_TYRE
  float shoulder=smoothstep(.78,.973,wall);
  float bead=smoothstep(.586,.69,wall);
  float rib=1.-smoothstep(.002,.011+footprint*.5,
    min(abs(wall-.722),abs(wall-.843)));
  float belt=1.-smoothstep(.004,.016+fwidth(across)*.5,
    min(abs(across-.117),abs(across-.223)));
  float polish=shoulder*(1.-belt*closeWheel);
  float bloom=bead*(1.-smoothstep(.79,.95,wall));
  diffuseColor.rgb+=vec3(.063,.047,.032)*
    (.39*bloom+.44*polish+.53*rib*closeWheel+.13);
  diffuseColor.rgb*=.78+.22*bead;
  roughnessFactor=clamp(roughnessFactor+.06-polish*.18-rib*closeWheel*.17,.52,.92);
#else
  float well=min(abs(wall-.296),abs(wall-.526));
  float recess=1.-smoothstep(.011,.043+footprint*.54,well);
  float lip=1.-smoothstep(.003,.025+footprint*.37,
    min(abs(wall-.469),abs(wall-.611)));
  float groove=cos(wall*234.)*(1.-smoothstep(.005,.019,footprint));
  diffuseColor.rgb*=.84+.055*groove-recess*.65*closeWheel;
  diffuseColor.rgb+=vec3(.26,.203,.142)*lip*closeWheel;
  roughnessFactor=clamp(roughnessFactor+.1*recess-.31*lip*closeWheel,.24,.84);
#endif
`;

/** Bind to a wheel-only material clone. Axles pass through local (0,0,0).
 * The caller owns the mesh and the wheel's angular shutter response. */
export function bindConvoyWheel(material, { radius, rubber = false } = {}) {
  if (!Number.isFinite(radius) || radius <= 0)
    throw new TypeError('A positive wheel radius is required');
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.defines = {
    ...material.defines,
    CONVOY_WHEEL: 1,
    ...(rubber ? { CONVOY_TYRE: 1 } : {}),
  };
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    shader.uniforms.convoyWheelRadius = { value: radius };
    const varying = 'varying vec3 convoyWheelCoord;';
    shader.vertexShader = after(
      shader.vertexShader,
      'common',
      varying + ' uniform float convoyWheelRadius;',
    );
    shader.vertexShader = after(
      shader.vertexShader,
      'begin_vertex',
      'convoyWheelCoord=position/convoyWheelRadius;',
    );
    shader.fragmentShader = after(shader.fragmentShader, 'common', varying);
    const token = '#include <lights_physical_fragment>';
    if (!shader.fragmentShader.includes(token))
      throw new Error('Missing convoy shader chunk ' + token);
    shader.fragmentShader = shader.fragmentShader.replace(token, tyre + token);
  };
  material.customProgramCacheKey = () =>
    key + '-convoy-wheel-v1-' + (rubber ? 'tyre' : 'rim');
}
