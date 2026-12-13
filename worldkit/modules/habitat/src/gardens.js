import * as T from 'three';

// Irregular overlapping leaf masses provide a continuous silhouette from
// both sides of a bank. The lower tiers sit dark inside the upper sprays.
export function createGardenCluster(kind, seed = 47, { distant = false } = {}) {
  let state = seed;
  const rand = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const pos = [],
    color = [],
    idx = [],
    sprigs = [];
  const point = (x, y, z, tint, lum, u = 0, v = 0, bloom = 0) => {
    sprigs.push(u, v, bloom);
    pos.push(x, y, z);
    color.push(tint.r * lum, tint.g * lum, tint.b * lum);
  };
  function plume(x, y, z, w, h, d, shade, steps = 5, rows = 4, spire = false) {
    const tint = new T.Color(shade),
      start = pos.length / 3;
    const yaw = rand() * 6.28;
    for (let j = 0; j <= rows; j++) {
      const v = j / rows;
      const r = spire
        ? [0.18, 0.74, 0.94, 0.82, 0.86, 0.65, 0.66, 0.55, 0.43, 0.22, 0.025][
            Math.round(v * 10)
          ]
        : Math.max(0.06, Math.sin(v * Math.PI) ** 0.65);
      for (let i = 0; i < steps; i++) {
        const a = (i * 2 * Math.PI) / steps + yaw + (j % 2) * 0.26;
        const rad = r * (0.71 + 0.36 * rand());
        point(
          x + Math.cos(a) * w * rad,
          y + h * (v + 0.15 * (rand() - 0.5) * r),
          z + Math.sin(a) * d * rad,
          tint,
          (0.24 + v * 1.08) * (0.72 + rand() * 0.54),
        );
        if (j === rows) continue;
        const n = start + j * steps + i,
          m = start + j * steps + ((i + 1) % steps);
        idx.push(n, n + steps, m, m, n + steps, m + steps);
      }
    }
  }
  // Seat the avenue trees in a cast-stone bowl. The soil meets the trunk
  // inside the rim, so the trees also work on a hard-paved quay.
  function planter() {
    const steps = distant ? 6 : 10;
    const profile = distant
      ? [
          [-0.1, 0.51, 0],
          [0.34, 0.72, 0],
          [0.33, 0.02, 1],
        ]
      : [
          [-0.1, 0.57, 0],
          [0.075, 0.57, 0],
          [0.12, 0.47, 0],
          [0.28, 0.71, 0],
          [0.365, 0.71, 0],
          [0.365, 0.6, 0],
          [0.324, 0.59, 1],
          [0.324, 0.02, 1],
        ];
    const start = pos.length / 3;
    const pigments = [new T.Color('#c2a980'), new T.Color('#372716')];
    for (const [j, [y, r, soil]] of profile.entries()) {
      for (let i = 0; i < steps; i++) {
        const a = (i * 2 * Math.PI) / steps;
        point(
          r * Math.cos(a),
          y,
          r * Math.sin(a),
          pigments[soil],
          0.45 + Math.max(0, y) * 1.48,
        );
        if (j === profile.length - 1) continue;
        const n = start + j * steps + i,
          m = start + j * steps + ((i + 1) % steps);
        idx.push(n, n + steps, m, m, n + steps, m + steps);
      }
    }
  }
  // These fixed, folded sprays sit on the outer leaf mass. Vary the
  // azimuth and pitch so the edges stay full during a bank or flyover.
  function spray(x, y, z, width, height, a, lean, tint, lum, bloom = 1) {
    const n = pos.length / 3,
      cos = Math.cos(a),
      sin = Math.sin(a);
    for (const v of [-1, 1])
      for (const u of [-1, 1]) {
        const side = u * width,
          dy = v * height;
        point(
          x + cos * side - sin * dy * lean,
          y + dy,
          z - sin * side - cos * dy * lean,
          tint,
          lum * (1 + v * 0.31),
          u,
          v,
          bloom,
        );
      }
    idx.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
  }
  if (kind === 'cypress') {
    planter();
    plume(0, 0.24, 0, 0.148, 0.75, 0.148, '#533a24', 5, 2);
    plume(
      0,
      0.62,
      0,
      0.88,
      5.33,
      0.88,
      '#2b4b26',
      distant ? 6 : 9,
      distant ? 5 : 10,
      true,
    );
    const leaves = [new T.Color('#39582a'), new T.Color('#577230')];
    if (!distant)
      for (let i = 0; i < 96; i++) {
        const a = i * 2.4,
          t = i / 96,
          spread = (0.85 - t * 0.61) * (0.8 + rand() * 0.35);
        spray(
          spread * Math.sin(a),
          1.34 + t * 4.21,
          spread * Math.cos(a),
          0.34 - t * 0.16,
          0.58 - t * 0.22,
          a,
          0.17 + rand() * 0.27,
          leaves[i % 2],
          0.43 + t * 0.66,
        );
      }
  } else if (kind === 'orchard') {
    plume(0, -0.37, 0, 0.139, 1.35, 0.139, '#513822', 4, 3);
    if (distant) plume(0, 0.57, 0, 1.03, 1.35, 1.03, '#496420', 6, 3);
    else
      for (let i = 0; i < 4; i++) {
        const a = i * 2.42;
        plume(
          0.41 * Math.cos(a),
          0.57 + rand() * 0.32,
          0.43 * Math.sin(a),
          0.68,
          0.85 + rand() * 0.37,
          0.69,
          i % 2 ? '#546b2d' : '#365526',
          4,
          3,
        );
        const leaves = new T.Color(i % 2 ? '#50672d' : '#446533');
        for (let j = 0; j < 5; j++) {
          const b = a + j * 1.26;
          spray(
            0.41 * Math.cos(a) + 0.43 * Math.sin(b),
            1.09 + rand() * 0.36,
            0.43 * Math.sin(a) + 0.41 * Math.cos(b),
            0.36,
            0.43,
            b,
            0.31,
            leaves,
            0.81 + rand() * 0.34,
          );
        }
      }
  } else {
    const tints = (
      kind === 'wisteria'
        ? ['#9e53ac', '#e3aedb', '#70397e']
        : ['#cf8231', '#f7ce9f', '#bd572c']
    ).map((h) => new T.Color(h));
    if (distant) {
      plume(0, -0.18, 0, 0.83, 0.96, 1.35, '#495d21', 6, 3);
      plume(0, 0.27, 0, 0.49, 0.75, 1.16, tints[0], 5, 2);
    } else {
      for (let i = -1; i <= 1; i++) {
        plume(
          (rand() - 0.5) * 0.27,
          -0.21,
          i * 0.67,
          0.76,
          0.83 + rand() * 0.22,
          0.74,
          i ? '#506823' : '#32521b',
          6,
          3,
        );
      }
      const leaves = new T.Color('#4a7727');
      for (let j = 0; j < 48; j++) {
        const x = (rand() - 0.5) * 1.33,
          z = (rand() - 0.5) * 2.26,
          a = rand() * Math.PI * 2;
        const y = 0.69 + rand() * 0.21 - 0.39 * x * x;
        spray(x, y - 0.15, z, 0.23, 0.244, a, 0.34, leaves, 0.82);
        spray(
          x,
          y,
          z,
          0.178 + rand() * 0.106,
          0.152 + rand() * 0.094,
          a + 1.8,
          0.72,
          tints[j % 3],
          1.07,
          2,
        );
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setIndex(idx);
  for (const [name, a] of [
    ['position', pos],
    ['color', color],
    ['gardenSprig', sprigs],
  ])
    g.setAttribute(name, new T.Float32BufferAttribute(a, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

// Local coordinates keep foliage flecks attached to their instance. Sharper
// vein contrast gradually disappears below one pixel in the distance.
export function createGardenMaterial() {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.89 });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec3 gardenSprig; varying vec3 stalk; varying vec3 gardenP;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ngardenP=position;stalk=gardenSprig;',
      );
    shader.fragmentShader =
      'varying vec3 stalk; varying vec3 gardenP;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
    vec3 p=gardenP*56.+gardenP.zyx*17.;
    float coverage=1.-smoothstep(.7,2.9,length(fwidth(p)));
    vec3 cell=fract(floor(p)*vec3(.1731,.7921,.3783));
    cell+=dot(cell,cell.zyx+29.1);
    float spot=fract((cell.x+cell.y)*cell.z);
    float lod=1.-smoothstep(.13,.42,length(fwidth(stalk.xy)));
    if(stalk.z>.5){
      vec2 q=stalk.xy;
      if(stalk.z>1.5){
        // Five petals with a pale central eye, filtered down to a round
        // flower cluster once individual petals fall below pixel size.
        float r=length(q);
        float petal=cos(5.*atan(q.y,q.x));
        if(r>.78+(.17*petal+.13*(spot-.5))*lod)discard;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.94,.61,.17),lod*(1.-smoothstep(.11,.23,r)));
      }else{
        float halfWidth=(1.-q.y*q.y)*(.79+lod*(.5*spot-.32));
        if(abs(q.x)>halfWidth)discard;
      }
    }
    diffuseColor.rgb*=.99+coverage*(spot-.5)*1.05;
    totalEmissiveRadiance+=diffuseColor.rgb*vec3(.094,.124,.052);
  `,
      );
  };
  return m;
}

export function finishGardenPaving(m) {
  const prior = m.onBeforeCompile,
    key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    prior.call(m, s, r);
    s.vertexShader =
      'attribute vec2 gardenCoord; varying vec2 pavingP;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\npavingP=gardenCoord;',
      );
    s.fragmentShader =
      'varying vec2 pavingP;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
     vec2 paver=pavingP;
     vec2 foot=max(fwidth(paver),.002);
     float unit=floor(paver.y*.42);
     paver.x+=mod(unit,2.)*2.1;
     vec2 brick=floor(paver*vec2(.235,.42));
     vec3 tint=fract(brick.xyx*vec3(.0313,.0841,.0478));
     tint+=dot(tint,tint.zyx+23.1);
     float varTile=fract((tint.x+tint.y)*tint.z);
     vec2 edge=abs(fract(paver*vec2(.235,.42)+.5)-.5)/vec2(.235,.42);
     vec2 lines=(1.-smoothstep(vec2(.013),vec2(.047)+foot*.51,edge))*min(vec2(1.),.16/foot);
     float path=abs(pavingP.y);
     float cover=1.-smoothstep(48.,68.,path);
     diffuseColor.rgb*=(.94+.112*varTile)*(1.-max(lines.x,lines.y)*.45)*(.54+.46*cover);
     diffuseColor.rgb*=1.-.32*(1.-smoothstep(.14,2.7,abs(path-54.)));
     diffuseColor.rgb*=1.-.41*(1.-smoothstep(.08,.72,abs(path-39.)));
   `,
      );
  };
  m.customProgramCacheKey = () => key + '-garden-stone-v1';
}
