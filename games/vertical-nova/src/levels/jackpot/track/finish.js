import * as T from 'three';
import { seededRandom } from '../../../track/geometry.js';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';

// Two independent polished-stone slopes, mottled body colour and fine grit.
// Wrap both the knots and their derivatives across the mipmapped tile.
function stoneMap() {
  const random = seededRandom(71963);
  const size = 256;
  const knots = Float32Array.from({ length: size * size }, random);
  const sample = (x, y, count) => {
    const i = Math.floor(x),
      j = Math.floor(y);
    const u = T.MathUtils.smootherstep(x - i, 0, 1);
    const v = T.MathUtils.smootherstep(y - j, 0, 1);
    const a = (j % count) * size;
    const b = ((j + 1) % count) * size;
    const c = i % count;
    const d = (i + 1) % count;
    return T.MathUtils.lerp(
      T.MathUtils.lerp(knots[a + c], knots[a + d], u),
      T.MathUtils.lerp(knots[b + c], knots[b + d], u),
      v,
    );
  };
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const cloud = sample(x / 64, y / 64, 4);
      const wave = sample(x / 16, y / 16, 16);
      const ripple = sample(x / 4, y / 4, 64);
      data[i] = 255 * (0.65 * wave + 0.35 * ripple);
      data[i + 1] = 255 * sample((y + 49) / 8, (x + 157) / 8, 32);
      data[i + 2] =
        255 * (0.4 * cloud + 0.3 * wave + 0.2 * ripple + 0.1 * random());
      data[i + 3] = 255 * random();
    }
  }
  const map = new T.DataTexture(data, size, size);
  map.name = 'Jackpot / honed obsidian';
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

const common = /* glsl */ `
 varying vec2 boulevard;
 uniform float marqueePhase;
 float etched(float d,float radius,float width){
   float aa = max(.001,width*.51);
   return (1.-smoothstep(max(0.,radius-aa),radius+aa,abs(d)))*min(1.,radius/aa);
 }
 float repeatGap(float station,float period){
   return abs(mod(station+.5*period,period)-.5*period);
 }
 float chase(float station){
   float phase = .265*station-marqueePhase;
   return .62+.55*smoothstep(-.5,1.,cos(phase));
 }
`;

