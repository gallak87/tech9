import * as T from 'three';

// All widths in metres. Filter against the *unwrapped* domain so a seam
// spanning a derivative quad still has the correct subpixel coverage.
const common = `
  varying vec2 civicCoord;
  float civicBand(float d, float r, float width) {
    float w=max(.002,width);
    return (1.-smoothstep(max(0.,r-.5*w),r+.5*w,abs(d)))*min(1.,2.*r/w);
  }
  float civicHash(vec2 p) {
    vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
`;

const slab = `
  vec2 footprint=fwidth(civicCoord);
  vec2 cell=civicCoord/vec2(10.,4.62);
  vec2 dist=abs(fract(cell+.5)-.5)*vec2(10.,4.62);
  float block=civicHash(floor(cell))-.5;
  float grain=sin(civicCoord.x*.61+sin(civicCoord.y*2.1))*sin(civicCoord.y*2.7-civicCoord.x*.17);
  float expansion=abs(abs(civicCoord.y)-4.62);
  float gasket=civicBand(expansion,.062,footprint.y);
  float joint=max(civicBand(dist.x,.024,footprint.x),civicBand(dist.y,.019,footprint.y));
  float bevel=max(civicBand(dist.x,.064,footprint.x),civicBand(dist.y,.055,footprint.y));
  float edge=civicBand(expansion-.085,.018,footprint.y);
  float shoulder=smoothstep(15.7,18.5,abs(civicCoord.y));
  diffuseColor.rgb*=1.+.093*block+.022*grain-.15*shoulder;
  diffuseColor.rgb*=1.+.22*bevel-.78*joint;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.134,.135,.148),gasket);
  diffuseColor.rgb+=vec3(.074,.061,.044)*edge;

  // Set flush with the slab. No lifted boxes intersect the running surface.
  vec2 hatchP=abs(vec2(mod(civicCoord.x+15.,78.)-39.,abs(civicCoord.y)-15.8));
  vec2 h=hatchP-vec2(1.04,.58);
  float hatch=max(max(h.x,h.y),.7071*(h.x+h.y+.19));
  float aa=max(.004,max(footprint.x,footprint.y));
  float metal=(1.-smoothstep(-.5*aa,.5*aa,hatch))*(1.-smoothstep(.9,3.,aa));
  float border=civicBand(hatch,.043,aa);
  float vent=civicBand(hatchP.y-.36,.04,footprint.y)*civicBand(hatchP.x,.65,footprint.x);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.21,.19,.153)*(1.-.63*vent),metal);
  diffuseColor.rgb*=1.-.72*border;
  roughnessFactor=clamp(.196+.16*roughnessFactor+.052*block+.016*grain+.16*joint,.26,.56);
  roughnessFactor=mix(roughnessFactor,.51,gasket);
  metalnessFactor=mix(metalnessFactor,.37,max(gasket,metal));
`;

const bevelNormals = `
  // Millimetric rebates perturb light in the local tangent plane, including
  // on inverted slopes. Bound the gradient on edge-on triangles.
  // Derive from unfiltered distances, never from a mask containing fwidth.
  float depth=.009*smoothstep(.011,.071,min(dist.x,dist.y))
             +.006*smoothstep(.01,.076,abs(hatch));
  vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition);
  vec3 a=cross(dy,normal), b=cross(normal,dx);
  float det=dot(dx,a);
  vec3 gradient=sign(det)*(dFdx(depth)*a+dFdy(depth)*b)/max(abs(det),1.e-7);
  // A continuous insert bridges the stone lips. Do not carry those tiny
  // normal steps through the graphite or past their resolvable distance.
  gradient*=smoothstep(.11,.23,expansion)*(1.-smoothstep(.05,.16,aa));
  normal=normalize(normal-gradient/max(1.,length(gradient)*4.));
`;

// Preserve the reflected habitat at glancing angles, but compress the
// directional hot spot so the launch marks remain legible under the sun.
const satin = `
  vec3 sunFlash=reflectedLight.directSpecular;
  vec3 skyFlash=reflectedLight.indirectSpecular*2.05;
  vec3 luma=vec3(.2126,.7152,.0722);
  reflectedLight.directSpecular=sunFlash*(1.-.68*gasket)/(1.+1.72*dot(sunFlash,luma));
  reflectedLight.indirectSpecular=skyFlash*(1.-.55*gasket)/(1.+1.25*dot(skyFlash,luma));
`;

const divider = `
  vec2 footprint=fwidth(civicCoord);
  float panel=mod(civicCoord.x+3.,6.)-3.;
  float y=islandSection.x;
  float stoneJoint=civicBand(panel,.041,footprint.x);
  float top=smoothstep(1.76,1.8,y);
  float chamfer=civicBand(mod(civicCoord.y,2.5)-1.25,.035,footprint.y)*top;
  float shade=civicHash(floor(civicCoord/vec2(6.,2.5)));
  diffuseColor.rgb*=.82+.078*shade-.35*max(stoneJoint,chamfer);
  diffuseColor.rgb*=.63+.37*smoothstep(.0,.42,y);
  diffuseColor.rgb*=1.-.53*civicBand(y-.837,.24,fwidth(y));
  // Cooling louvres only fit on the broadest part of the launch piers.
  float offset=abs(civicCoord.y)-17.1;
  float frame=civicBand(panel,2.47,footprint.x)*civicBand(offset,1.34,footprint.y)
    *top*smoothstep(5.1,5.6,islandSection.y);
  float fins=civicBand(mod(panel+.24,.48)-.24,.084,footprint.x);
  float flange=civicBand(abs(offset)-1.24,.053,footprint.y);
  vec3 grate=vec3(.066,.084,.088)+vec3(.094,.11,.10)*fins+vec3(.28,.19,.09)*flange;
  diffuseColor.rgb=mix(diffuseColor.rgb,grate,frame);
  roughnessFactor=mix(roughnessFactor,.82,frame);
  metalnessFactor=mix(metalnessFactor,.3,frame);
`;

