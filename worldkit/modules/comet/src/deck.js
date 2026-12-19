import * as T from 'three';

function replaceShader(source, anchor, patch) {
  if (!source.includes(anchor))
    throw new Error('Missing comet deck shader chunk ' + anchor);
  return source.replace(anchor, patch);
}

// One repeating physical tile, including the coarse mineral boundaries.
// Filter them along with the surface grain at grazing angles.
function crystalMap() {
  const n = 256;
  let seed = 13817;
  const rng = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
  const data = new Uint8Array(n * n * 4);
  const field = Float32Array.from({ length: n * n }, rng);
  const noise = (x, y, step) => {
    const ix = Math.floor(x / step),
      iy = Math.floor(y / step);
    const u = T.MathUtils.smoothstep(x / step - ix, 0, 1),
      v = T.MathUtils.smoothstep(y / step - iy, 0, 1);
    const row = (j) =>
      T.MathUtils.lerp(
        field[((j * step) % n) * n + ((ix * step) % n)],
        field[((j * step) % n) * n + (((ix + 1) * step) % n)],
        u,
      );
    return T.MathUtils.lerp(row(iy), row(iy + 1), v);
  };
  const sites = Array.from({ length: 64 }, () => [
    0.1 + rng() * 0.8,
    0.1 + rng() * 0.8,
  ]);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      const chip = noise(x, y, 4),
        flow = noise(y + 155, x, 16),
        grain = rng();
      const u = x / 32 + 0.08 * chip,
        v = y / 32 + 0.12 * flow;
      let first = Infinity,
        second = Infinity;
      for (let a = Math.floor(u) - 1; a <= Math.floor(u) + 1; a++)
        for (let b = Math.floor(v) - 1; b <= Math.floor(v) + 1; b++) {
          const [dx, dy] = sites[(a & 7) + (b & 7) * 8];
          const r = (a + dx - u) ** 2 + (b + dy - v) ** 2;
          if (r < first) {
            second = first;
            first = r;
          } else if (r < second) second = r;
        }
      data[i] = 255 * (0.26 * chip + 0.48 * flow + 0.26 * grain);
      data[i + 1] =
        255 *
        (0.45 * noise(x + 37, y, 8) + 0.32 * noise(x, y, 32) + 0.23 * grain);
      data[i + 2] = 255 * (0.48 * noise(x, y, 64) + 0.36 * flow + 0.16 * chip);
      data[i + 3] = 255 * Math.exp(-28 * (second - first));
    }
  const tile = new T.DataTexture(data, n, n);
  tile.name = 'Comet / fissures and inclusions';
  tile.generateMipmaps = true;
  tile.minFilter = T.LinearMipmapLinearFilter;
  tile.magFilter = T.LinearFilter;
  tile.anisotropy = 4;
  tile.wrapS = tile.wrapT = T.RepeatWrapping;
  tile.needsUpdate = true;
  return tile;
}

const common = /* glsl */ `
 varying vec2 station;
 uniform float halfSpan;
 uniform vec4 laneDashes;
 #ifdef COMET_BREAKS
   uniform vec2 breaksAt[COMET_BREAKS];
 #endif
 #ifdef COMET_CHANNELS
   uniform vec4 channels[COMET_CHANNELS];
 #endif
 const vec3 amber=vec3(1.,.39,.068);
 const vec3 turquoise=vec3(.015,1.,.782);
 float ink(float d,float r,float footprint){
   float aa=max(.0002,footprint*.55);
   return (1.-smoothstep(max(0.,r-aa),r+aa,abs(d)))*min(1.,r/aa);
 }
 float interval(float x,float start,float end,float footprint){
   float w=max(.001,footprint*.55);
   return smoothstep(start-w,start+w,x)*(1.-smoothstep(end-w,end+w,x));
 }
 float gapAt(float x,float pitch){
   return abs(mod(x+pitch*.5,pitch)-pitch*.5);
 }
`;