const marble = /* glsl */ `
  vec2 p = boulevard;
  float x = abs(p.x), s = p.y;
  vec2 footprint = fwidth(p);
  float edge = 20.-x;
  float shoulder = smoothstep(17.59-footprint.x,17.64+footprint.x,x);
  vec4 mineral = texture2D(blackStone,p*vec2(.056,.071));
  vec4 detail = texture2D(blackStone,p*vec2(.31,.39)+mineral.rg*.12);
  vec4 fleck = texture2D(blackStone,p*vec2(.85,1.4));
  float dust = (detail.a-.5)*.69+(fleck.a-.5)*.31;
  float level = .58*mineral.b+.42*detail.b;
  vec2 cloudUV = mat2(.34,.19,-.17,.078)*p + mineral.gb*.053 + detail.gr*.014;
  float seamWave = texture2D(blackStone,cloudUV).b + .097*detail.g;
  float marbleGrain = (1.-smoothstep(.001,.019,abs(seamWave-.58)))*(1.-smoothstep(.01,.25,footprint.x+footprint.y));
  vec3 stone = vec3(.022,.021,.033)*(.51+.94*level+.38*dust+.62*marbleGrain);

  // Brass collars extend just past the shared Vector hardware at the
  // two launch pads. The hardware itself retains its spent state.
  float collar=0.;
  for(int k=0;k<2;k++){
    float z=abs(s-transfers[k].x+95.);
    float cut=abs(x-11.5);
    float frame=etched(cut,.12,footprint.x)+etched(cut-.43,.045,footprint.x);
    float tabs=etched(x-12.65,.54,footprint.x)*etched(repeatGap(z,6.),.54,footprint.y);
    collar=max(collar,(frame+tabs)*(1.-smoothstep(24.9,26.,z)));
  }

  // Polished rectangular slabs. Bilateral inlays keep the apex clear.
  float joint = max(etched(repeatGap(x-2.,4.),.016,footprint.x),
                    etched(repeatGap(s,6.),.022,footprint.y));
  float lane = etched(x-7.55,.096,footprint.x);
  float line = max(etched(edge-2.5,.102,footprint.x),etched(edge-3.,.039,footprint.x));
  float lip = max(etched(edge-.22,.097,footprint.x),etched(edge-2.24,.038,footprint.x));
  float sideline = max(line,lip);
  float d = repeatGap(s,12.);
  float facet = abs(edge-1.24)*1.66+d*.46;
  float diamond = etched(facet-.78,.058,1.66*footprint.x+.46*footprint.y);
  float inlay = min(1.,max(collar,max(lane,max(sideline,diamond))));
  float threshold = 0.,receiving = 0.;
  for(int i=0;i<2;i++){
    float launch = transfers[i].x-s;
    float land = s-transfers[i].y;
    float v = launch-.74*edge;
    float approach = max(etched(v-7.,.56,footprint.y),etched(v-14.,.27,footprint.y))
                     *smoothstep(10.,16.,x);
    threshold += max(approach, etched(launch-1.1,.63,footprint.y));
    receiving += etched(land-1.,.8,footprint.y);
  }
  vec3 lacquer = vec3(.315,.004,.017)*(.74+.57*level);
  vec3 leaf = vec3(.95,.54,.20)*(.73+.58*detail.r);
  float brass = max(inlay,max(threshold,receiving));
  float occlusion = smoothstep(.0,1.85,edge);
  diffuseColor.rgb = mix(mix(stone,lacquer,shoulder),leaf,brass);
  diffuseColor.rgb *= (1.-joint*.42)*mix(.32,1.,occlusion);
  totalEmissiveRadiance += stone*.31 + lacquer*shoulder*.17 + leaf*(inlay*.305+threshold*.79+collar*.42)
           + vec3(.31,.87,1.0)*receiving;
  metalnessFactor = mix(.035,.76,brass);
  roughnessFactor = clamp(.176+.16*(detail.b-.5)+.073*(mineral.r-.5)+.055*dust+.13*joint,.13,.39);

  vec3 across = normalize(acrossView);
  vec3 along = normalize(cross(across,normal));
  // The polish follows the banking. A coarse film below the grain breaks up
  // glints into long streaks rather than a pixel-sized field of highlights.
  vec2 slope = (mineral.rg-.5)*vec2(.021,.038) + (detail.gr-.5)*vec2(.016,.025)
             + (fleck.rg-.5)*.008;
  normal = normalize(normal + (across*slope.x + along*slope.y)*(1.-.50*brass));
`;

