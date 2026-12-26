import * as T from 'three';

// A local specular light rig for the sunken wheel and spring banks. It sees the
// repeating cards of the marquee, the gold ceiling and the dark room beneath
// the lamps. Mip filtering keeps the small light sources stable in motion.
export function createMarqueeMap() {
  const width = 1024,
    height = 256;
  const data = new Uint8Array(width * height * 4);
  const champagne = [1, 0.65, 0.35],
    rose = [1, 0.12, 0.2],
    blue = [0.22, 0.55, 1];
  function band(x, y, w, h, power, color) {
    const top = Math.min(height, y + h);
    for (let j = Math.max(0, y); j < top; j++) {
      for (let i = x; i < x + w; i++) {
        const p = (((i + width) % width) + j * width) * 4;
        for (let k = 0; k < 3; k++)
          data[p + k] = Math.min(255, data[p + k] + power * color[k]);
      }
    }
  }
  for (let i = 0; i < 16; i++) {
    const x = i * 64;
    // Dark gaps isolate the polished gold bars in reflection.
    const lamp = i % 3 === 1 ? blue : champagne;
    band(x + 4, 105, 53, 51, 5, lamp);
    band(x + 8, 102, 38, 3, 68, rose);
    band(x + 2, 113, 56, 3, 42, lamp);
    band(x + 11, 124, 35, 6, 18, champagne);
    for (let j = 0; j < 6; j++) {
      const lampX = x + 7 + 8 * j;
      band(lampX, 141, 6, 12, 19, lamp);
      band(lampX + 2, 144, 2, 7, 122, lamp);
      band(lampX + 1, 188, 3, 3, 175, champagne);
    }
    const h = 45 + ((i * 23) % 37);
    band(x + 47, 129, 13, h, 17, champagne);
    band(x + 49, 129, 5, h, 74, lamp);
    band(x + 50, 129, 2, h, 205, lamp);
    band(x + 58, 129, 2, h, 90, champagne);
    band(x + 5, 178, 33, 3, 85, champagne);
    band(x + 4, 182, 35, 2, 43, rose);
    band(x + 7, 74, 43, 12, 8, blue);
    band(x + 4, 53, 52, 6, 10, rose);
  }
  for (let i = 0; i < 4; i++) {
    const x = i * 256;
    band(x + 68, 196, 102, 39, 9, champagne);
    band(x + 90, 198, 4, 25, 200, champagne);
    band(x + 97, 198, 12, 25, 135, champagne);
    band(x + 27, 161, 48, 8, 248, [1, 0.85, 0.65]);
    band(x + 86, 231, 81, 6, 54, rose);
    band(x + 90, 236, 85, 3, 152, champagne);
    band(x + 191, 212, 26, 34, 39, blue);
    band(x + 214, 212, 3, 34, 178, blue);
    band(x + 30, 30, 86, 19, 9, champagne);
  }
  const map = new T.DataTexture(data, width, height);
  map.name = 'Jackpot / reflected proscenium lights';
  map.wrapS = T.RepeatWrapping;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

const vertex = /* glsl */ `
  #include <fog_pars_vertex>
  attribute vec3 finish;
  varying vec3 vZone, vBase, vLocal, vPoint, vNormal;
  void main(){
    mat4 basis=modelMatrix;
    #ifdef USE_INSTANCING
      basis*=instanceMatrix;
    #endif
    vec4 point=basis*vec4(position,1.);
    vec4 mvPosition=viewMatrix*point;
    vLocal=position;
    vPoint=point.xyz;
    vBase=color;
    vZone=finish;
    vNormal=mat3(basis)*normal;
    gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
  }
`;

const fragment = /* glsl */ `
  #include <fog_pars_fragment>
  uniform sampler2D marquee;
  uniform float suit, strike, time;
  varying vec3 vZone, vBase, vLocal, vPoint, vNormal;

  float heart(vec2 p){
    if (p.y>.38) return length(p-vec2(.49,.38))-.49;
    float tip=(p.y+1.)/1.38;
    return p.x-.98*tip*(1.65-.65*tip);
  }

  float inlay(vec2 p){
    p.x=abs(p.x);
    if (suit==1.) return heart(p);
    if (suit==2.) return p.x*1.13+abs(p.y)-1.;
    float stem=max(p.x-.12-.22*smoothstep(.46,1.,-p.y),abs(p.y+.66)-.34);
    if(suit==3.){
      float crown=length(p-vec2(0.,.51))-.49;
      float side=length(p-vec2(.52,-.16))-.46;
      return min(stem,min(crown,side));
    }
    return min(stem,heart(vec2(p.x,-(p.y-.16)*1.16)));
  }

  // All the inlays are evaluated at the surface of the lacquer. The suit
  // never lifts off the dome at grazing angles, even when the cap recoils.
  vec3 enamel(vec3 base, float edgeLight){
    float theta=atan(vLocal.x,-vLocal.z);
    float panel=abs(fract(theta*(5./6.2831853)+.5)-.5);
    vec2 uv=vec2(panel/.196,(vLocal.y-4.04)/.78);
    float shape=inlay(uv);
    float lozenge=abs(panel-.367)*35.+abs(uv.y+.09)*1.36-1.;
    float sd=min(shape,lozenge);
    float aa=max(.018,fwidth(sd));
    float foil=1.-smoothstep(-aa,aa,sd-.055);
    float ivory=1.-smoothstep(-aa,aa,sd+.073);
    vec3 gold=mix(vec3(1.21,.51,.09),vec3(2.14,1.32,.52),ivory);
    return mix(base,gold*(.85+edgeLight*.18+strike),foil);
  }

  void main(){
    vec3 view=normalize(cameraPosition-vPoint);
    vec3 N=normalize(vNormal);
    vec3 ray=reflect(-view,N);
    float fresnel=pow(1.-clamp(dot(view,N),0.,1.),4.);
    // Bulbs sit in a concave brass channel. The hot filament and the
    // wider reflection travel together, on both presets.
    if(vZone.z>4.5 && vZone.z<5.5){
      float u=vZone.x*.81;
      float pulse=.5+.5*sin(1.64*floor(u)-time*5.);
      float r=length(vec2((fract(u)-.5)*2.45,vZone.y));
      float blur=min(1.,fwidth(u)*2.);
      float bulb=1.-smoothstep(.26,.37+blur*.44,r);
      vec3 trough=vec3(.268,.062,.009)+vec3(.71,.158,.018)*exp(-r*2.);
      vec3 lit=trough+vec3(1.,.55,.18)*(1.7+6.2*pulse)*bulb;
      gl_FragColor=vec4(mix(lit,vec3(.72,.258,.045),smoothstep(.32,1.,blur)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
      return;
    }
    float metal=vZone.x;
    float lamp=vZone.y;
    float kind=vZone.z;
    float key=max(0.,dot(N,vec3(.46,.71,-.53)));
    float sky=N.y*.5+.5;
    float facet=clamp(dot(N,vec3(-.73,.26,.63)),0.,1.);
    vec2 uv=vec2(atan(ray.x,ray.z)/6.2831853+.5,ray.y*.5+.5);
    vec3 room=texture2D(marquee,uv,.15).rgb*6.1;
    room+=vec3(.022,.026,.044)*(.7+.3*ray.y);
    vec3 ambient=mix(vec3(.065,.03,.026),vec3(.378,.35,.39),sky);
    vec3 tint=vBase;
    vec3 lit=tint*(ambient+.42*key+.18*facet);
    float shine=.04+.30*fresnel;
    vec3 reflected=mix(vec3(shine),mix(tint,vec3(1.),fresnel*.48),metal);
    vec3 body=lit*(1.-.82*metal)+room*reflected;
    // The pocket bed is recessed between the keys. Keep the enamel
    // visible even when looking straight into a chandelier reflection.
    float radius=length(vLocal.xz);
    if(radius>78. && radius<108. && vLocal.y<-.75 && metal<.75){
      float u=abs(fract(atan(vLocal.x,vLocal.z)*37./6.2831853)-.5)*2.;
      float edge=smoothstep(.58,1.,u);
      body=(body*.55+.42*tint)*(1.-.55*edge);
    }
    if(abs(kind-7.)<.5){
      // Polished ivory picks up the brass lights above the lacquered red bed.
      float apron=smoothstep(.04,.94,-N.y);
      float gloss=max(0.,dot(ray,normalize(vec3(.36,.86,-.43))));
      body*=1.-.55*apron;
      body+=vec3(.27,.038,.017)*apron*(1.-apron);
      body+=room*(.13+.15*fresnel);
      body+=vec3(1.,.91,.79)*(.58*pow(gloss,9.)+2.6*pow(gloss,125.));
    }else if(abs(kind-6.)<.5){
      vec2 p=vec2(vLocal.x+vLocal.z,vLocal.y*.66);
      vec2 uv=vec2(p.x+p.y,p.x-p.y);
      vec2 cuts=abs(fract(uv)-.5);
      float joint=1.-smoothstep(.006,.032,min(cuts.x,cuts.y));
      body*=1.-.62*joint*(1.-smoothstep(.12,.54,fwidth(uv.x)));
      body+=vec3(.19,.072,.01)*joint*.32;
      body*=.65+.35*smoothstep(.0,4.,abs(vLocal.y-4.8));
    }else if(abs(kind-1.)<.5){
      // The exposed shoulder of the cap picks up the room’s key light.
      body+=tint*(.26*facet+.115*sky);
      body=enamel(body,room.r);
    }else if(abs(kind-2.)<.5){
      lamp*=1.+strike*3.4;
    }else if(abs(kind-3.)<.5){
      float chase=sin(atan(vLocal.x,vLocal.z)*16.-time*5.);
      lamp*=.74+.29*chase;
    }else if(abs(kind-4.)<.5){
      // Dark bronze channels pressed into the surface of the dish.
      float r=length(vLocal.xz);
      float lines=cos(r*9.)*.5+.5;
      body*=.71-lines*lines*lines*.22*(1.-smoothstep(.12,.34,fwidth(r)));
    }
    gl_FragColor=vec4(body+tint*lamp*(abs(kind-2.)<.5?1.:.68),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export function gameMaterial(map, clock, suit = 0) {
  return new T.ShaderMaterial({
    name: 'Jackpot / champagne brass and cherry enamel',
    vertexColors: true,
    fog: true,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      marquee: { value: map },
      time: clock,
      suit: { value: suit },
      strike: { value: 0 },
    },
    vertexShader: vertex,
    fragmentShader: fragment,
  });
}
