import * as T from 'three';

// Panel and paint distances are metres. A constant feather alone leaves
// subpixel lines crawling at the horizon, so conserve coverage as they shrink.
const filters = `
  float deckBand(float distance, float radius, float footprint) {
    float w=max(footprint,.002);
    return (1.-smoothstep(max(0.,radius-.5*w),radius+.5*w,abs(distance)))
      *min(1.,2.*radius/w);
  }
  float deckHash(vec2 p) {
    vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
`;

function patch(source, anchor, code) {
  const chunk = '#include <' + anchor + '>';
  if (!source.includes(chunk))
    throw new Error('Missing convoy deck shader chunk ' + anchor);
  return source.replace(chunk, chunk + '\n' + code);
}

// Bind first, then compose the coating with the industrial map sample. Nothing
// reads the moving model's world position for panel layout or material detail.
function attach(material, finish, kind, coordinate, fragment, normal = '') {
  finish.bind(material, kind, 'road');
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.vertexShader = patch(
      shader.vertexShader,
      'common',
      'attribute vec2 roadCoord; attribute float deckMetric; varying float vMetric; varying vec2 steelCoord;',
    );
    shader.vertexShader = patch(
      shader.vertexShader,
      'begin_vertex',
      'vMetric=deckMetric; steelCoord=' + coordinate + ';',
    );
    shader.fragmentShader = patch(
      shader.fragmentShader,
      'common',
      'varying vec2 steelCoord; varying float vMetric;' + filters,
    );
    shader.fragmentShader = patch(
      shader.fragmentShader,
      'metalnessmap_fragment',
      fragment,
    );
    if (fragment === plateFinish) {
      shader.vertexShader = patch(
        shader.vertexShader,
        'common',
        'attribute vec3 workLight; varying vec3 vWorkLight;',
      );
      shader.vertexShader = patch(
        shader.vertexShader,
        'begin_vertex',
        'vWorkLight=workLight;',
      );
      shader.fragmentShader = patch(
        shader.fragmentShader,
        'common',
        'varying vec3 vWorkLight;',
      );
      shader.fragmentShader = patch(
        shader.fragmentShader,
        'lights_fragment_end',
        'reflectedLight.indirectDiffuse+=material.diffuseColor*vWorkLight;',
      );
    }
    if (normal)
      shader.fragmentShader = patch(
        shader.fragmentShader,
        'normal_fragment_maps',
        normal,
      );
  };
  material.customProgramCacheKey = () =>
    key + '-convoy-' + material.name + '-v1';
}

const plateFinish = `
  vec2 deckP=steelCoord;
  vec2 pixel=max(fwidth(deckP),vec2(.001));
  float viewSize=length(pixel);
  float fine=1.-smoothstep(.10,.48,viewSize);
  float row=floor((deckP.y+3.1)/6.2);
  float run=deckP.x+mod(row,2.)*8.+deckHash(vec2(row,3.))*2.2;
  float sheet=deckHash(vec2(row,floor(run/16.)));
  vec2 edge=abs(mod(vec2(run,deckP.y+3.1),vec2(16.,6.2))-vec2(8.,3.1));
  edge=vec2(8.,3.1)-edge;
  float joint=max(deckBand(edge.x,.028,pixel.x),deckBand(edge.y,.023,pixel.y));
  float lip=max(deckBand(edge.x,.074,pixel.x),deckBand(edge.y,.061,pixel.y));
  float rivet=length(edge-vec2(.27,.24));
  float seat=deckBand(rivet,.116,viewSize)*fine;
  float head=deckBand(rivet,.068,viewSize)*fine;
  // Extra service margins follow the actual receiver flare; retain a quiet
  // central field even on the broadest freight decks.
  float extension=max(0.,vMetric+abs(deckP.y)-25.);
  float wide=smoothstep(3.,14.,extension);
  float shoulder=extension*.133;
  float channel=abs(vMetric-3.42-shoulder);
  float fringe=max(fwidth(vMetric),.001);
  float gutter=deckBand(channel,.24,fringe);
  float flange=deckBand(channel,.34,fringe)-gutter;
  float drain=deckBand(abs(mod(deckP.x,1.45)-.725),.31,pixel.x);
  float scuff=texture2D(industrialDetail,deckP.yx*vec2(.106,.016)).g;
  float scoring=clamp(2.2*(scuff-.19)+.42*(detailLuma-.19),-.42,.6);
  float seal=smoothstep(.31,.65,vMetric);
  float stripe=deckBand(vMetric-.89,.285,fringe);
  float diagonal=abs(mod(deckP.x+vMetric*.86,7.2)-3.6);
  float hatch=deckBand(diagonal,1.62,pixel.x+fringe)*deckBand(vMetric-2.17-shoulder*.5,.81+shoulder*.5,fringe);
  float service=vMetric-3.9-extension*.414;
  float serviceX=mod(deckP.x-1.2*service,54.);
  float panel=deckBand(service+extension*.12,extension*.09,fringe);
  float bay=panel*deckBand(serviceX-8.,6.8,pixel.x+fringe);
  float breakLine=deckBand(service,.56,fringe)*deckBand(serviceX-19.,18.,pixel.x+fringe);
  float pair=deckBand(abs(serviceX-20.)-2.,.72,pixel.x+fringe)*panel;
  float servicePaint=wide*max(pair,breakLine);
  float pigment=clamp(stripe*.92+hatch*.65+wide*.59*bay,0.,1.)*(.78+.22*smoothstep(.09,.17,scuff));
  vec3 body=diffuseColor.rgb*vec3(1.09,1.,.93);
  body*=.905+sheet*.19+.51*scoring;
  body*=1.-wide*.17*(1.-smoothstep(.64,1.34,service));
  body*=1.-.37*gutter-.28*drain*gutter+.35*flange;
  body=mix(body,vec3(.79,.284,.042)*(.91+.59*scoring),pigment);
  body=mix(body,vec3(.61,.536,.394)*(.96+.52*scoring),.64*servicePaint);
  body*=.62+.38*seal;
  body*=1.+.29*lip-.83*joint-.64*seat+.53*head;
  diffuseColor.rgb=max(body,vec3(.001));
  metalnessFactor=mix(.47,.1,max(pigment,servicePaint));
  roughnessFactor=clamp(.51-.095*scoring+.084*(sheet-.5)+.17*pigment+.12*gutter+.16*joint-.14*head,.35,.84);
  float deckHeight=.009*scoring-.016*joint-.011*seat+.008*head-.023*gutter;
`;