const crystal = /* glsl */ `
  vec2 p=station;
  vec2 pixel=max(fwidth(p),vec2(.0001));
  float dx=pixel.x,ds=pixel.y;
  float s=p.y,x=abs(p.x),edge=halfSpan-x;
  vec4 veil=texture2D(minerals,p*vec2(.011,.005));
  vec4 flaw=texture2D(minerals,p*vec2(.03125,.019)+veil.rg*.21+vec2(.1,.2));
  vec4 film=texture2D(minerals,p*vec2(.155,.115)+flaw.rg*.12);
  vec4 polish=texture2D(minerals,p*vec2(.54,.21));
  float cloudy=smoothstep(.36,.77,.58*flaw.b+.42*film.b);
  float fissure=(flaw.a*.73+film.a*.31)*(.21+.49*cloudy+.66*veil.b);
  float core=1.-smoothstep(.17,.69,x/halfSpan);
  float falloff=smoothstep(.0,3.,edge);
  float border=1.-smoothstep(1.6-dx,1.66+dx,edge);
  float lip=ink(edge-1.59,.104,dx);
  float insulated=ink(edge-.73,.31,dx);
  float studs=ink(gapAt(s,4.),.13,ds)*insulated;
  float detent=ink(gapAt(s+edge*.65,8.),1.5,ds+dx*.65)*insulated;
  float jointS=gapAt(s,12.);
  float jointX=gapAt(x-halfSpan/6.,halfSpan/3.);
  float seal=max(ink(jointS,.072,ds),ink(jointX,.055,dx));
  // The capture tabs are tucked under the beveled corners. Teardrop
  // washers and dark seals separate each uninterrupted slab of silica.
  float clip=ink(jointS+jointX,.56,ds+dx);
  float pin=ink(length(vec2(jointX,jointS)-.162),.067,dx+ds);
  float gasket=max(ink(jointS,.18,ds),ink(jointX,.135,dx));
  float registerMark=ink(jointX-.224,.047,dx)*interval(jointS,.7,1.26,ds);
  float hairlines=ink(gapAt(x+.12*film.g,.41),.011,dx)*smoothstep(.5,.68,polish.b);
  float highlight=max(ink(gapAt(s+.072,12.),.015,ds),ink(gapAt(x-halfSpan/6.+.054,halfSpan/3.),.014,dx));
  float guides=ink(edge-2.35,.078,dx)+ink(edge-2.74,.033,dx);
  float taper=ink(gapAt(s,36.),2.56,ds)*ink(edge-3.45,.28,dx);
  float dash=gapAt(s-laneDashes.z,laneDashes.y);
  float lane=ink(x-laneDashes.x,.073,dx)*(.24+.64*ink(dash,laneDashes.w*.5,ds));
  vec3 ocean=mix(vec3(.029,.126,.245),vec3(.112,.321,.439),cloudy);
  ocean=mix(ocean,vec3(.018,.10,.178),.41*core);
  ocean+=vec3(.18,.35,.45)*(fissure+.17*hairlines+.095*veil.a);
  ocean=mix(ocean,vec3(.024,.061,.099),gasket*.72);
  ocean=mix(ocean,vec3(.28,.39,.45),clip);
  ocean+=vec3(.46,.76,.92)*(highlight*.74+pin+registerMark*.68);
  ocean*=1.-.62*seal;
  vec3 enamel=mix(vec3(.68,.679,.61),vec3(.036,.083,.137),insulated);
  enamel*=.91+.17*film.g-.4*seal;
  vec3 crystal=mix(ocean,enamel,border)*(.49+.51*falloff);

  // Route-space paint is part of the glass surface. The gliding channels
  // use the same signed lateral limits as propulsion and the gas effects.
  float surf=0.,ticks=0.,traces=0.;
  #ifdef COMET_CHANNELS
  for(int k=0;k<COMET_CHANNELS;k++){
    vec4 bounds=channels[k];
    float trail=interval(s,bounds.x,bounds.y,ds);
    float width=bounds.w-bounds.z;
    float d=abs(p.x-.5*(bounds.z+bounds.w));
    float activeLane=interval(p.x,bounds.z,bounds.w,dx)*trail;
    float arrow=gapAt(s-bounds.x+1.13*d,24.);
    float barb=ink(arrow,1.2,ds+1.13*dx)+ink(arrow-4.7,.19,ds+1.13*dx);
    surf+=activeLane;
    ticks+=activeLane*barb*ink(d,width*.32,dx);
    traces+=trail*ink(d-width*.475,.16,dx);
  }
  #endif
  float caution=0.,runway=0.;
  #ifdef COMET_BREAKS
  for(int i=0;i<COMET_BREAKS;i++){
    float launch=breaksAt[i].x-s;
    float arrival=s-breaksAt[i].y;
    float bank=interval(launch,0.,137.,ds);
    float blaze=ink(gapAt(launch-.86*x,20.),1.24,ds+.86*dx)*ink(x,10.5,dx);
    float stripes=ink(gapAt(launch+.81*x,9.),1.95,ds+.81*dx)*interval(edge,2.8,6.5,dx);
    caution+=max(ink(launch-1.15,1.,ds),max(blaze,stripes))*bank;
    float marker=interval(arrival,.5,6.5,ds)*ink(gapAt(x,3.15),1.1,dx);
    float shoulder=interval(arrival,0.,212.,ds)*ink(edge-3.9,.68,dx)*ink(gapAt(arrival,21.),6.,ds);
    runway+=max(marker,max(ink(arrival-10.,.51,ds),shoulder));
  }
  #endif

  float accent=clamp(max(guides+lip+lane,studs),0.,1.);
  float gold=max(caution,taper+detent*.64);
  float wake=clamp(ticks+traces,0.,1.);
  vec3 iceWhite=vec3(.66,.89,1.);
  crystal=mix(crystal,vec3(.014,.325,.393),surf*.74);
  crystal=mix(crystal,iceWhite,accent);
  crystal=mix(crystal,amber,gold);
  crystal=mix(crystal,turquoise,max(runway,wake));
  diffuseColor.rgb=crystal;
  vec3 acrossView=normalize(deckRight);
  vec3 alongView=normalize(cross(acrossView,normal));
  vec2 ripple=(flaw.gr-.5)*.053+(film.rg-.5)*.031+(polish.rg-.5)*.009;
  normal=normalize(normal+acrossView*ripple.x+alongView*ripple.y);
  float grazing=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.);
  float opaquePaint=clamp(max(max(max(gold,accent),max(runway,wake)),max(max(border,clip),gasket*.66)),0.,1.);
  diffuseColor.a=mix(clamp(opacity+.16*core+.11*cloudy+.16*fissure+.27*grazing+.16*surf,.25,.96),1.,opaquePaint);
  roughnessFactor=clamp(.164+.16*cloudy+.08*(polish.g-.5)+.17*border,.14,.54);
  metalnessFactor=.17+.22*insulated;
  totalEmissiveRadiance+=crystal*.29+
    iceWhite*(.91*lip+.46*guides+.27*lane+.27*pin+.23*registerMark)+
    amber*(.59*detent+.7*taper+1.15*caution)+
    turquoise*(1.68*runway+1.75*wake+.07*surf);
`;

