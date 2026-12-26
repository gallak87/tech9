import { panelLead } from '../panels.js';
import * as T from 'three';
import { seededRandom } from '../../../track/geometry.js';
import { appendShaderPatch } from '../../../renderer/shader-patch.js';

export function rainTexture() {
  const rand = seededRandom(7318);
  const size = 512,
    pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < pixels.length; i++) pixels[i] = Math.floor(256 * rand());
  const wet = new T.DataTexture(pixels, size, size);
  wet.wrapS = wet.wrapT = T.RepeatWrapping;
  wet.magFilter = T.LinearFilter;
  wet.minFilter = T.LinearMipmapLinearFilter;
  wet.generateMipmaps = true;
  wet.anisotropy = 4;
  wet.needsUpdate = true;
  return wet;
}
const common = /*glsl*/ `
varying vec2 road;
uniform float phase;
uniform float ceiling;
uniform vec2 gates[4];
uniform vec2 harbour;
uniform vec3 rush;
uniform float lead;
float gap(float d,float stepSize){return abs(mod(d+.5*stepSize,stepSize)-.5*stepSize);}
float ink(float d,float r,float pixel){
 float aa=max(.0001,pixel*.54);
 return (1.-smoothstep(max(0.,r-aa),r+aa,abs(d)))*min(1.,r/aa);
}
vec3 jade=vec3(.025,1.,.71),rose=vec3(1.,.025,.37),amber=vec3(1.,.38,.024);
`;

