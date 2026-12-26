import * as T from 'three';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../../renderer/shader-patch.js';

// A single opaque finish throughout town. Facade coordinates count bays and
// storeys. Roof and retaining wall coordinates instead measure actual metres.
export const HOUSE = 1,
  LOGGIA = 2,
  COPPI = 3,
  PIETRA = 4,
  CANVAS = 5,
  MAIOLICA = 6,
  CLOCK = 7,
  PALAZZO = 8,
  PORTICO = 9,
  GARLAND = 10,
  BALUSTRADE = 11;

const finish = /* glsl */ `
  varying vec3 vTown;
  float blockHash(vec2 p) {
    vec3 t = fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
    t += dot(t,t.yzx+19.19);
    return fract((t.x+t.y)*t.z);
  }
  float insetEdge(float a, float t, float w) {
    return 1.-smoothstep(t-w,t+w,a);
  }
  // Receding stone frames, painted double shutters and narrow glazing bars.
  // The arched loggias have a shallow balustrade across the opening.
  vec4 windowBay(vec2 p, vec2 pixel, vec3 wash, bool arch, bool grand) {
    vec2 bay=floor(p), q=fract(p)-.5;
    float r=blockHash(bay + wash.rg*31.);
    float aa=clamp(.52*max(pixel.x,pixel.y),.003,.42);
    float detail=1.-smoothstep(.045,.18,aa);
    vec2 cell=abs(q);
    float w=arch?.338:(grand?.204:.162);
    float h=arch?.36:(grand?.342:.312);
    float d=arch ? max(length(vec2(q.x,max(q.y-.07,0.)))-w,-q.y-h)
                 : max(cell.x-w,cell.y-h);
    vec3 ivory=vec3(1.,.91,.73);
    // Downward cast from fascia, sill and reveals.
    wash*=1.-.32*exp(-18.*(.5-q.y));
    float shade=insetEdge(abs(q.x-.016),w+.063,aa)*insetEdge(abs(q.y+.045),h+.051,aa);
    wash*=1.-.46*shade*detail;
    wash=mix(wash,ivory,insetEdge(d,.042,aa)*.90);
    float sill=insetEdge(abs(q.y+h+.016),.021,aa)*insetEdge(cell.x,w+.072,aa);
    wash=mix(wash,ivory*1.27,sill);
    if(!arch){
      float open=step(.24,r);
      float louvre=.76+.15*cos(119.*q.y)*detail;
      vec3 paint=mix(vec3(.023,.122,.088),vec3(.018,.065,.139),step(.49,r))*louvre;
      float shutter=insetEdge(abs(cell.x-w-.105),.075,aa)*insetEdge(cell.y,h,aa);
      wash=mix(wash,paint,shutter*open);
    }
    float sky=smoothstep(-.3,.25,q.y);
    vec3 glass=mix(vec3(.017,.027,.04),vec3(.065,.16,.245),(.05+r*.85)*sky);
    if(arch)glass*=.58;
    else if(r>.81)glass=mix(vec3(.033,.145,.135),vec3(.014,.047,.057),
      (.67+.22*sin(114.*q.y))*detail);
    float opaqueFrame=insetEdge(min(cell.x,abs(q.y-.076)),.009,aa);
    glass=mix(glass,vec3(.39,.43,.45),.47*opaqueFrame*detail);
    float lintel=max(smoothstep(h-.107,h,q.y),1.-smoothstep(-w,-w+.045,q.x));
    glass*=1.-.66*lintel;
    if(arch){
      float bars=insetEdge(abs(fract(q.x*8.)-.5),.15,aa*6.) * step(q.y,-.215);
      float rail=insetEdge(abs(q.y+.205),.018,aa);
      glass=mix(glass,ivory*.68,saturate(bars+rail)*detail);
    }
    float inset=insetEdge(d,0.,aa);
    float fade=smoothstep(.29,.53,aa);
    vec3 base=mix(wash,glass,inset);
    return vec4(mix(base,wash*.85,fade),inset*detail*r);
  }
  vec3 townFinish(vec3 rgb, out float shiny) {
    vec2 p=vTown.xy;
    vec2 pixel=abs(dFdx(p))+abs(dFdy(p));
    float aa=clamp(max(pixel.x,pixel.y)*.55,.002,1.);
    float kind=vTown.z;
    shiny=0.;
    if(kind<.5) return rgb;
    if(kind<2.5 || (kind>7.5 && kind<8.5)){
      vec4 wall=windowBay(p,pixel,rgb,kind>1.5 && kind<2.5,kind>7.5);
      shiny=wall.a;
      return wall.rgb;
    }
    if(kind<3.5){
      // Half-round clay barrel tiles, with darker overlap along each course.
      vec2 tile=p*vec2(3.9,2.9);
      float roll=abs(fract(tile.x)-.5);
      float lip=insetEdge(fract(tile.y),.11,max(.06,aa*1.8));
      float tint=blockHash(floor(tile));
      float relief=1.28-.59*roll-.21*lip-.58*pow(roll*2.,6.)+.4*(tint-.5);
      return rgb*mix(relief,.87,smoothstep(.022,.19,aa));
    }
    if(kind<4.5){
      vec2 cut=p*vec2(.68,1.42);
      cut.x+=floor(cut.y)*.5;
      vec2 edge=abs(fract(cut)-.5);
      float mortar=1.-insetEdge(max(edge.x,edge.y),.465,aa);
      float rough=.76+.40*blockHash(floor(cut))-.41*mortar;
      vec2 moss=p*vec2(.66,.42);
      float lichen=blockHash(floor(moss+blockHash(floor(p*2.))));
      float lime=sin(p.y*.64+.29*sin(p.x));
      float base=smoothstep(.2,6.,p.y);
      vec3 color=rgb*mix(rough,.86,smoothstep(.07,.34,aa));
      return color*(.72+.21*base+.06*lime+.14*(lichen-.5));
    }
    if(kind<5.5){
      float fold=fract(p.x);
      float stripe=insetEdge(abs(fold-.5),.225,aa);
      return mix(rgb,vec3(1.,.953,.86),stripe)*(1.-.08*cos(6.283*fold));
    }
    if(kind<6.5){
      vec2 enamel=p*vec2(28.,14.);
      float band=abs(fract(enamel.y)-.5);
      float crest=abs(fract(enamel.x+.5*floor(enamel.y))-.5);
      vec3 sun=vec3(1.,.66,.075);
      float line=1.-insetEdge(band+crest,.57,aa*14.);
      float yellow=max(line,insetEdge(abs(p.y-.52),.042,aa));
      shiny=.48;
      return mix(mix(rgb,sun,yellow),rgb,smoothstep(.008,.027,aa));
    }
    if(kind<7.5){
      vec2 dial=2.*p-1.;
      float rad=length(dial);
      float face=insetEdge(rad,.79,aa*2.);
      float minute=step(.75,cos(12.*atan(dial.y,dial.x)))*step(.54,rad);
      float hands=max(insetEdge(abs(dial.x+.48*dial.y),.035,aa)*step(0.,dial.y),
        insetEdge(abs(dial.x-.86*dial.y),.04,aa)*step(dial.x,0.));
      vec3 faceColor=mix(vec3(.97,.85,.60),vec3(.042,.062,.076),max(minute,hands));
      return mix(rgb,mix(vec3(.10,.084,.057),faceColor,face),insetEdge(rad,.90,aa*2.));
    }
    if(kind>10.5){
      float rail=insetEdge(abs(fract(p.x)-.5),.126+.063*cos(p.y*9.),aa);
      rail=max(rail,smoothstep(.34,.45,abs(p.y-.5)));
      return mix(vec3(.072,.096,.109),vec3(.99,.84,.63),rail);
    }
    if(kind>9.5){
      vec2 leaf=p*vec2(16.,13.);
      float light=blockHash(floor(leaf));
      float fleck=.42+light*.94;
      float detail=1.-smoothstep(.014,.065,aa);
      vec3 vein=vec3(.045,.121,.029);
      return mix(rgb*.79,mix(rgb*fleck,vein,step(light,.24)),detail);
    }
    vec2 q=fract(p)-.5;
    float arch=max(length(vec2(q.x,max(q.y-.02,0.)))-.356,-q.y-.43);
    float cornice=insetEdge(abs(q.y-.026),.019,aa);
    rgb=mix(rgb,vec3(.98,.87,.72),max(insetEdge(arch,.061,aa),cornice));
    float stepDown=1.-smoothstep(-.066,-.064+2.*aa,arch);
    vec3 tunnel=mix(vec3(.42,.32,.226),vec3(.051,.076,.093),stepDown);
    float door=max(abs(q.x)-.232,abs(q.y+.13)-.229);
    tunnel=mix(tunnel,vec3(.118,.207,.222),insetEdge(door,.009,aa));
    float grid=min(abs(q.x),abs(q.y+.061));
    tunnel*=.85-.94*q.y+.48*q.x;
    tunnel*=1.-.68*insetEdge(grid,.014,aa)*insetEdge(door,.018,aa);
    float rail=saturate(insetEdge(abs(q.y+.237),.021,aa)+
      step(q.y,-.232)*insetEdge(abs(fract(p.x*7.)-.5),.14,aa*5.));
    tunnel=mix(tunnel,vec3(.86,.72,.54),rail);
    return mix(rgb,tunnel,insetEdge(arch,0.,aa));
  }`;

export function townMaterial() {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  m.name = 'Costa / limewash, timber shutters, clay tiles and glazed cupolas';
  return appendShaderPatch(m, '/costa-town', (shader) => {
    shader.vertexShader =
      'attribute vec3 town; varying vec3 vTown;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvTown=town;',
      );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <common>',
      '#include <common>\n' + finish,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <color_fragment>',
      `
      #include <color_fragment>
      float shine;
      diffuseColor.rgb=townFinish(diffuseColor.rgb,shine);
    `,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <roughnessmap_fragment>',
      `
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.20,shine);
    `,
    );
  });
}
