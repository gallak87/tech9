import * as T from 'three';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';
import { costaNoise } from '../grain.js';
import { split, span } from '../bridges.js';

const common = `
 varying vec2 riv;
 uniform sampler2D marble;
 float ribbon(float d,float w,float px){
   return (1.-smoothstep(max(0.,w-px*.53),w+px*.53,abs(d)))*min(1.,w*2./max(px,.0001));
 }
 float gap(float x,float period){return mod(x+period*.5,period)-period*.5;}
 const vec3 blue=vec3(.011,.159,.66);
 const vec3 ivory=vec3(.93,.937,.90);
 const vec3 amber=vec3(1.,.39,.001);
`;

const stone = `
uniform vec2 lip;
uniform vec2 ends;
uniform vec2 leap;
uniform vec2 town;
uniform float grid;
void causeway(inout vec3 c,inout float gloss,inout vec3 glow){
 float x=riv.x,s=riv.y;
 vec2 fw=max(fwidth(riv),vec2(.0001));
 float u=fw.x,v=fw.y;
 vec4 n=texture2D(marble,riv*vec2(.122,.084));
 vec4 sand=texture2D(marble,riv*.61);
 float t=s<ends.x?lip.x-s:lip.y-s;
 float divide=smoothstep(-4.,1.,t+(s<ends.x?ends.x-lip.x:ends.y-lip.y))*(1.-smoothstep(118.,225.,t));
 float side=smoothstep(${split.toFixed(1)}-u,${split.toFixed(1)}+u,x);
 float hinge=${span.toFixed(1)};
 float deck=step(0.,t)*step(t,hinge)*(1.-side);
 float asphalt=smoothstep(town.x-8.,town.x,s)*(1.-smoothstep(town.y,town.y+6.,s));
 float edge=22.-abs(x);
 float shade=dot(n-.5,vec4(.084,.075,.12,.18))+dot(sand-.5,vec4(.05,.104,.105,.24));
 float slab=ribbon(gap(x+2.75,5.5),.023,u)+ribbon(gap(s,8.),.024,v);
 float groove=ribbon(gap(s,64.),.066,v);
 float wear=ribbon(abs(x)-6.8,1.38,1.3)+ribbon(abs(x)-10.6,.93,1.45);
 c=mix(vec3(.433,.386,.346),vec3(.078,.087,.107),asphalt);
 c*=1.+shade-.094*wear+.07*sin(floor((x+2.75)/5.5)*2.+floor(s/8.)*4.)*(1.-asphalt);
 vec4 dust=texture2D(marble,riv*vec2(.205,.016));
 float streak=(dust.b-.52)*.22+(dust.g-.5)*.18;
 c*=1.-.38*slab*(1.-asphalt)-.51*groove+streak+.22*(n.a-.5);
 float trench=ribbon(abs(x)-18.28,.47,u);
 float drain=ribbon(gap(s,.58),.113,v)*trench;
 c*=1.-.46*trench-.26*drain;
 float fastener=ribbon(abs(x)-17.45,.094,u)*ribbon(gap(s,2.),.106,v);
 c=mix(c,vec3(.091,.075,.071),fastener);
 c*=.72+.28*smoothstep(.4,5.6,edge);
 float seam=ribbon(abs(x)-14.6,.082,u)*(1.-divide);
 c=mix(c,ivory,seam*.76);
 float dots=ribbon(gap(s,22.),3.1,v)*ribbon(abs(x)-7.33,.1,u);
 c=mix(c,ivory,dots*(1.-divide)*.84);
 float curb=clamp(.5+(2.46-edge)/u,0.,1.);
 float bars=smoothstep(-min(1.,v*.38),min(1.,v*.38),sin(s*.88));
 c=mix(c,mix(blue,ivory,bars)*(1.+shade*.38),curb);
 c=mix(c,ivory,ribbon(edge-2.65,.16,u));
 c=mix(c,blue,ribbon(edge-.47,.22,u));
 c=mix(c,amber,ribbon(edge-3.1,.072,u));
 c*=.58+.42*smoothstep(-.2,1.4,edge);
 float a=x+6.5;
 float mesh=smoothstep(10.6-u,10.6+u,abs(a))*deck;
 c=mix(c,vec3(.21,.235,.256)*(1.+.44*shade-.42*ribbon(gap(x,.24),.045,u)-.43*ribbon(gap(s,.45),.054,v)),mesh);
 c=mix(c,ivory,ribbon(abs(a)-10.62,.22,u)*deck);
 float route=divide*side;
 c=mix(c,blue*(1.+shade),route*.66);
 float divider=ribbon(x-${split.toFixed(1)},.5,u)*divide;
 c=mix(c,ivory,divider);
 float stay=ribbon(gap(t-abs(x-15.5)*.46,23.),1.4,v)*ribbon(x-15.5,3.33,u)*route;
 c=mix(c,ivory,stay);
 float d=t-abs(a)*.48;
 float chevron=ribbon(gap(d,12.),2.6,v)*ribbon(a,8.92,u)*(step(5.,d)*step(d,44.)+step(87.,d)*step(d,110.));
 c=mix(c,amber,chevron);
 c*=1.-.16*ribbon(abs(a)-12.8,1.66,u)*deck;
 glow+=amber*.14*chevron;
 float hingeLine=ribbon(t-hinge,.62,v)+ribbon(t,.64,v);
 c=mix(c,ivory,hingeLine*(1.-side));
 // The whole road launches at La Corniche. Mark both shoulders and
 // keep the centre clear to distinguish the cliff from a Vector strip.
 float left=leap.x-s;
 float tip=left-.58*abs(x);
 float warn=ribbon(gap(tip,16.),2.,v)*ribbon(abs(x)-12.,5.5,u)*step(8.,tip)*step(tip,120.);
 float launch=max(warn,ribbon(left-1.2,1.2,v));
 c=mix(c,amber,launch);
 glow+=amber*.24*launch;
 float endDistance=min(min(abs(s-ends.x-4.),abs(s-ends.y-4.)),abs(s-leap.y-4.));
 float catchLine=ribbon(endDistance,3.,v)*ribbon(gap(endDistance,2.),.5,v);
 c=mix(c,ivory,catchLine);
 c=mix(c,blue,ribbon(endDistance-5.,.66,v));
 float finish=min(s,grid-s);
 float checker=mod(floor(x*.75)+floor(s*.75),2.);
 c=mix(c,mix(vec3(.027,.028,.041),ivory,checker),ribbon(finish,2.61,v));
 gloss=clamp(mix(.57,.36,deck)-.19*curb+shade*.62+streak,.19,.93);
}
`;