// Ray cast the two light galleries in road coordinates. The static district
// probe supplies the skyline. Ripples break up only the reflected image.
const asphalt = /*glsl*/ `
uniform sampler2D rain;
uniform vec4 districts;
uniform float circuit;
varying vec3 roadRight;
`;
const coat = /*glsl*/ `
 vec2 p=road;
 float x=abs(p.x),s=p.y;
 vec2 w=fwidth(p);
 vec4 grain=texture2D(rain,p*vec2(.32,.23));
 vec4 fine=texture2D(rain,p*vec2(.096,.044));
 vec4 coat=texture2D(rain,p*vec2(.006,.003));
 vec4 broad=texture2D(rain,p*vec2(.0013,.00046));
 float wet=smoothstep(.22,.78,.66*broad.g+.22*coat.b+.12*fine.a);
 float dark=dot(grain.rg-.5,vec2(.88,.54))+.58*(fine.g-.5)+.18*(coat.a-.5);
 float joint=max(ink(gap(x-2.,5.),.014,w.x),ink(gap(s,10.),.021,w.y));
 float lane=ink(x-6.5,.076,w.x)*(1.-smoothstep(2.44,2.55+w.y,gap(s,13.)));
 float shoulder=smoothstep(16.78-w.x,16.92+w.x,x);
 float fluting=ink(gap(s+1.1*x,1.45),.16,w.y+w.x)*shoulder;
 float lip=max(ink(x-16.35,.11,w.x),ink(x-18.58,.16,w.x));
 vec3 stripe=mix(jade,rose,ceiling);
 vec3 edge=mix(vec3(.02,.033,.057),stripe*.23,shoulder);
 diffuseColor.rgb=mix(edge,vec3(.56,.62,.67),max(lip,lane)*.74)*(1.+dark*.82)*(1.-joint*.91);
 float beacons=ink(x-16.92,.07,w.x)+ink(x-18.53,.09,w.x);
 float launch=max(ink(s-harbour.x+1.6,.92,w.y),ink(s-harbour.y-1.7,1.1,w.y));
 float arrival=max(1.-smoothstep(21.,24.,abs(s-harbour.x)),1.-smoothstep(19.,21.,abs(s-harbour.y)));
 vec3 glow=stripe*(beacons*(1.25-.88*fluting)+shoulder*(.068+.105*fluting));
 glow+=amber*(arrival*step(11.,x)*ink(gap(s-x,4.),.92,w.y+w.x)+launch*2.);
 for(int i=0;i<4;i++){
    float z=s-gates[i].x;
    float len=gates[i].y-gates[i].x;
    float zone=smoothstep(-.3,.3,z)*(1.-smoothstep(len-.3,len+.3,z));
    float feed=smoothstep(-lead,-64.,z)*(1.-smoothstep(-3.,0.,z));
    float wing=1.-smoothstep(14.4,15.,x);
    float rims=max(ink(z,.63,w.y),ink(z-len,.74,w.y));
    float chevron=ink(gap(z+x*.66,18.),1.6,w.y+w.x);
    float coils=ink(gap(z,3.),.14,w.y);
    vec3 cue=mix(rose,jade,ceiling);
    if(i==3)cue=jade*ceiling;
    float flow=.8+.2*cos(.13*z-phase);
    glow+=cue*(zone*(.14+.14*coils+1.65*chevron*wing*flow)+rims+feed*step(12.,x)*chevron);
    glow+=vec3(1.5,1.3,1.)*zone*ink(x-15.,.21,w.x)*(i==3?ceiling:1.);
 }
 float over=ceiling*step(abs(s-rush.x),rush.z*.5)*step(x,rush.y*.5);
 glow+=vec3(.08,.58,2.5)*over*(.38+1.52*ink(gap(s+x*.66,9.),1.13,w.y+w.x));
 float flag=step(s,4.6)*mod(floor(p.x/2.3)+floor(s/2.3),2.);
 diffuseColor.rgb+=vec3(.53)*flag;
 roughnessFactor=.29-.16*wet+.105*dark;
 metalnessFactor=.21;
 vec3 across=normalize(roadRight);
 vec3 along=normalize(cross(across,normal));
 vec2 slope=(coat.rg-.5)*.013+(fine.gb-.5)*.022+(grain.rb-.5)*.022;
 normal=normalize(normal+(across*slope.x+along*slope.y)*(1.25-.71*wet));
 totalEmissiveRadiance+=glow;
`;
const reflected = /*glsl*/ `
 vec3 eye=normalize(vViewPosition);
 vec3 reflected=reflect(-eye,normal);
 vec3 r=vec3(dot(reflected,across),dot(reflected,normal),dot(reflected,along));
 float side=sign(r.x);
 float dist=(19.-p.x*side)/max(.025,abs(r.x));
 float wallY=r.y*dist;
 float reach=1.-smoothstep(45.,155.,dist);
 float lamps=exp(-abs(wallY-1.48)*3.2);
 float railSpill=exp(-abs(wallY-1.26)*.58);
 vec3 edgeRay=stripe*(lamps*.82+railSpill*.16)*reach;
 float alongRay=dist*2.5;
 float hit=s+alongRay*r.z+side*34.;
 float y=r.y*alongRay;
 float heightMask=smoothstep(1.,5.,y)*(1.-smoothstep(72.,115.,y));
 // Use a periodic address at the timing line. Sample whole shop fronts
 // independently on the two sides of the street, then pick up their tubes.
 float block=mod(hit,circuit)/circuit;
 float frontage=block*182.;
 vec4 shop=texture2D(rain,vec2((floor(frontage)+.5)/512.,.5+side*.25));
 float ad=abs(fract(frontage)-.5)*58.;
 float glass=abs(ad-4.-shop.x*12.);
 float rows=gap(y,4.8);
 float station=block*circuit;
 float gallery=smoothstep(districts.x-110.,districts.x,station)*(1.-smoothstep(districts.x+206.,districts.x+330.,station));
 float dragon=1.-smoothstep(180.,440.,abs(station-districts.y));
 float openSky=smoothstep(districts.z,districts.z+300.,station)*(1.-smoothstep(districts.w,districts.w+340.,station));
 vec3 gold=vec3(1.,.35,.065);
 vec3 tube=mix(rose,jade,smoothstep(.33,.71,shop.y));
 tube=mix(tube,gold,max(dragon,gallery*.74));
 tube=mix(tube,vec3(.092,.28,.78),openSky*.8);
 float panel=(.26*exp(-.15*ad)+.98*exp(-glass*.67))*(.34+shop.b);
 vec3 signs=tube*panel*(1.-.78*openSky);
 signs+=vec3(1.,.38,.18)*(.045+.56*exp(-rows*1.35))*exp(-gap(block*circuit,8.)*.6)*(.47+shop.a);
 float fade=heightMask*(1.-smoothstep(110.,420.,alongRay));
 vec3 light=edgeRay+signs*fade;
 float grazing=pow(1.-clamp(dot(eye,normal),0.,1.),3.);
 outgoingLight+=light*(.22+.5*grazing)*(.52+.73*wet+.55*dark)*(1.-.84*joint);
`;
const trim = /*glsl*/ `
 float s=road.y,x=abs(road.x);
 float pitch=fwidth(s);
 float cut=ink(gap(s,8.),.12,pitch);
 float strip=ink(uvRail-.78,.077,fwidth(uvRail));
 float slot=ink(uvRail-.34,.085,fwidth(uvRail));
 float chevron=ink(gap(s+uvRail*1.36,2.8),.39,pitch)*(1.-smoothstep(3.,9.,gap(s,36.)));
 vec3 tint=mix(jade,rose,ceiling);
 vec3 cap=mix(vec3(.02,.032,.058),vec3(.25,.35,.43),step(19.15,x));
 float high=step(19.26,x);
 diffuseColor.rgb=cap*(1.-.83*cut);
 totalEmissiveRadiance+=tint*(strip*(2.-cut)+.076+high*.35+slot*.26)+vec3(.76,.92,1.)*chevron*1.72;
`;
export function wetFinish(track, clock, noise, rail, upper) {
  const mat = new T.MeshStandardMaterial({
    metalness: 0.62,
    roughness: 0.29,
    envMapIntensity: 1.05,
  });
  appendShaderPatch(mat, rail ? '/narrows-rail' : '/narrows-wet', (shader) => {
    const m = track.landmarks;
    Object.assign(shader.uniforms, {
      circuit: { value: track.length },
      districts: {
        value: new T.Vector4(m.arcade, m.dragon + 395, m.spiral, m.quay),
      },
      rain: { value: noise },
      phase: clock,
      ceiling: { value: Number(upper) },
      harbour: {
        value: new T.Vector2(track.landmarks.leap, track.landmarks.quay),
      },
      lead: { value: panelLead },
      rush: {
        value: new T.Vector3(
          track.overdrive.distance,
          track.overdrive.width,
          track.overdrive.length,
        ),
      },
      gates: { value: track.panels.map((p) => new T.Vector2(p.start, p.end)) },
    });
    const vertex = rail
      ? 'varying float uvRail;'
      : 'attribute vec3 across; varying vec3 roadRight;';
    const init = rail ? 'uvRail=uv.x;' : 'roadRight=normalMatrix*across;';
    shader.vertexShader =
      'attribute vec2 roadCoord; varying vec2 road; ' +
      vertex +
      '\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\nroad=roadCoord.yx;' + init,
      );
    shader.fragmentShader =
      common +
      (rail ? 'varying float uvRail;\n' : asphalt) +
      shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\n' + (rail ? trim : coat),
      );
    if (!rail)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        reflected + '\n#include <opaque_fragment>',
      );
  });
  return mat;
}

// Upright shafts use metre-spaced steel sleeves and recessed marker lamps.
// Derive the height from each support, keeping the bearing blocks unlit.
export function pierFinish() {
  const mat = new T.MeshStandardMaterial({
    color: '#626881',
    metalness: 0.37,
    roughness: 0.42,
  });
  appendShaderPatch(mat, '/narrows-pier', (shader) => {
    const vary = 'varying vec3 shaft;\n';
    shader.vertexShader =
      vary +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
   float height=length(instanceMatrix[1].xyz);
   shaft=vec3(uv.x,uv.y*height,height);
  `,
      );
    shader.fragmentShader =
      vary +
      shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
   if(shaft.z>9.){
    float x=abs(shaft.x-.5), h=mod(shaft.y,18.);
    float sleeve=step(h,1.4);
    float edge=step(.39,x);
    float lamp=step(.24,x)*step(x,.32)*step(h,3.6)*step(1.6,h);
    diffuseColor.rgb*=.67+1.6*edge+.88*sleeve;
    totalEmissiveRadiance+=vec3(.035,.076,.11)*(edge+.62*sleeve)+vec3(.94,.18,.04)*lamp;
   }
  `,
      );
  });
  return mat;
}