const plateRelief = `
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
  vec3 a=cross(dy,normal),b=cross(normal,dx);
  float determinantDeck=dot(dx,a);
  vec3 gradient=(dFdx(deckHeight)*a+dFdy(deckHeight)*b)
    *sign(determinantDeck)/max(abs(determinantDeck),.00000001);
  normal=normalize(normal-gradient/max(1.,4.*length(gradient)));
`;

const railFinish = `
  float station=steelCoord.x;
  float u=abs(mod(station,16.)-8.);
  float aa=fwidth(station);
  float heightPixel=fwidth(vMetric);
  float seam=deckBand(8.-u,.055,aa);
  float recess=deckBand(vMetric-.39,.124,heightPixel)*deckBand(u,5.8,aa);
  float bolt=deckBand(length(vec2(u-7.53,abs(vMetric-.61)-.31)),.104,aa+heightPixel);
  float wear=clamp((detailLuma-.62)*1.64,-.46,.38);
  float crown=smoothstep(1.07,1.3,vMetric);
  vec3 shell=diffuseColor.rgb*(.64+.38*crown+.1*deckHash(vec2(floor(station/16.),0.))+wear);
  diffuseColor.rgb=shell*(1.-.78*max(max(recess,seam),bolt))*(.6+.4*smoothstep(-.08,.48,vMetric));
  roughnessFactor=clamp(.68-.12*crown+.13*recess-wear*.22,.42,.87);
`;

/** All deck materials are caller-owned. The industrial finish and its maps
 * stay with their original owner. roadCoord is (station, signed lateral),
 * deckMetric is distance from edge on deck, height on guards and returns. */
export function createConvoyDeckMaterials({ finish }) {
  const steel = new T.MeshStandardMaterial({
    name: 'Industrial / rolled convoy steel',
    color: '#827d74',
    roughness: 0.55,
    metalness: 0.45,
  });
  const armor = new T.MeshStandardMaterial({
    name: 'Industrial / salt-worn safety guards',
    color: '#d2c5ae',
    roughness: 0.63,
    metalness: 0.2,
    side: T.DoubleSide,
  });
  const keel = new T.MeshStandardMaterial({
    name: 'Industrial / folded graphite keel',
    color: '#374249',
    roughness: 0.67,
    metalness: 0.43,
    side: T.DoubleSide,
  });
  const fascia = new T.MeshStandardMaterial({
    name: 'Industrial / recessed edge beam',
    color: '#615e55',
    roughness: 0.61,
    metalness: 0.42,
    side: T.DoubleSide,
  });
  const fixture = new T.MeshStandardMaterial({
    name: 'Industrial / shielded amber insert',
    color: '#a9977c',
    roughness: 0.44,
    metalness: 0.43,
  });
  attach(steel, finish, 'steel', 'roadCoord', plateFinish, plateRelief);
  attach(
    armor,
    finish,
    'shell',
    'vec2(roadCoord.x,deckMetric+roadCoord.y*.13)',
    railFinish,
  );
  attach(
    keel,
    finish,
    'steel',
    'roadCoord',
    `
    float fold=abs(mod(steelCoord.x,8.)-4.);
    diffuseColor.rgb*=.78+.78*detailLuma-.4*deckBand(fold,.085,fwidth(steelCoord.x));
  `,
  );
  attach(
    fascia,
    finish,
    'steel',
    'roadCoord',
    `
    float span=abs(mod(steelCoord.x+3.,6.)-3.);
    float ax=fwidth(steelCoord.x),ay=fwidth(steelCoord.y);
    float bearing=deckBand(span,2.3,ax)*deckBand(steelCoord.y+.68,.32,ay);
    float insert=deckBand(span,1.12,ax)*deckBand(steelCoord.y+.68,.11,ay)*max(0.,vMetric);
    diffuseColor.rgb*=.77+.86*detailLuma-.68*bearing;
    diffuseColor.rgb*=vMetric<0.?-vMetric:1.;
    totalEmissiveRadiance+=vec3(1.45,.81,.32)*insert;
  `,
  );
  fixture.onBeforeCompile = (shader) => {
    shader.vertexShader = patch(
      shader.vertexShader,
      'common',
      'varying vec3 socketP;',
    );
    shader.vertexShader = patch(
      shader.vertexShader,
      'begin_vertex',
      'socketP=position;',
    );
    shader.fragmentShader = patch(
      shader.fragmentShader,
      'common',
      'varying vec3 socketP;' + filters,
    );
    shader.fragmentShader = patch(
      shader.fragmentShader,
      'metalnessmap_fragment',
      `
      float h=socketP.y-1.355;
      float u=abs(socketP.z);
      vec2 aa=fwidth(socketP.yz);
      float bed=deckBand(u,1.55,aa.y)*deckBand(h,.21,aa.x);
      float lens=deckBand(u,1.28,aa.y)*deckBand(h,.104,aa.x);
      float seam=deckBand(u-1.71,.075,aa.y);
      float bolt=deckBand(length(vec2(h+.52,u-1.31)),.088,length(aa));
      float salt=deckHash(floor(socketP.yz*13.));
      float dust=(salt-.5)*.34*(1.-smoothstep(.026,.085,length(aa)));
      diffuseColor.rgb*=.89+dust-.76*max(max(seam,bed),bolt);
      totalEmissiveRadiance+=vec3(2.4,1.31,.42)*lens;
    `,
    );
  };
  fixture.customProgramCacheKey = () => 'convoy-guard-inset-v1';
  return { steel, armor, keel, fascia, fixture };
}

