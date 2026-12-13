import { ShaderChunk } from 'three';
// Local-space atlas for a scrolling plane plus solid escarpments. Only the
// plane needs clock travel. Rigid cliffs carry their own UV origin with them.
const noise = `
 float basinCoverage(vec4 coord){
   vec2 uv=abs(coord.xy/coord.w*2.-1.);
   return 1.-smoothstep(.61,.995,max(uv.x,uv.y));
 }
 varying vec3 saltP;
 uniform float saltTravel;
 float crustHash(vec2 p){
   vec3 v=fract(p.xyx*vec3(.1031,.103,.0973));
   v+=dot(v,v.yzx+33.33);
   return fract((v.x+v.y)*v.z);
 }
 float saltNoise(vec2 v){
   vec2 i=floor(v),f=fract(v); f=f*f*(3.-2.*f);
   return mix(mix(crustHash(i),crustHash(i+vec2(1,0)),f.x),
              mix(crustHash(i+vec2(0,1)),crustHash(i+1.),f.x),f.y);
 }
`;

// Each vehicle projects in its own translating frame. The pressure bands
// extend behind its last axle and the packed salt travels with the terrain.
const vehiclePass = `
  float shade=0.,printMask=0.,bank=0.;
  for(int i=0;i<VEHICLES;i++){
    vec4 body=saltFleet[i];
    vec2 d=saltP.xz-body.xy;
    if(abs(d.x)>body.z*3.2||d.y>body.w*1.55||d.y < -body.w-3200.)continue;
    vec2 local=d/body.zw;
    vec2 silhouette=abs(local-vec2(.46,.09));
    float coverage=1.-smoothstep(.91,1.19,max(silhouette.x*.84,silhouette.y*.90));
    float belly=1.-smoothstep(.85,1.25,max(abs(local.x),abs(local.y)));
    shade=max(shade,coverage*.32+belly*.46);
    float rear=1.-smoothstep(.85,1.,local.y);
    float trail=rear*(1.-smoothstep(280.,3150.,-d.y-body.w));
    float track=abs(d.x)-body.z;
    float tire=abs(track)/body.z;
    float coat=1.-smoothstep(.13,.162,tire);
    float groove=1.-smoothstep(.008,.025,abs(tire-.107));
    float tread=sin(p.y*2.3+abs(track)*1.38);
    printMask=max(printMask,trail*(coat*(.23+.08*scuff+.075*tread*(1.-smoothstep(.2,1.6,pixel)))+.17*groove));
    bank=max(bank,trail*.16*(1.-smoothstep(.01,.08,abs(tire-.16))));
  }
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.26,.203,.148),printMask)+bank;
  diffuseColor.rgb*=1.-shade*vec3(.93,.87,.77);
`;

const surface = `
 vec2 p=saltP.xz+vec2(0.,saltTravel);
 float pixel=max(length(dFdx(p)),length(dFdy(p)));
 float deposits=saltNoise(p*.0026)+.36*saltNoise(p*.0091);
 float scuff=saltNoise(p*vec2(.19,.032));
 float scale=saltNoise(p*.044+deposits*1.8);
 vec2 q=p/10.+.045*vec2(scuff,scale);
 vec2 tile=floor(q),uv=fract(q);
 float first=8.,second=8.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
   vec2 g=vec2(float(x),float(y));
   vec2 site=.16+.68*vec2(crustHash(tile+g),crustHash(tile+g+84.));
   vec2 r=g+site-uv;
   float d=dot(r,r);
   if(d<first){second=first;first=d;}else second=min(second,d);
 }
 float edge=sqrt(second)-sqrt(first);
 float aa=max(.005,.8*fwidth(edge));
 float crack=(1.-smoothstep(.012,.032+aa,edge))*(1.-smoothstep(.45,2.5,pixel));
 float ridge=(1.-smoothstep(.02,.088+aa,edge))*(1.-smoothstep(.55,3.5,pixel));
 float wash=smoothstep(.65,1.21,deposits+.13*scale);
 diffuseColor.rgb*=mix(vec3(.98,1.015,1.08),vec3(.94,.79,.61),wash);
 diffuseColor.rgb*=.79+.23*scale+.1*scuff+.23*ridge-.76*crack;
 #ifdef VEHICLES
 ${vehiclePass}
 #endif
`;

const cut = `
 float y=saltP.y+saltP.z*saltGrade;
 vec2 pq=vec2(saltP.z+saltTravel+saltP.x*.67,y);
 float coarse=saltNoise(pq*.012);
 float detail=saltNoise(pq*.118);
 float mineral=saltNoise(pq*vec2(.008,.16)+coarse*.8);
 float wash=saltNoise(pq*vec2(.002,.026)+vec2(.2,coarse*.42));
 float bed=y*.096+coarse*1.47+sin(pq.x*.022)*.19+.05*detail;
 float seam=abs(fract(bed)-.5);
 float split=(1.-smoothstep(.02,.12+fwidth(bed),seam))*(1.-smoothstep(.16,.75,fwidth(bed)));
 diffuseColor.rgb*=mix(vec3(.67,.53,.4),vec3(1.09,1.045,.99),smoothstep(.2,.82,mineral+.29*coarse));
 diffuseColor.rgb*=(.71+.21*detail+.17*coarse)*(1.-.32*split*smoothstep(.38,.79,wash));
`;

/** Fleet entries are world X,Z, half-track and half-wheelbase in metres. */
export function finishSaltPlain(
  material,
  { travel = { value: 0 }, fleet = [], cliff = false, grade = 0 } = {},
) {
  material.onBeforeCompile = (shader) => {
    // Blend the local sun map into long-range contact shadows before
    // the edge of the orthographic projection cuts across the plain.
    const directional = 'directionalLightShadow.shadowIntensity,';
    const lights = ShaderChunk.lights_fragment_begin.replace(
      directional,
      'directionalLightShadow.shadowIntensity * basinCoverage(vDirectionalShadowCoord[ i ]),',
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_begin>',
      lights,
    );

    shader.uniforms.saltTravel = travel;
    shader.uniforms.saltGrade = { value: grade };
    if (fleet.length) shader.uniforms.saltFleet = { value: fleet };
    const rig = fleet.length
      ? '#define VEHICLES ' +
        fleet.length +
        '\nuniform vec4 saltFleet[VEHICLES];\n'
      : '';
    shader.vertexShader =
      'varying vec3 saltP;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nsaltP=position;',
      );
    shader.fragmentShader =
      noise +
      rig +
      'uniform float saltGrade;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        '#include <map_fragment>\n' + (cliff ? cut : surface),
      );
  };
  material.customProgramCacheKey = () =>
    'industrial-salt-v1:' + cliff + ':' + fleet.length;
  return material;
}