export function italianFinish(track) {
  const grain = costaNoise(),
    { landmarks: m, bridges } = track;
  function build(name, metal, roughness, extra, finish) {
    const mat = new T.MeshStandardMaterial({
      name,
      roughness,
      metalness: metal,
    });
    appendShaderPatch(mat, '/aurea-' + name, (shader) => {
      const rail = name === 'aluminium';
      const pair = (f) => ({ value: new T.Vector2(...bridges.map(f)) });
      Object.assign(shader.uniforms, {
        marble: { value: grain },
        lip: pair((j) => j.takeoff),
        ends: pair((j) => j.landingStart),
        leap: { value: new T.Vector2(m.corniche, m.coast) },
        town: { value: new T.Vector2(m.limone, m.corniche) },
        grid: { value: track.length },
      });
      shader.vertexShader =
        (rail ? 'attribute float railHeight; varying float vRail;\n' : '') +
        'attribute vec2 roadCoord;varying vec2 riv;\n' +
        replaceShader(
          shader.vertexShader,
          '#include <uv_vertex>',
          '#include <uv_vertex>\nriv=roadCoord.yx;' +
            (rail ? 'vRail=railHeight;' : ''),
        );
      shader.fragmentShader =
        common +
        extra +
        '\n' +
        replaceShader(
          shader.fragmentShader,
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\n' + finish,
        );
    });
    return mat;
  }
  const deck = build(
    'travertine',
    0.05,
    0.51,
    stone,
    'causeway(diffuseColor.rgb,roughnessFactor,totalEmissiveRadiance);',
  );
  const rail = build(
    'aluminium',
    0.68,
    0.24,
    'varying float vRail;',
    `
 float px=max(.001,fwidth(riv.y)),py=max(.001,fwidth(vRail));
 float panel=gap(riv.y,6.8);
 float joint=ribbon(panel,.085,px);
 float bolt=ribbon(abs(panel)-.24,.091,px)*ribbon(abs(vRail-.64)-.37,.074,py);
 float slot=ribbon(vRail-.77,.135,py)*smoothstep(.07,.44,abs(panel));
 float cap=ribbon(vRail-1.28,.18,py);
 float highlight=ribbon(vRail-.944,.039,py);
 float trim=ribbon(vRail-.225,.151,py);
 float marker=ribbon(gap(riv.y,13.6),.61,px)*ribbon(vRail-1.14,.13,py);
 vec3 steel=mix(vec3(.19,.22,.26),vec3(.62,.65,.67),smoothstep(.25,1.45,vRail));
 steel=mix(steel,vec3(.12,.062,.023),slot);
 steel=mix(steel,vec3(.012,.095,.27),trim);
 steel=mix(steel,vec3(.91,.88,.78),cap);
 steel=mix(steel,vec3(.041,.046,.059),max(joint,bolt));
 vec3 brushed=texture2D(marble,vec2(vRail*.53,riv.y*.006)).rgb;
 diffuseColor.rgb=steel*(.92+.15*brushed);
 totalEmissiveRadiance+=ivory*highlight*.41+amber*marker*1.27;`,
  );
  const structure = build(
    'viaduct',
    0.18,
    0.48,
    '',
    `
 float along=ribbon(gap(riv.y,8.),.11,max(.001,fwidth(riv.y)));
 diffuseColor.rgb=mix(vec3(.32,.31,.28),ivory,smoothstep(19.8,22.,abs(riv.x)))*(1.-.33*along);`,
  );
  return { deck, rail, structure, grain };
}