const reflections = /* glsl */ `
  // Reflect the adjacent amber guard lamp in the local plane. Footprint
  // and distance widen the streak before the tiny periodic cuts alias.
  vec3 ray=reflect(-normalize(vViewPosition),normal);
  float axis=dot(ray,acrossView);
  float run=(halfSpan-p.x*sign(axis))/max(.02,abs(axis));
  float lampStation=s+run*dot(ray,alongView);
  float err=run*dot(ray,normal)-.74;
  float blur=.12+.013*run;
  float shine=exp(-abs(err)/blur)*(1.-smoothstep(8.,55.,run));
  float facets=.24+.64*ink(gapAt(lampStation,12.),3.25,ds+run*.14);
  vec3 spec=totalSpecular;
  spec/=1.+1.2*max(max(spec.r,spec.g),spec.b);
  outgoingLight=totalDiffuse+spec+totalEmissiveRadiance+amber*shine*facets*(.32+film.r*.75);
`;

const trim = /* glsl */ `
  float s=station.y;
  float y=rimHeight;
  float dz=max(.001,fwidth(s));
  float dy=max(.001,fwidth(y));
  float panel=gapAt(s,12.);
  float recess=ink(y-.69,.247,dy);
  float inlay=ink(y-.725,.132,dy);
  float joint=ink(panel,.09,dz);
  float gasket=ink(panel,.17,dz);
  float facets=ink(gapAt(s,.35),.037,dz);
  float reflector=ink(y-.636,.032,dy);
  float shadow=ink(y-.488,.025,dy);
  float warm=ink(gapAt(s+6.,12.),3.8,dz);
  float block=ink(gapAt(s+1.12,12.),.59,dz);
  float shoe=ink(y-.21,.18,dy);
  float piping=ink(y-1.046,.037,dy);
  float fasteners=shoe*ink(y-.235,.036,dy)*ink(gapAt(s,1.2),.053,dz);
  vec3 metal=vec3(.024,.059,.126);
  vec3 shell=mix(vec3(.74,.71,.613),metal,max(recess,shoe));
  shell=mix(shell,vec3(.35,.4,.41),gasket);
  shell=mix(shell,vec3(.004,.016,.029),shadow);
  shell=mix(shell,vec3(.075,.13,.205),joint);
  vec3 light=amber*(1.25*warm+.14)+vec3(.6,.83,1.)*block;
  diffuseColor.rgb=shell;
  totalEmissiveRadiance+=shell*.17+light*(inlay*1.93*(1.-.35*facets)+.67*reflector)+vec3(.31,.55,.88)*piping+fasteners*.37;
  roughnessFactor=.305+recess*.22;
  metalnessFactor=.24+shoe*.4;
`;

