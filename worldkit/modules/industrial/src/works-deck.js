// Metres along and across the chute. Keep the footprint continuous through
// plate boundaries, including the offset ends of adjoining replaceable liners.
const common = `
  varying vec2 steelCoord;
  float worksBand(float d,float width,float pixel) {
    float w=max(.002,pixel);
    return (1.-smoothstep(max(0.,width-.5*w),width+.5*w,abs(d)))*min(1.,2.*width/w);
  }
  float worksSeed(vec2 cell) {
    vec3 q=fract(cell.xyx*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
`;

const channel = `
  vec2 p=steelCoord;
  vec2 aa=max(fwidth(p),vec2(.001));
  float fine=1.-smoothstep(.19,.94,length(aa));
  float row=floor((p.y+5.75)/11.5);
  vec2 sizeMetres=vec2(19.5,11.5);
  vec2 panel=vec2(p.x+mod(row,2.)*9.75+2.7,p.y+5.75);
  float sheet=worksSeed(floor(panel/sizeMetres));
  vec2 edge=sizeMetres*.5-abs(mod(panel,sizeMetres)-sizeMetres*.5);
  float longJoint=worksBand(edge.y,.052,aa.y);
  float joint=max(longJoint,worksBand(edge.x,.043,aa.x));
  float rebate=max(worksBand(edge.y,.20,aa.y),worksBand(edge.x,.138,aa.x));
  float bevel=max(worksBand(edge.y,.246,aa.y),worksBand(edge.x,.19,aa.x))-rebate;
  float studDistance=length(edge-vec2(.53,.46));
  float stud=worksBand(studDistance,.15,length(aa))*fine;
  float plug=worksBand(studDistance,.084,length(aa))*fine;

  // Intermittent swarf slots in the seating flanges and a continuous
  // recessed collector under the outer housing. No raised driving geometry.
  float bankDistance=abs(p.y);
  float margin=worksHalfWidth-bankDistance;
  float collector=worksBand(margin-3.3,.81,aa.y);
  float slot=worksBand(edge.y-.57,.179,aa.y)*worksBand(edge.x-4.8,1.85,aa.x);
  float grille=worksBand(mod(p.x,1.1)-.55,.258,aa.x);
  float swarf=max(collector,slot);
  float seal=1.-smoothstep(.05,2.65,margin);

  // Roll marks, long drag scores and oxidized mill scale operate at
  // separate lengths. Both extra reads borrow the original steel map.
  // Reserve the long wavelength mips for broad pressure variations. Only
  // the seating margins retain deep scores. The central field is burnished.
  float dragged=texture2D(industrialDetail,p*vec2(.011,.038),1.35).g;
  float pressure=texture2D(industrialDetail,p*vec2(.006,.013)+.29,4.7).g;
  float scale=clamp(9.7*(pressure-.19),-.56,.64);
  float drag=clamp(4.5*(dragged-.19),-.57,.65);
  drag*=clamp(.68+.64*worksCycle.y-.7*scale,.29,1.);
  float rubbed=clamp(worksCycle.x+.35*drag+.96*scale,0.,1.);
  float scaleMask=clamp(worksCycle.y*.97+.10-.21*drag-.52*scale+.15*rebate,0.,1.);
  float wash=worksCycle.z;
  float stain=scaleMask*(1.-.62*rubbed)*(1.-.55*wash);
  vec3 body=diffuseColor.rgb*mix(vec3(.76,.82,.91),vec3(1.06,1.085,1.1),rubbed);
  body=mix(body,vec3(.087,.077,.074),stain);
  body*=.89+.22*sheet+.29*drag+.39*scale;
  body*=1.-.54*seal-.37*swarf-.49*swarf*grille;
  body*=1.+.48*bevel-.19*rebate-.64*joint-.78*stud+.77*plug;
  diffuseColor.rgb=max(vec3(.003),body);
  metalnessFactor=clamp(.56+.17*rubbed-.34*stain-.25*swarf-.23*joint,.20,.73);
  roughnessFactor=clamp(.61-.181*rubbed-.127*wash+.12*stain+.12*swarf+.11*joint-.075*scale+.05*(sheet-.5),.367,.88);
  float relief=.0045*drag+.021*scale-.036*joint-.009*rebate-.013*stud-.028*swarf*(.66+grille);
`;

