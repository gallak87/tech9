import * as THREE from 'three';

// Eight 10 cm structural bands per repeat preserve Zephyr's broad woven grid
// at race distance. Relief and satin-coating roughness remain independent maps.
const REPEAT_METRES = 0.8;
export function createZephyrWeave() {
  const size = 512,
    cell = size / 8;
  const color = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(size * size * 4);
  const roughness = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const phase = (Math.floor(y / cell) - Math.floor(x / cell) + 8) % 4;
      const warp = phase < 2;
      const cross = (((warp ? x : y) % cell) + 0.5) / cell;
      const along =
        ((warp ? phase : phase - 2) + (((warp ? y : x) % cell) + 0.5) / cell) /
        2;
      const crown = Math.pow(Math.sin(cross * Math.PI), 0.55);
      const crossing = Math.sin(along * Math.PI);
      const fibre = Math.sin(cross * Math.PI * 24);
      const i = (y * size + x) * 4;
      const value = 102 + crown * 23 + crossing * 9 + fibre * crown * 2;
      color.set([value, value + 2, value + 3, 255], i);
      height[y * size + x] =
        crown * 0.0009 + crossing * 0.00045 + fibre * crown * 0.000025;
      const r = 233 - crown * 30 - crossing * 14 + fibre * 4;
      roughness.set([r, r, r, 255], i);
    }
  }
  const at = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  const pitch = REPEAT_METRES / size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (at(x - 1, y) - at(x + 1, y)) / (2 * pitch);
      const ny = (at(x, y - 1) - at(x, y + 1)) / (2 * pitch);
      const scale = 1 / Math.hypot(nx, ny, 1);
      normal.set(
        [
          Math.round((nx * scale * 0.5 + 0.5) * 255),
          Math.round((ny * scale * 0.5 + 0.5) * 255),
          Math.round((scale * 0.5 + 0.5) * 255),
          255,
        ],
        (y * size + x) * 4,
      );
    }
  }
  return [color, normal, roughness].map((pixels, i) => {
    const texture = new THREE.DataTexture(pixels, size, size);
    texture.name = `Zephyr metric twill / ${['color', 'normal', 'roughness'][i]}`;
    texture.colorSpace = i === 0 ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(32 / REPEAT_METRES, 2.5 / REPEAT_METRES);
    texture.anisotropy = 8;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  });
}

function patch(source, name, code) {
  const marker = '#include <' + name + '>';
  if (!source.includes(marker))
    throw new Error('Missing basilica raceway shader chunk ' + name);
  return source.replace(marker, marker + '\n' + code);
}

// Metered from the road and sail patterns, never from the camera position.
// Filter on the continuous domain before folding at each inlaid joint.
const masks = `
  varying vec2 bridgeP;
  float bridgeBand(float d,float r,float w){
    w=max(w,.001);
    return (1.-smoothstep(max(0.,r-.5*w),r+.5*w,abs(d)))*min(1.,2.*r/w);
  }
  float foundry(vec2 p) {
    vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
`;

