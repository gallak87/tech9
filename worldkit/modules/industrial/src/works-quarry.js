import * as T from 'three';

// Piecewise planar faults give the mountain a broken profile. The long cuts
// follow a different strike from the smaller cross-joints. Keep the toe and
// the low plain entirely on the supplied ground.
function fault(u, v) {
  const i = Math.floor(u),
    j = Math.floor(v),
    a = u - i,
    b = v - j;
  const at = (x, z) => {
    let n = Math.imul(x, 73856093) ^ Math.imul(z, 19349663);
    n = Math.imul(n ^ (n >>> 13), 0x5bd1e995);
    return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
  };
  const side = at(i + 1, j) * a + at(i, j + 1) * b;
  const k = a + b - 1;
  return k <= 0
    ? side - k * at(i, j)
    : (1 - b) * at(i + 1, j) + (1 - a) * at(i, j + 1) + k * at(i + 1, j + 1);
}

export function quarryRidgeRelief(x, z, height) {
  const rise = T.MathUtils.smoothstep(height, 125, 800);
  if (!rise) return 0;
  const spur = fault((x - z * 0.48) / 480, (z + x * 0.48) / 380);
  const gully = Math.abs(
    fault((x + z * 0.67) / 210, (z - x * 0.67) / 380) - 0.44,
  );
  const ledge = fault((x - z * 0.72) / 142, (z + x * 0.72) / 185);
  const cut = (spur - 0.46) * 310 + (gully - 0.25) * 235 + (ledge - 0.5) * 92;
  const beds = (height + cut + x * 0.086 - z * 0.049) / 205;
  const fraction = beds - Math.floor(beds);
  return (
    rise *
    (cut + 145 * (T.MathUtils.smoothstep(fraction, 0.29, 0.86) - fraction))
  );
}

// Layered quarry stone in world metres. The broad clay seams use the same
// cracked granite at a compressed bedding angle. Project the open fractures
// independently so the joints continue across ledge tops and down the face.
const stone = `
  vec3 p=quarryPoint;
  vec3 N=normalize(cross(dFdx(p),dFdy(p)));
  vec3 w=N*N;
  w*=w;w/=max(.001,w.x+w.y+w.z);
  float distanceToRock=length(cameraPosition-p);
  float ledge=smoothstep(.58,.94,abs(N.y));
  float grain=.204, fault=.204, shale=.204, deposit=.204;
  #ifdef USE_MAP
    vec3 a=p/63.;
    vec3 b=vec3(.82*p.x+.57*p.z,p.y*.76,.82*p.z-.57*p.x)/470.;
    vec3 detail=texture2D(map,a.yz).rgb*w.x+
      texture2D(map,a.xz+.26).rgb*w.y+texture2D(map,a.xy+.61).rgb*w.z;
    grain=dot(detail,vec3(.36,.21,.43));
    fault=texture2D(map,b.xy).r*w.z+texture2D(map,b.zy+.23).r*w.x+
      texture2D(map,b.xz+.55).r*w.y;
    float folded=p.y+.082*p.x-.04*p.z+sin(.003*p.x+.001*p.z)*35.;
    float strike=.80*p.x+.66*p.z;
    shale=texture2D(map,vec2(strike*.002,folded*.008)).b;
    deposit=texture2D(map,vec2(p.x-p.z*.5,folded)*.00079+.19).g;
  #endif
  float joint=1.-smoothstep(.07,.185,fault);
  float band=smoothstep(.085,.26,shale);
  float rust=smoothstep(.12,.32,deposit+.37*(fault-.2));
  vec3 shaleColour=mix(vec3(.36,.37,.42),vec3(1.15,.80,.56),rust);
  vec3 limestone=mix(vec3(.89,.76,.61),vec3(1.37,1.07,.76),rust);
  vec3 rock=mix(shaleColour,limestone,band*.83);
  float dust=ledge*smoothstep(.09,.28,grain*.58+fault*.42);
  rock=mix(rock,vec3(1.22,1.03,.78),dust*.72);
  float remote=smoothstep(900.,3800.,distanceToRock);
  float tone=clamp(.42+1.25*grain+1.51*fault,.40,1.57);
  tone=mix(tone,.91,.44*remote);
  diffuseColor.rgb*=mix(rock,vec3(.67,.64,.61),remote*.38)*tone*(1.-joint*.36);
  diffuseColor.rgb*=rockExposure*mix(vec3(.92,.91,.90),vec3(.61,.73,.84),remote);
  // Scale the relief with the source and its on-screen footprint; small
  // fractures disappear smoothly when their mip no longer resolves them.
  float relief=((grain-.2)*.87+(fault-.2)*7.5+(shale-.2)*2.6)*(1.-remote*.56);
`;

export function createWorksQuarryMaterial() {
  const material = new T.MeshStandardMaterial({
    name: 'Industrial / cut shale and limestone benches',
    color: '#a29a91',
    roughness: 0.94,
    metalness: 0.01,
    fog: false,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 quarryPoint; varying float rockExposure; attribute float quarryExposure;',
      )
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nquarryPoint=(modelMatrix*vec4(transformed,1.)).xyz;rockExposure=quarryExposure;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 quarryPoint; varying float rockExposure;',
      )
      .replace('#include <map_fragment>', stone)
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        vec3 rx=cross(dy,normal),ry=cross(normal,dx);
        float det=dot(dx,rx);
        vec3 slope=(dFdx(relief)*rx+dFdy(relief)*ry)/max(.00001,abs(det));
        normal=normalize(normal-sign(det)*slope/(1.+length(slope)*.86));`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
        float haze=1.-exp(-max(0.,distanceToRock-450.)*.000128);
        outgoingLight=mix(outgoingLight,vec3(.24,.32,.438),min(.84,haze));
        #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => 'industrial/quarry-strata-v1';
  return material;
}