const guide = `
  float lateral=abs(civicCoord.y)-guideCentre;
  float w=fwidth(civicCoord.y);
  float glass=civicBand(lateral,.145,w);
  float lens=civicBand(lateral,.095,w);
  float seal=civicBand(mod(civicCoord.x+5.,10.)-5.,.037,fwidth(civicCoord.x));
  diffuseColor.rgb=mix(vec3(.058,.048,.038),diffuseColor.rgb,glass);
  diffuseColor.rgb+=vec3(.12,.25,.22)*lens;
  totalEmissiveRadiance*=mix(.16,1.32,lens)*(1.-.85*seal);
  roughnessFactor=mix(.51,.28,glass);
`;

const wall = `
  vec2 footprint=fwidth(civicCoord);
  float y=civicCoord.y;
  float panel=mod(civicCoord.x+5.,10.)-5.;
  float seam=civicBand(panel,.036,footprint.x);
  diffuseColor.rgb*=.62+.38*smoothstep(0.,.31,y)-.45*seam;
  diffuseColor.rgb*=1.-.34*civicBand(y-.16,.036,footprint.y);
  // Chamfered pockets cut into the stone between the solid piers.
  float w=max(footprint.y,.24*footprint.x);
  float along=abs(panel)-1.78+(y-.62)*.65;
  float slot=civicBand(y-.64,.29,w)*civicBand(along+2.,2.,footprint.x);
  float window=civicBand(y-.66,.208,w)*civicBand(along+2.,1.92,footprint.x);
  float lamp=civicBand(y-.55,.065,w)*civicBand(panel,.88,footprint.x);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.23,.14),slot);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.024,.042,.038),window);
  totalEmissiveRadiance+=vec3(.045,.54,.47)*lamp;
`;

function patch(source, chunk, code) {
  const anchor = '#include <' + chunk + '>';
  if (!source.includes(anchor))
    throw new Error('Missing habitat raceway shader chunk ' + chunk);
  return source.replace(anchor, anchor + '\n' + code);
}

/** Keep painted signals legible under the axial key. Only the specular
 * reflection is compressed, leaving emission and pulse uniforms untouched. */
export function finishHabitatSignal(material) {
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.fragmentShader = patch(
      shader.fragmentShader,
      'lights_fragment_end',
      `vec3 keyGlint = reflectedLight.directSpecular;
       float peakGlint = max(keyGlint.r, max(keyGlint.g, keyGlint.b));
       reflectedLight.directSpecular = keyGlint / (1. + 10. * peakGlint);`,
    );
  };
  material.customProgramCacheKey = () => key + ':habitat-signal-v1';
}

function finish(material, kind, code, normals = '') {
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.vertexShader = patch(
      shader.vertexShader,
      'common',
      'attribute vec2 roadCoord; varying vec2 civicCoord;',
    );
    shader.vertexShader = patch(
      shader.vertexShader,
      'begin_vertex',
      kind === 'wall'
        ? 'civicCoord=vec2(roadCoord.x,uv.x);'
        : 'civicCoord=roadCoord;',
    );
    shader.fragmentShader = patch(shader.fragmentShader, 'common', common);
    shader.fragmentShader = patch(
      shader.fragmentShader,
      'metalnessmap_fragment',
      code,
    );
    if (kind === 'divider') {
      shader.vertexShader = patch(
        shader.vertexShader,
        'common',
        'varying vec2 islandSection;',
      );
      shader.vertexShader = patch(
        shader.vertexShader,
        'begin_vertex',
        'islandSection=uv;',
      );
      shader.fragmentShader = patch(
        shader.fragmentShader,
        'common',
        'varying vec2 islandSection;',
      );
    }
    if (normals) {
      shader.fragmentShader = patch(
        shader.fragmentShader,
        'normal_fragment_maps',
        normals,
      );
      shader.fragmentShader = patch(
        shader.fragmentShader,
        'lights_fragment_end',
        satin,
      );
    }
  };
  material.customProgramCacheKey = () => key + ':habitat-raceway-v1:' + kind;
}

/** Metric roadCoord = (station, lateral). For rail and island walls uv.x
 * is height. On launch islands uv.y is the available width for vents. */
export function finishHabitatRaceway({
  stone,
  inlay,
  rail,
  island,
  guideCentre,
}) {
  finish(stone, 'stone', slab, bevelNormals);
  finish(
    inlay,
    'inlay-' + guideCentre,
    guide.replace('guideCentre', guideCentre.toFixed(5)),
  );
  finish(rail, 'wall', wall);
  finish(island, 'divider', divider);
}

/** Cast end of a load arm, local origin at the toe of the rail, x outboard. */
export function createHabitatRimGeometry() {
  const shape = new T.Shape();
  shape.moveTo(0.045, -1.52);
  shape.lineTo(0.045, 1.43);
  shape.lineTo(0.17, 1.54);
  shape.lineTo(1.16, 1.54);
  shape.lineTo(1.41, 1.27);
  shape.lineTo(1.41, -0.58);
  shape.lineTo(0.57, -1.52);
  shape.closePath();
  return new T.ExtrudeGeometry(shape, {
    depth: 1.18,
    bevelThickness: 0.04,
    bevelSize: 0.035,
    bevelSegments: 1,
  }).translate(0, 0, -0.59);
}