function finish(
  mat,
  { width, minerals, jumps, currents, laneDashes },
  isGlass,
) {
  // The same deck can run continuously. Omit unused paint, including the
  // array uniforms, so courses without gaps need no invented stations.
  if (isGlass && jumps.length) mat.defines.COMET_BREAKS = jumps.length;
  if (isGlass && currents.length) mat.defines.COMET_CHANNELS = currents.length;
  mat.customProgramCacheKey = () =>
    isGlass ? 'comet-laminate-v1' : 'comet-rails-v1';
  mat.onBeforeCompile = (shader) => {
    if (isGlass) {
      const { offset, repeat, center, length } = laneDashes;
      shader.uniforms.minerals = { value: minerals };
      shader.uniforms.halfSpan = { value: width / 2 };
      shader.uniforms.laneDashes = {
        value: new T.Vector4(offset, repeat, center, length),
      };
      if (jumps.length)
        shader.uniforms.breaksAt = {
          value: jumps.map((j) => new T.Vector2(j.takeoff, j.landingStart)),
        };
      if (currents.length)
        shader.uniforms.channels = {
          value: currents.map(
            (c) => new T.Vector4(c.start, c.end, c.min, c.max),
          ),
        };
    }
    const varying = isGlass
      ? 'varying vec3 deckRight;'
      : 'varying float rimHeight;';
    shader.vertexShader =
      'attribute vec2 roadCoord; varying vec2 station;' +
      varying +
      (isGlass ? 'attribute vec3 across;' : 'attribute float rim;') +
      '\n' +
      replaceShader(
        shader.vertexShader,
        '#include <uv_vertex>',
        '#include <uv_vertex>\n station=roadCoord.yx;' +
          (isGlass ? 'deckRight=normalMatrix*across;' : 'rimHeight=rim;'),
      );
    shader.fragmentShader =
      common +
      varying +
      'uniform sampler2D minerals;\n' +
      replaceShader(
        shader.fragmentShader,
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\n' + (isGlass ? crystal : trim),
      );
    if (isGlass)
      shader.fragmentShader = replaceShader(
        shader.fragmentShader,
        '#include <opaque_fragment>',
        reflections + '\n#include <opaque_fragment>',
      );
  };
  return mat;
}

// Distances are metres along the surface. Mark both sides at the same
// unsigned offset. Callers own both materials and the shared mineral map.
export function createCometDeck({
  width,
  jumps = [],
  currents = [],
  laneDashes = { offset: width / 4, repeat: 24, center: 0, length: 7.2 },
}) {
  const minerals = crystalMap();
  const inputs = { width, minerals, jumps, currents, laneDashes };
  const deck = finish(
    new T.MeshStandardMaterial({
      name: 'Comet / laminated silica',
      color: 0xa2cdf6,
      transparent: true,
      opacity: 0.49,
      envMapIntensity: 0.7,
      roughness: 0.22,
      metalness: 0.16,
      side: T.DoubleSide,
      forceSinglePass: true,
    }),
    inputs,
    true,
  );
  const rail = finish(
    new T.MeshStandardMaterial({
      name: 'Comet / ceramic edge guides',
      color: 0xffedd1,
      roughness: 0.36,
      envMapIntensity: 0.53,
    }),
    inputs,
    false,
  );
  return { deck, rail, minerals };
}