/** A formed joint over a 1.20 m rail, local Y measured from deck level.
 * Slanted cheeks seat the amber lenses. Both ends return into the guard. */
export function createConvoyGuardGeometry() {
  const profile = [
    [-0.69, 0.46],
    [0.69, 0.46],
    [0.69, 1.18],
    [0.39, 1.53],
    [-0.39, 1.53],
    [-0.69, 1.18],
  ];
  const positions = [];
  const point = (i, z) => positions.push(...profile[i], z);
  for (let i = 0; i < profile.length; i++) {
    const j = (i + 1) % profile.length;
    point(i, -1.93);
    point(j, -1.93);
    point(j, 1.93);
    point(i, -1.93);
    point(j, 1.93);
    point(i, 1.93);
  }
  for (let i = 1; i < profile.length - 1; i++) {
    point(0, 1.93);
    point(i, 1.93);
    point(i + 1, 1.93);
    point(0, -1.93);
    point(i + 1, -1.93);
    point(i, -1.93);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** A closed threshold beam. Origin is the top centre of the landing face,
 * positive Z points into the supported deck. Web, chords and braces share
 * the fascia material and have no protrusions over the gap. */
export function createConvoyThresholdGeometry({ width }) {
  if (!Number.isFinite(width) || width < 8)
    throw new RangeError('Threshold requires at least eight metres');
  const positions = [],
    coords = [],
    metric = [],
    indices = [];
  function member(left, right, bottom, top, near, far, tone, lean = 0) {
    const points = [];
    for (const z of [near, far]) {
      points.push(
        [left, bottom, z],
        [right, bottom, z],
        [right + lean, top, z],
        [left + lean, top, z],
      );
    }
    for (const face of [
      [3, 2, 1, 0],
      [4, 5, 6, 7],
      [0, 1, 5, 4],
      [1, 2, 6, 5],
      [2, 3, 7, 6],
      [3, 0, 4, 7],
    ]) {
      const n = metric.length;
      for (const i of face) {
        const [x, y, z] = points[i];
        positions.push(x, y, z);
        coords.push(x + 0.32 * z, y);
        metric.push(-tone);
      }
      indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  }
  const half = width / 2 - 0.7;
  member(-half, half, -1.91, -1.07, 0.13, 3.66, 1.21);
  member(0.48 - half, half - 0.48, -4.05, -1.75, 1.37, 3.26, 0.32);
  member(0.32 - half, half - 0.32, -4.41, -3.86, 0.41, 3.52, 1.12);
  const bays = 2 * Math.max(1, Math.round((width - 3) / 12));
  const span = (2 * half - 1.3) / bays;
  for (let i = 0; i <= bays; i++) {
    const x = (i - bays / 2) * span;
    member(x - 0.41, x + 0.41, -4.2, -1.66, 0.26, 1.6, 1.5);
    if (i !== bays) {
      const backward = i % 2 === 1;
      const foot = x + (backward ? span - 0.45 : 0.45);
      member(
        foot - 0.32,
        foot + 0.32,
        -3.94,
        -1.77,
        0.64,
        1.56,
        1.09,
        (backward ? -1 : 1) * (span - 0.9),
      );
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('roadCoord', new T.Float32BufferAttribute(coords, 2));
  geometry.setAttribute('deckMetric', new T.Float32BufferAttribute(metric, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}