const deck = `
  vec2 pixel=max(fwidth(bridgeP),vec2(.002));
  float station=bridgeP.x;
  float lateral=abs(bridgeP.y);
  float span=max(pixel.x,pixel.y);
  float nearCut=1.-smoothstep(.4,2.,span);
  float along=mod(station+9.5,19.)-9.5;
  float sidePlate=abs(lateral-9.575)-3.98;
  float chamfer=max(max(sidePlate,abs(along)-8.76),.7071*(sidePlate+abs(along)-7.92));
  float skirt=smoothstep(13.4,15.92,lateral);
  float outline=bridgeBand(chamfer,.049,span);
  float cut=bridgeBand(along,.066,pixel.x);
  float joint=max(outline,cut);
  float panel=foundry(vec2(floor(station/19.+.5),floor((bridgeP.y+4.5)/9.)))-.5;
  float patina=sin(station*.49+sin(bridgeP.y*1.73))*sin(bridgeP.y*1.61+station*.23);
  diffuseColor.rgb*=1.03+panel*.23+patina*.055-.46*skirt;
  float sheet=1.-smoothstep(-.08,.08+span,chamfer);
  diffuseColor.rgb*=1.+sheet*(halo*vec3(.43,.36,.22)+ascent*vec3(.38,.04,-.21));
  diffuseColor.rgb*=1.-.74*joint;
  float burnish=max(bridgeBand(abs(along)-.116,.044,pixel.x),bridgeBand(chamfer+.13,.038,span));
  diffuseColor.rgb+=vec3(.037,.027,.018)*burnish;

  // The two induction channels have split bronze rails and dark seals.
  float channel=abs(lateral-4.325);
  float inset=bridgeBand(channel,.825,pixel.y);
  float edge=bridgeBand(channel-.825,.14,pixel.y);
  float brass=bridgeBand(channel-.825,.078,pixel.y);
  float flange=bridgeBand(channel-.68,.028,pixel.y);
  float clip=bridgeBand(abs(along)-7.87,.14,pixel.x);
  float socket=bridgeBand(lateral-12.7,.22,pixel.y)*clip;
  float contact=bridgeBand(lateral-11.16,1.04,pixel.y)*clip;
  float trim=max(brass,max(flange*.56,contact));
  diffuseColor.rgb*=1.-.8*edge;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.31,.155,.061)*(1.+.11*patina),trim*(1.-.58*cut));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.38,.233,.096),socket);
  float pin=bridgeBand(channel-.48,.013,pixel.y)*inset;
  diffuseColor.rgb+=vec3(.034,.055,.056)*pin;
  metalnessFactor=mix(metalnessFactor,.63,max(trim,socket));
  roughnessFactor=clamp(.194+.31*roughnessFactor+.084*panel+.023*patina+.11*joint,.24,.56);
  // Five pairs of flush ivory arrows leave the central device bay unobstructed.
  float offset=abs(lateral-10.3);
  float bar=mod(approach+11.,22.)-11.;
  float stroke=bridgeBand(bar,.53,pixel.x+1.31*pixel.y)*bridgeBand(offset,2.01,pixel.y)
    *(1.-smoothstep(48.,50.,approach));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.61,.54,.39)*(1.+.07*patina),stroke);
  metalnessFactor=mix(metalnessFactor,.11,stroke);
  roughnessFactor=mix(roughnessFactor,.58,stroke);
  // A shallow water film softens the weave only at authored discharges.
  roughnessFactor=mix(roughnessFactor,.178+.017*patina,wet*.89);
  diffuseColor.rgb*=1.-.16*wet;
  float height=.007*smoothstep(.036,.12,abs(along))
    +.007*smoothstep(.02,.115,abs(chamfer))+.006*smoothstep(.04,.145,abs(channel-.825));
`;

const relief = `
  vec3 ex=dFdx(-vViewPosition),ey=dFdy(-vViewPosition);
  vec3 tx=cross(ey,normal),ty=cross(normal,ex);
  float jac=dot(ex,tx);
  vec3 ramp=sign(jac)*(dFdx(height)*tx+dFdy(height)*ty)/max(abs(jac),.0000001);
  ramp*=nearCut*(1.-wet*.57);
  normal=normalize(normal-ramp/max(1.,length(ramp)*6.));
`;

const reflection = `
  // Keep the painted lanes visible even when a bridge briefly faces the key.
  vec3 sun=reflectedLight.directSpecular;
  vec3 sky=reflectedLight.indirectSpecular*1.45;
  vec3 luma=vec3(.2126,.7152,.0722);
  reflectedLight.directSpecular=sun/(1.+dot(sun,luma)*mix(2.42,1.46,wet));
  reflectedLight.indirectSpecular=sky/(1.+dot(sky,luma)*1.2);
`;