const reflections = /* glsl */ `
  vec3 viewRay = -normalize(vViewPosition);
  vec3 bounced = reflect(viewRay,normal);
  vec3 ray = vec3(dot(bounced,across),-dot(viewRay,normal),dot(bounced,along));
  float fresnel = pow(1.-clamp(ray.y,0.,1.),3.);
  float side = sign(ray.x);
  float lateralRay = max(.019,abs(ray.x));
  float distanceToWall = (20.-p.x*side)/lateralRay;
  float hit = mod(s + distanceToWall*ray.z,boulevardLength);
  float wallY = distanceToWall*ray.y;
  float roulette = step(0.,side)*smoothstep(138.,185.,hit)*(1.-smoothstep(545.,588.,hit));
  float fasciaY = 2.-1.28*roulette;
  float reach = 1.-smoothstep(48.,95.,distanceToWall);
  float rim = 1.-smoothstep(fasciaY-.05,fasciaY+.26,wallY);
  float blur = .062+.006*distanceToWall;
  float light = exp(-abs(wallY-fasciaY*.75)/(.139+blur));
  float glare = exp(-repeatGap(hit,1.55)/(.097+blur));
  vec3 wall = vec3(.13,.004,.015)*(.74+.6*level);
  wall += vec3(1.,.42,.115)*(light*(.32+glare*3.)*chase(hit)
             + .61*exp(-abs(wallY-fasciaY)/blur));
  wall *= reach;

  // Project the nearby Art Deco piers and vertical neon into the stone.
  // The hall is open toward the wheel. The exterior strip retains a much
  // sparser broken rhythm with cooler neon and pink hotel highlights.
  float bay = mod(s + ray.z*(distanceToWall+6.8/lateralRay),boulevardLength);
  float h = (distanceToWall+6.8/lateralRay)*ray.y;
  float hall = max(max(1.-smoothstep(395.,475.,bay),smoothstep(boulevardLength-397.,boulevardLength-310.,bay))*(1.-roulette),
                   max(smoothstep(2290.,2370.,bay)*(1.-smoothstep(2590.,2650.,bay)),
                       smoothstep(4630.,4700.,bay)*(1.-smoothstep(5440.,5520.,bay))));
  float column = repeatGap(bay,18.);
  float blade = repeatGap(bay+2.1,54.);
  float fade = smoothstep(.1,3.6,h)*(1.-smoothstep(26.,36.,h))
               *(1.-smoothstep(110.,235.,distanceToWall));
  float stripe = exp(-column*.33)*.31+exp(-column*1.38)*1.35+exp(-abs(column-1.6)*2.)*.39;
  vec3 glow = vec3(1.0,.39,.115)*stripe*(.29+hall*.87);
  glow += vec3(.92,.033,.127)*exp(-blade*.57)*.85;
  glow += vec3(.055,.46,.88)*exp(-repeatGap(bay-10.,72.)*.52)*(.78-.48*hall);
  vec3 local = mix(glow*fade,wall,rim*reach);

  // Intersect the reflected ray with the nearest curved bumper skirt in
  // unrolled surface coordinates, including socket, rubber and cyan ring.
  for(int i=0; i<DRUM_COUNT; i++){
    vec2 delta = drumCenters[i] - p;
    if(abs(delta.y)<90. && delta.x*side>0.){
      float advance = dot(delta,ray.xz)/max(.01,dot(ray.xz,ray.xz));
      vec2 tangent = delta - ray.xz*advance;
      float radial = length(tangent);
      float t = advance-sqrt(max(0.,29.16-radial*radial));
      float height = t*ray.y;
      float seen = smoothstep(0.,.4,t)*(1.-smoothstep(4.5,5.4,height))
                   *(1.-smoothstep(4.65,5.68,radial));
      vec3 drum = mix(vec3(.39,.14,.044),vec3(.46,.008,.026),smoothstep(1.8,2.8,height));
      drum += vec3(.02,.73,1.26)*exp(-4.6*abs(height-1.74));
      drum += vec3(.24,.22,.17)*exp(-2.3*abs(height-2.46));
      local = mix(local,drum,seen);
    }
  }
  // Suppress the probe's solar pinprick and preserve the gold racing line.
  vec3 spec = totalSpecular;
  spec /= 1. + 1.51 * max(max(spec.r,spec.g),spec.b);
  float shimmer = (.73+.53*detail.r+.41*dust)*(1.-.79*joint);
  outgoingLight = totalDiffuse+totalEmissiveRadiance+spec +
      local * shimmer * (.17+.44*fresnel) * (1.-.51*brass);
`;

function stoneFinish(track, clock) {
  const grain = stoneMap();
  const mat = new T.MeshStandardMaterial({
    name: 'Jackpot / polished obsidian and gold leaf',
    color: '#2f2b37',
    metalness: 0.07,
    roughness: 0.21,
    envMapIntensity: 0.76,
  });
  const drums = track.bumpers.map((b) => new T.Vector2(b.lateral, b.distance));
  const jumps = track.jumps.map(
    (j) => new T.Vector2(j.takeoff, j.landingStart),
  );
  appendShaderPatch(mat, '/jackpot-obsidian-v1-' + drums.length, (shader) => {
    Object.assign(shader.uniforms, {
      blackStone: { value: grain },
      marqueePhase: clock,
      transfers: { value: jumps },
      boulevardLength: { value: track.length },
      drumCenters: { value: drums },
    });
    shader.vertexShader =
      'attribute vec2 roadCoord; attribute vec3 acrossRoad; varying vec3 acrossView; varying vec2 boulevard;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <uv_vertex>',
        `
        #include <uv_vertex>
        boulevard = roadCoord.yx;
        acrossView = normalMatrix * acrossRoad;
      `,
      );
    shader.fragmentShader =
      common +
      `
      #define DRUM_COUNT ${drums.length}
      uniform sampler2D blackStone;
      uniform vec2 transfers[2];
      uniform vec2 drumCenters[DRUM_COUNT];
      uniform float boulevardLength;
      varying vec3 acrossView;
    ` +
      shader.fragmentShader;
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <normal_fragment_maps>',
      '#include <normal_fragment_maps>\n' + marble,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <opaque_fragment>',
      reflections + '\n#include <opaque_fragment>',
    );
  });
  return { mat, grain };
}

