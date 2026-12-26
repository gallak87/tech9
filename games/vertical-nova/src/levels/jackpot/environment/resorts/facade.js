import * as T from 'three';

// The casino district is lit from within. Room depth, cove lights and lobby
// arcades run in metres, so a curved hotel has the same scale as a flat wing.
export const PLASTER = 0;
export const ROOM = 1;
export const BRASS = 2;
export const NEON = 3;
export const MARQUEE = 4;
export const LOBBY = 5;
export const SKYLINE = 6;
export const LANTERN = 7;
export const ROOF = 8;

export function resortFinish() {
  return new T.ShaderMaterial({
    name: 'Jackpot / casino glazing, bronze and warm marquee lamps',
    fog: true,
    uniforms: T.UniformsUtils.clone(T.UniformsLib.fog),
    vertexShader: `
      #include <fog_pars_vertex>
      attribute vec4 finish;
      varying vec4 vFinish;
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying vec2 vSize;
      void main() {
        vFinish = finish;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vSize = uv;
        vWorld = (modelMatrix * vec4(position,1.)).xyz;
        vec4 mvPosition = viewMatrix * vec4(vWorld,1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      #include <fog_pars_fragment>
      varying vec4 vFinish;
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying vec2 vSize;

      float randomCell(vec2 cell) {
        vec3 h = fract(cell.xyx * vec3(.1031,.103,.0973));
        h += dot(h,h.yxz + 33.33);
        return fract((h.x+h.y)*h.z);
      }

      // Integrate fine facade edges over the projected pixel footprint.
      float gate(float x, float end, float aa) {
        return 1. - smoothstep(end-aa,end+aa,abs(x));
      }

      const vec3 amber = vec3(1.,.39,.105);
      const vec3 ivory = vec3(1.,.69,.41);
      const vec3 midnight = vec3(.013,.021,.051);
      const vec3 rose = vec3(.35,.018,.065);

      vec3 city(vec3 direction) {
        float line = abs(direction.y + .08);
        float horizon = .055/(.055+line*line*4.);
        float beams = sin(direction.x*29.+direction.z*12.);
        float streak = pow(abs(beams),18.);
        return midnight*(.3+direction.y*.25)
             + horizon*(vec3(.14,.058,.041) + rose*(.10+beams*.10)
             + (amber*.6 + ivory*.2)*streak);
      }

      vec3 rooms(vec2 metres, vec2 pixel, vec3 tint, vec3 normal, vec3 eye, bool distant) {
        bool blue = tint.b > tint.r*2.;
        float theatre = 1.-smoothstep(-1150.,-760.,vWorld.z);
        bool suites = tint.g < .065;
        vec2 size = distant ? vec2(4.6,4.5) : vec2(4.04,4.);
        if (suites) size = vec2(7.2,4.3);
        if (blue) size = vec2(3.18,6.82);
        vec2 coord = metres/size;
        vec2 aa = max(vec2(.002),pixel/size*.54);
        vec2 bay = floor(coord);
        vec2 p = fract(coord) - .5;
        float key = randomCell(bay + floor(tint.rg * 79.));
        float light = smoothstep(.47,.62,key);
        float groupLamp = randomCell(floor(bay/vec2(3.,5.))+tint.rb);
        light *= .33 + groupLamp;
        float along = 1.-smoothstep(.18,.54,aa.x);
        float across = 1.-smoothstep(.16,.53,aa.y);
        float room = gate(p.x,blue?.346:.43,aa.x)*gate(p.y,blue?.446:.32,aa.y);
        float recessed = .28+.72*smoothstep(-.29,.14,p.y);
        float curtain = smoothstep(.28,.37,abs(p.x + .055));
        float fixture = gate(p.x+(key-.5)*.18,.12,aa.x)*gate(p.y-.155,.071,aa.y);
        vec3 lamp = mix(amber,ivory,fract(key*10.));
        vec3 twilight = mix(vec3(.14,.44,1.),vec3(1.,.08,.56),smoothstep(.39,.74,groupLamp));
        lamp = mix(lamp,twilight,blue ? .87 : theatre*.59);
        vec3 glow = lamp*(.29*recessed + .15*curtain + fixture*1.8) * light;
        vec3 reflectLight = distant ? midnight : city(reflect(-eye,normal)) * .47;
        if (blue) {
          reflectLight = reflectLight.bgr + tint*.45;
          glow *= .77;
        }
        vec3 glass = midnight*(.3+key*.38) + glow + reflectLight*(.15 + .5*key);
        float verticalRib = gate(p.x,.044,aa.x);
        glass *= 1.-.80*verticalRib*along;
        float centre = smoothstep(.31,.48,abs(p.y));
        vec3 slab = tint * (.09 + .23*centre) + vec3(.013,.009,.014);
        float sconce = max(.0,1.-2.*abs(p.x));
        float wash = sconce*sconce;
        slab += amber * (.11*wash + .1*gate(p.y,.4,aa.y));
        float fillet = gate(p.y+.426,.036,aa.y);
        slab += ivory * fillet * (.06+.19*wash);
        if (blue) {
          slab = tint*.72 + midnight + vec3(.024,.069,.135)*smoothstep(.28,.5,abs(p.x));
          float fin = gate(fract(coord.x*.2)-.5,.027,aa.x*.2);
          slab += twilight*fin*.58;
        } else if (suites) {
          float rail = gate(p.y+.14,.028,aa.y);
          glass += vec3(.19,.138,.087)*rail;
          slab *= .51;
        }
        vec3 resolved = mix(slab,glass,room);
        vec3 farRoom = tint*.075 + midnight + vec3(.077,.043,.023);
        if (blue) farRoom = tint*.32 + midnight + vec3(.031,.011,.026);
        return mix(farRoom,resolved,along*across);
      }

      vec3 arcade(vec2 metres, vec2 pixel, vec3 tint) {
        // The recessed doors have a high arched transom and a fan of
        // radial bronze muntins above a pair of illuminated leaves.
        const float bay = 10.;
        vec2 p = vec2(fract(metres.x/bay)-.5,metres.y-.52);
        vec2 aa = max(vec2(.001),pixel*vec2(.1,1.)*.58);
        float a = max(aa.x,aa.y);
        vec2 radial = vec2(p.x,max(0.,p.y)*1.08);
        float r = length(radial);
        float pass = gate(r,.369,a);
        float trim = gate(r-.407,.032,a);
        float bar = gate(fract(p.x*5.+.5)-.5,.047,aa.x*5.);
        float spoke = gate(fract(atan(p.y+.001,p.x)*2.54648+.5)-.5,.055,a*8.);
        float grille = p.y>0. ? spoke : bar;
        vec3 shell = tint*(.30+.42*smoothstep(.3,.49,abs(p.x)));
        vec3 glass = mix(vec3(.060,.036,.068),ivory*.58,
                     smoothstep(.22,.37,r)+.18*smoothstep(-.47,.15,p.y));
        glass *= 1.-.60*grille*(1.-smoothstep(.04,.13,a));
        glass *= 1.-.65*gate(p.y,.018,aa.y);
        vec3 rgb = mix(shell,glass,pass);
        rgb += amber*(trim*.88 + .10 / (.1+abs(r-.406)*6.));
        return mix(rgb,ivory*.21,smoothstep(.13,.4,a));
      }

      void main() {
        vec3 n = normalize(vNormal);
        vec3 eye = normalize(cameraPosition-vWorld);
        vec2 pixel = fwidth(vSize);
        float material = vFinish.a;
        vec3 c = vFinish.rgb;
        float face = .64 + .36*dot(n,vec3(-.43,.74,.52));
        float ambient = smoothstep(-1.,18.,vWorld.y);
        if(material < .5) {
          vec2 p = vec2(vSize.x/5.,vSize.y/4.);
          float uplight = .5+.5*cos(p.x*1.5707963);
          c *= (face*.36 + .14*uplight*uplight);
          c += amber*.12*pow(uplight,4.);
          vec2 grout = abs(fract(p)-.5);
          c *= 1.-.19*(1.-smoothstep(.015,.036,min(grout.x,grout.y)))
               *(1.-smoothstep(.3,1.,max(pixel.x,pixel.y)));
        } else if(material < 1.5) {
          c = rooms(vSize,pixel,c,n,eye,false);
        } else if(material < 2.5) {
          vec3 ray = reflect(-eye,n);
          float rim = pow(max(0.,1.-abs(dot(n,eye))),3.);
          float edge = .008/(.008+pow(abs(vSize.y-.78),2.));
          c *= .13+.70*face+city(ray)*2.+rim*.36+edge*.72;
        } else if(material < 3.5) {
          c *= .85+.32*gate(vSize.y-.5,.28,pixel.y);
        } else if(material < 4.5) {
          vec2 uv = vec2(vSize.x*.77,vSize.y);
          vec2 bulb = fract(uv)-.5;
          vec2 aa = max(vec2(.003),pixel*vec2(.77,1.));
          float glow = .013/(.013+dot(bulb,bulb));
          float hot = gate(length(bulb),.17,min(.18,max(aa.x,aa.y)*.55));
          float avg = smoothstep(.16,.73,max(aa.x,aa.y));
          c *= mix(.10+glow*1.65+hot*3.5,.64,avg);
        } else if(material < 5.5) {
          c = arcade(vSize,pixel,c);
        } else if(material < 6.5) {
          c = rooms(vSize,pixel,c,n,eye,true)*.7;
        } else if(material < 7.5) {
          vec2 p = vec2(vSize.x*1.6,vSize.y);
          float rib = gate(fract(p.x)-.5,.37,.85*pixel.x);
          rib = mix(rib,.69,smoothstep(.16,.58,pixel.x));
          float fade = smoothstep(.0,.17,min(vSize.y,1.-vSize.y));
          c *= (.4+.7*rib)*(.27+.73*fade);
        } else {
          vec2 ribs = abs(fract(vSize/3.)-.5);
          float grout = gate(min(ribs.x,ribs.y),.019,max(pixel.x,pixel.y)*.18);
          c *= (.55+.05*cos(vSize.y*.134))*(1.-.22*grout);
        }
        // Indirect light from the magenta and ice-blue marquees at the drop.
        float stage = 1.-smoothstep(-1220.,-790.,vWorld.z);
        vec3 spill = vec3(.013,.019,.062) + vec3(.10,.002,.042)*(.5+.5*n.x);
        if(material < 2.5 || material > 4.5) c = mix(c,c*vec3(.75,.66,1.28)+spill,stage*.8);
        if(material > 5.5 && material < 6.5) c *= 1.-.41*smoothstep(900.,1750.,length(cameraPosition-vWorld));
        vec3 color = c*(.22+.47*ambient);
        gl_FragColor = vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
}
