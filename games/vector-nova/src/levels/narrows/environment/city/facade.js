import * as T from 'three';
export function facadeMaterial(signs, clock) {
  return new T.ShaderMaterial({
    name: 'Narrows / shopfront glass & tenement wings',
    fog: true,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      signs: { value: signs },
      clock,
    },
    vertexShader: `
   #include <fog_pars_vertex>
   varying vec3 vWorld,vPaint,vNormal;
   varying vec2 vUv,vMetres;
   void main(){
    vWorld=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
    vNormal=normalize(mat3(modelMatrix*instanceMatrix)*normal);
    vPaint=instanceColor;
    vUv=uv;
    float w=length(instanceMatrix[0].xyz);
    float d=length(instanceMatrix[2].xyz);
    float h=length(instanceMatrix[1].xyz);
    vMetres=uv*vec2(abs(normal.x)>.5?d:w,abs(normal.y)>.5?d:h);
    // Wrap LED artwork follows a continuous perimeter coordinate.
    if(vPaint.x>4.5&&vPaint.x<5.5){
     vMetres.x+=normal.x>.5?w:normal.z<-.5?w+d:normal.x<-.5?2.*w+d:0.;
    }
    if(vPaint.x>7.5&&abs(normal.z)<.5)vPaint.x=0.;
    if(vPaint.x>3.5&&vPaint.x<4.5&&abs(normal.x)<.5)vPaint.x=0.;
    vec4 mvPosition=viewMatrix*vec4(vWorld,1.);
    gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
   }
  `,
    fragmentShader: `
   #include <fog_pars_fragment>
   varying vec3 vWorld,vPaint,vNormal;
   varying vec2 vUv,vMetres;
   uniform sampler2D signs;
   uniform float clock;
   float hash(vec2 p){
    vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
   }
   vec3 ink(float code){
    return code<.5?vec3(1.,.018,.047):code<1.5?vec3(.012,1.,.62):code<2.5?vec3(1.,.21,.023):
     code<3.5?vec3(.044,.45,1.):code<4.5?vec3(1.,.013,.41):vec3(1.,.52,.077);
   }
   float stripe(float d,float halfWidth,float pixel){
    return (1.-smoothstep(halfWidth-pixel,halfWidth+pixel,abs(d)))*min(1.,halfWidth/pixel);
   }
   vec3 windows(vec2 px,vec3 glass,vec3 spill,bool commercial,bool far){
    vec2 scale=far?vec2(4.36,4.2):commercial?vec2(3.6,4.45):vec2(3.86,3.55);
    vec2 uv=vMetres/scale;
    vec2 cell=floor(uv);
    vec2 q=fract(uv)-.5;
    vec2 aa=px/scale;
    float floorLight=hash(floor(cell/vec2(3.,4.))+vPaint.z);
    float key=hash(cell+vPaint.z);
    float occupied=smoothstep(.47,.61,key+.42*(floorLight-.5));
    float bay=stripe(q.x,commercial?.467:.375,aa.x)*stripe(q.y,commercial?.394:.32,aa.y);
    float night=.13+hash(vec2(floor(vWorld.y/14.),vPaint.z));
    vec3 lamp=mix(vec3(1.,.33,.084),vec3(1.,.78,.49),fract(26.*key));
    if(commercial||floorLight<.14)lamp=mix(lamp,vec3(.24,.73,1.),.7);
    // Deep overhangs shade the balcony slab. Louvered blinds and
    // perimeter light vary by apartment, not by viewing distance.
    float lampHue=hash(cell.yx+87.);
    if(!commercial&&!far)lamp=mix(lamp,vec3(1.,.41,.12),.33);
    float slat=stripe(fract(q.x*3.+.5)-.5,.053,aa.x*3.);
    float curtain=smoothstep(.13,.27,abs(q.x+.04));
    float ceiling=stripe(q.y-.186,.049,aa.y)*stripe(q.x,.17,aa.x);
    float shade=.21+.79*smoothstep(-.33,.21,q.y);
    float blind=step(.69,lampHue)*smoothstep(.04,.09,q.y+key*.43);
    float rib=stripe(fract(q.y*14.+.5)-.5,.123,aa.y*14.);
    float shelf=stripe(q.x-lampHue*.32,.086,aa.x)*(1.-smoothstep(-.21,-.16,q.y));
    vec3 interior=(lamp*(.27+.35*shade+.09*curtain+1.21*ceiling)*occupied*night+glass)*(.95-.73*slat);
    interior*=1.-blind*(.39+.36*rib)-shelf*.43;
    float frame=stripe(q.y+.375,.031,aa.y);
    vec3 masonry=(vec3(.025,.029,.049)+spill)*(.52+.51*shade+frame*1.56);
    masonry+=lamp*.04*occupied*shade;
    float blur=smoothstep(.12,.48,max(aa.x,aa.y));
    vec3 color=mix(masonry,interior,bay);
    float recess=smoothstep(.02,.23,min(vUv.x,1.-vUv.x));
    color*=.74+.26*recess;
    color*=.47+.53*smoothstep(-.48,-.16,q.y);
    return mix(color,.033*lamp*night+.011+glass*.4,blur);
   }
   // Distinct wraparound commercials. The stencils, illuminated
   // phrases and motion are anchored in metres around the façade.
   vec3 advert(vec2 px,vec3 tube){
    float t=clock*.66+vPaint.z;
    float brand=mod(floor(vPaint.z),5.);
    float cadence=brand==1.?1./49.:1./37.;
    float x=vMetres.x*cadence+.049*t;
    vec2 p=vec2(fract(x)-.5,vUv.y-.5);
    vec3 accent=ink(mod(vPaint.y+2.,6.));
    float a=atan(p.y,p.x+.00001);
    float r=length(p);
    float aa=max(.002,max(px.x,px.y)*cadence);
    float rim=stripe(abs(p.y)-.452,.007,aa);
    vec3 pigment;
    if(brand<.5){
     // Spinning auspicious coin in a field of concentric ripples.
     float hole=max(abs(p.x),abs(p.y));
     float coins=stripe(r-.202,.066,aa)+stripe(r-.159,.008,aa)+stripe(hole-.095,.016,aa);
     float wave=.5+.5*cos(r*42.+t*3.);
     vec3 gold=vec3(1.46,.69,.109);
     pigment=tube*(.039+.071*wave)+gold*(coins+.42*rim);
    }else if(brand<1.5){
     // Luminous paired characters from the actual shop signs.
     float label=8.+mod(floor(vPaint.z*.66),8.);
     float glyph=step(.0,p.x);
     vec2 q=vec2(fract(p.x*2.),p.y*1.47+.5);
     vec2 tile=vec2(mod(label,4.),floor(label*.25));
     vec2 st=vec2(mix(.12,.88,q.x),mix(.056,.328,clamp(q.y,0.,1.))+.3*(1.-glyph));
     vec3 lettering=texture2D(signs,(tile+st)*.25).rgb;
     float beam=.5+.5*cos(p.x*6.28+6.*p.y-t*2.);
     pigment=tube*(.08+.12*beam)+lettering*1.8+accent*rim;
    }else if(brand<2.5){
     // Twin fish swimming among scales.
     p.y+=.07*sin(p.x*7.+t*2.);
     float body=stripe(length(p*vec2(.68,1.)),.157,aa);
     float eye=stripe(length(p-vec2(-.127,.043)),.031,aa);
     float tail=step(.18,p.x)*step(p.x,.373)*stripe(p.y,(p.x-.18)*.78,aa);
     vec2 uv=vec2(p.x*9.,p.y*6.+.5*floor(p.x*9.));
     float scales=stripe(length(fract(uv)-.5)-.32,.093,aa*8.);
     vec3 ivory=vec3(1.12,.86,.45);
     pigment=accent*.14+tube*.32*(.5+.5*cos(p.y*31.+x*6.28));
     pigment=mix(pigment,ivory*(1.-eye-.32*scales),max(tail,body));
    }else if(brand<3.5){
     // Rotating plum blossoms.
     float petal=r*(1.02+.29*cos(5.*a+t*.72));
     float symbol=stripe(petal-.212,.036,aa)+stripe(petal-.153,.012,aa)+stripe(r,.069,aa);
     float waves=sin(18.*p.y+sin(x*6.283)*2.+t);
     vec3 bg=mix(tube,accent,.4+.4*waves)*(.07+.16*waves*waves);
     pigment=bg*(.34+smoothstep(.1,.31,r))+(accent+.24)*(symbol+rim*.41);
    }else{
     // Setting sun, striped lower half and an undulating horizon.
     float horizon=sin(x*6.283+.64*t)*.14-.12;
     float disc=stripe(r,.274,aa);
     float bars=stripe(fract(p.y*13.)-.5,.26,aa*13.)*step(p.y,0.);
     pigment=mix(tube*.2,accent*1.45,disc*(1.-bars));
     pigment=mix(pigment,vec3(.021,.009,.062),smoothstep(0.,.032,horizon-p.y));
     pigment+=stripe(horizon-p.y,.009,aa)*tube;
    }
    return pigment;
   }
   void main(){
    vec2 px=max(.002*vec2(1.),fwidth(vMetres)*.54);
    vec3 n=vNormal;
    float kind=vPaint.x;
    vec3 ray=reflect(normalize(vWorld-cameraPosition),n);
    float brightness=.5+.5*cos(vWorld.y*.068+vPaint.z);
    vec3 tube=ink(vPaint.y);
    float flicker=sin(ray.x*27.+ray.z*18.+ray.y*10.);
    vec3 spill=tube*(.019+.056*brightness);
    vec3 glass=vec3(.004,.009,.016)+spill*.32+vec3(.039,.018,.061)*flicker*flicker;
    vec3 color;
    if(kind>2.5&&kind<3.5){
     color=tube*1.52;
    }else if(abs(n.y)>.5||kind<.5){
     vec2 q=abs(fract(vMetres*.5)-.5);
     float joint=stripe(q.x,.012,px.x*.5)+stripe(q.y,.02,px.y*.5);
     color=(vec3(.038,.046,.081)+spill+glass*.36)*(.68+.31*n.y-.2*n.x)*(1.-.32*joint);
    }else if(kind>3.5&&kind<4.5){
     vec2 cell=vec2(mod(vPaint.y,4.),floor(vPaint.y*.25));
     color=texture2D(signs,(cell+vUv)*.25).rgb*3.56;
    }else if(kind>4.5&&kind<5.5){
     color=advert(px,tube);
    }else if(kind>5.5&&kind<6.5){
     float slot=stripe(fract(vMetres.y*4.)-.5,.29,px.y*4.);
     color=(glass+vec3(.072,.088,.121))*(1.-slot*.72);
    }else{
     if(kind>7.5){
      float posts=stripe(fract(vMetres.x*.58)-.5,.032,px.x*.58);
      float bottom=1.-smoothstep(.17,.29,vUv.y);
      color=(glass+spill*.49+vec3(.007,.014,.021))*(.65+.35*vUv.y);
      color+=vec3(.036,.035,.051)*(posts+bottom);
     }else color=windows(px,glass,spill,kind>1.5&&kind<2.5,kind>6.5);
     color*=kind>6.5&&kind<7.5?.53:1.;
    }
    gl_FragColor=vec4(color*(.56+.44*smoothstep(0.,9.,vWorld.y)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
   }
  `,
  });
}