const marquee = /* glsl */ `
  float y = vBevel.x, height = vBevel.y, s = boulevard.y;
  float w = max(.001,fwidth(y)), ds = fwidth(s);
  float cap = smoothstep(.857-w,.88+w,y);
  float foot = max(etched(y-.086,.051,w), etched(y-.575,.017,w));
  float panel = repeatGap(s+.775,12.4);
  float fan = abs(y-.334)*2.9 + panel;
  float filigree = max(etched(fan-.54,.038,ds+2.9*w),etched(fan-.31,.037,ds+2.9*w));
  float seam = etched(panel,.053,ds);
  float gold = max(max(cap,foot),max(filigree,seam));
  float crown = etched(y-.94,.035,w);

  // Bevelled brass sockets and round opal lamps. Integrate the lamp row
  // to its mean coverage at grazing angles before it starts to sparkle.
  float radius = min(.142,.113*height);
  float v = (y-.737)*height;
  float gap = repeatGap(s,1.55);
  float radial = length(vec2(gap,v));
  float aa = max(w*height,ds);
  float detail = 1.-smoothstep(.23,.97,ds);
  float bulb = mix(etched(v,radius,w*height)*radius,etched(radial,radius,aa),detail);
  float socket = etched(radial-radius*1.34,radius*.21,aa)*detail;
  float bezel = max(max(gold,socket),bulb);
  float well = etched(y-.725,.127,w);
  vec3 cherry = vec3(.50,.01,.029)*(1.-.64*well)*(1.-.45*seam);
  vec3 gilt = vec3(.97,.564,.209)*(.79+.21*cap);
  diffuseColor.rgb = mix(cherry,gilt,bezel);
  roughnessFactor = mix(.28,.186,bezel);
  metalnessFactor = mix(.24,.79,bezel);
  float halo = exp(-abs(v)/.21)*mix(.27,exp(-gap/.34),detail);
  totalEmissiveRadiance += cherry*.21 + gilt*(.22*bezel+.77*crown)
     + (vec3(5.3,3.32,1.42)*bulb + vec3(.67,.23,.034)*halo)*chase(s);
`;

const girder = /* glsl */ `
  float x = abs(boulevard.x);
  vec2 w = fwidth(boulevard);
  float rib = etched(repeatGap(boulevard.y,12.4),.23,w.y);
  float gilt = max(etched(x-19.9,.22,w.x),etched(x-15.2,.33,w.x));
  float skirt = smoothstep(20.87,21.03,x);
  diffuseColor.rgb = mix(vec3(.048,.049,.093),vec3(.31,.006,.033),skirt);
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.71,.32,.11),max(gilt,rib*.63));
  totalEmissiveRadiance += vec3(.58,.19,.046)*gilt + vec3(.115,.007,.012)*skirt;
`;

function trimFinish(clock, rail) {
  const mat = new T.MeshStandardMaterial({
    name: rail ? 'Jackpot / ruby marquee' : 'Jackpot / fluted steel',
    metalness: 0.58,
    roughness: 0.37,
  });
  appendShaderPatch(
    mat,
    rail ? '/jackpot-marquee-v1' : '/jackpot-girder-v1',
    (shader) => {
      shader.uniforms.marqueePhase = clock;
      const bevel = rail ? 'varying vec2 vBevel;\n' : '';
      shader.vertexShader =
        'attribute vec2 roadCoord; varying vec2 boulevard;\n' +
        (rail ? 'attribute vec2 bevel;\n' + bevel : '') +
        replaceShader(
          shader.vertexShader,
          '#include <uv_vertex>',
          '#include <uv_vertex>\nboulevard = roadCoord.yx;\n' +
            (rail ? 'vBevel = bevel;\n' : ''),
        );
      shader.fragmentShader =
        common +
        bevel +
        replaceShader(
          shader.fragmentShader,
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\n' + (rail ? marquee : girder),
        );
    },
  );
  return mat;
}

export function jackpotFinish(track) {
  const clock = { value: 0 };
  const { mat, grain } = stoneFinish(track, clock);
  return {
    deck: mat,
    rail: trimFinish(clock, true),
    beam: trimFinish(clock, false),
    cap: new T.MeshStandardMaterial({
      name: 'Jackpot / jump abutments',
      color: '#851634',
      metalness: 0.48,
      roughness: 0.31,
    }),
    grain,
    clock,
  };
}