// Flush paint shares the bed's depth and motion. Suppress subpixel edges
// without letting the dashed separation lines alias on a twisting bed.
const haul = `
  float divide=worksBand(bankDistance-worksHalfWidth/3.,.088,aa.y)*
    worksBand(mod(p.x,32.)-16.,3.,aa.x);
  float stripe=worksBand(margin-1.46,.152,aa.y);
  float lining=max(divide,stripe);
  vec3 paint=mix(vec3(.8,.76,.62),vec3(.93,.485,.088),stripe);
  diffuseColor.rgb=mix(diffuseColor.rgb,paint*(.86+.15*drag),lining*.89);
  roughnessFactor=mix(roughnessFactor,.65,lining);
  metalnessFactor*=1.-lining*.88;
`;

const crown = `
  vec2 p=steelCoord;
  vec2 aa=max(fwidth(p),vec2(.001));
  float gap=abs(mod(p.x,12.)-6.);
  float seam=worksBand(gap,.098,aa.x);
  float groove=worksBand(p.y-.69,.195,aa.y)*worksBand(gap-3.,2.21,aa.x);
  float cap=smoothstep(1.31,1.54,p.y);
  float wear=clamp((detailLuma-.19)*3.4,-.39,.51);
  vec3 band=mix(vec3(.66,.56,.384),vec3(.356,.322,.278),cap);
  diffuseColor.rgb=band*(.65+smoothstep(.02,1.6,p.y)*.35+.60*wear)*(1.-.82*seam-.79*groove);
  metalnessFactor=.24+.36*cap;
  roughnessFactor=.58+.16*groove-.085*wear;
  float relief=.012*wear-.036*seam-.022*groove;
`;

const relief = `
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
  vec3 a=cross(dy,normal),b=cross(normal,dx);
  float determinantWorks=dot(dx,a);
  vec3 gradient=(dFdx(relief)*a+dFdy(relief)*b)*sign(determinantWorks)/max(abs(determinantWorks),1.e-8);
  normal=normalize(normal-gradient/max(1.,4.*length(gradient)));
`;

function append(source, name, code) {
  const anchor = '#include <' + name + '>';
  if (!source.includes(anchor))
    throw new Error('Missing industrial working deck shader chunk ' + name);
  return source.replace(anchor, anchor + '\n' + code);
}

/** Bind a steel working bed or its crown. Bed geometry supplies normalized
 * processFinish (polish, scale, coolant, work light). Both use metre roadCoord. */
export function bindWorksDeck(
  material,
  finish,
  { halfWidth, rim = false, haulLanes = false },
) {
  finish.bind(material, 'steel', 'road');
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    const cycle = rim ? '' : 'varying vec4 worksCycle;';
    shader.vertexShader = append(
      shader.vertexShader,
      'common',
      'attribute vec2 roadCoord; varying vec2 steelCoord;' +
        (rim ? '' : 'attribute vec4 processFinish;' + cycle),
    );
    shader.vertexShader = append(
      shader.vertexShader,
      'begin_vertex',
      'steelCoord=roadCoord;' + (rim ? '' : 'worksCycle=processFinish;'),
    );
    shader.fragmentShader = append(
      shader.fragmentShader,
      'common',
      common + cycle + (rim ? '' : 'uniform float worksHalfWidth;'),
    );
    if (!rim) shader.uniforms.worksHalfWidth = { value: halfWidth };
    shader.fragmentShader = append(
      shader.fragmentShader,
      'metalnessmap_fragment',
      rim ? crown : channel + (haulLanes ? haul : ''),
    );
    shader.fragmentShader = append(
      shader.fragmentShader,
      'normal_fragment_maps',
      relief,
    );
    if (!rim)
      shader.fragmentShader = append(
        shader.fragmentShader,
        'lights_fragment_end',
        `
      // Limit highlights at grazing angles without changing scene exposure.
      float peak=max(max(reflectedLight.directSpecular.r,reflectedLight.directSpecular.g),reflectedLight.directSpecular.b);
      reflectedLight.directSpecular/=1.+peak*1.36;
      reflectedLight.indirectDiffuse+=material.diffuseColor*vec3(1.8,.944,.472)*worksCycle.w;
    `,
      );
  };
  material.customProgramCacheKey = () =>
    key +
    (rim ? '-works-rim-v1' : haulLanes ? '-works-haul-v1' : '-works-bed-v1');
}