const cloth = `
  vec2 w=fwidth(bridgeP);
  float seam=bridgeBand(mod(bridgeP.x+.125,.25)-.125,.0075,w.x);
  float hem=max(bridgeBand(bridgeP.x-.5,.5,w.x)-bridgeBand(bridgeP.x-.5,.457,w.x),
    1.-bridgeBand(bridgeP.y-.5,.439,w.y));
  float thread=sin(bridgeP.x*432.)*sin(bridgeP.y*301.)*(1.-smoothstep(.002,.009,max(w.x,w.y)));
  float fold=sin(bridgeP.x*25.13274+bridgeP.y*2.6)*.086;
  diffuseColor.rgb*=.98+fold+.053*thread-.35*seam;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.24,.125,.055),hem*.85);
`;

function attach(material, key, vertex, body, deckSurface = false) {
  const previous = material.onBeforeCompile,
    base = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.vertexShader = patch(
      shader.vertexShader,
      'common',
      'varying vec2 bridgeP;' +
        (deckSurface ? 'attribute vec2 roadCoord;' : ''),
    );
    shader.vertexShader = patch(shader.vertexShader, 'begin_vertex', vertex);
    shader.fragmentShader = patch(shader.fragmentShader, 'common', masks);
    shader.fragmentShader = patch(
      shader.fragmentShader,
      'metalnessmap_fragment',
      body,
    );
    if (deckSurface) {
      shader.fragmentShader = patch(
        shader.fragmentShader,
        'normal_fragment_maps',
        relief,
      );
      shader.fragmentShader = patch(
        shader.fragmentShader,
        'lights_fragment_end',
        reflection,
      );
    }
  };
  material.customProgramCacheKey = () => base + ':basilica-bridge-v1:' + key;
}

export function finishBasilicaRaceway({
  graphite,
  induction,
  silk,
  halo,
  ascent,
  curtains = [],
  takeoffs = [],
}) {
  const range = ({ start, end }) =>
    `smoothstep(${start.toFixed(3)},${(start + 15).toFixed(3)},bridgeP.x)*(1.-smoothstep(${(end - 15).toFixed(3)},${end.toFixed(3)},bridgeP.x))`;
  const zones = `
    float halo=${range(halo)};
    float ascent=${range(ascent)};
    float approach=1000.;
    ${takeoffs.map((s) => 'approach=min(approach,abs(bridgeP.x-' + (s - 61).toFixed(3) + '+1.31*(abs(bridgeP.y)-10.3)));').join('\n')}
    float wet=0.;
    ${curtains.map((s) => 'wet=max(wet,1.-smoothstep(4.,38.,abs(bridgeP.x-' + s.toFixed(3) + ')));').join('\n')}
  `;
  const key = [
    halo.start,
    halo.end,
    ascent.start,
    ascent.end,
    ...curtains,
    'launch',
    ...takeoffs,
  ].join(':');
  for (const material of [graphite, induction])
    attach(material, key, 'bridgeP=roadCoord;', zones + deck, true);
  attach(silk, 'silk', 'bridgeP=uv;', cloth);
}

/** A tapered cantilever from the stone curb to the spar socket. Its top
 * sits under the knuckle centre and its return embeds in the bridge. */
export function createBasilicaShoeGeometry() {
  const profile = [
    [16.07, -1.92],
    [17.24, -1.92],
    [18.86, -0.56],
    [18.86, 0.29],
    [16.07, 0.29],
  ];
  const position = [],
    indices = [];
  const quad = (a, b, c, d) => {
    const index = position.length / 3;
    position.push(...a, ...b, ...c, ...d);
    indices.push(index, index + 1, index + 2, index, index + 2, index + 3);
  };
  const at = (i, side) => [...profile[i], side * 0.94];
  for (let i = 0; i < profile.length; i++) {
    const j = (i + 1) % profile.length;
    quad(at(i, -1), at(j, -1), at(j, 1), at(i, 1));
  }
  for (const side of [-1, 1]) {
    const first = position.length / 3;
    for (let i = 0; i < 5; i++)
      position.push(...at(side > 0 ? i : 4 - i, side));
    for (let j = 1; j < 4; j++) indices.push(first, first + j, first + j + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
