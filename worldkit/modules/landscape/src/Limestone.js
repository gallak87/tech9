import {
  BufferGeometry,
  Float32BufferAttribute,
  MeshStandardMaterial,
} from 'three';

// Pale sedimentary cliffs, with offset fault blocks and smaller mineral bedding.
// Both scales use the same tile. Project in metres across instance boundaries.
export function finishLimestone(material, texture) {
  material.roughness = 0.93;
  material.metalness = 0;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.strataTile = { value: texture };
    shader.vertexShader =
      'varying vec3 strataPoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      vec4 pRock=vec4(transformed,1.);
      #ifdef USE_BATCHING
        pRock=batchingMatrix*pRock;
      #endif
      #ifdef USE_INSTANCING
        pRock=instanceMatrix*pRock;
      #endif
      strataPoint=(modelMatrix*pRock).xyz;`,
      );
    shader.fragmentShader =
      `
    varying vec3 strataPoint;
    uniform sampler2D strataTile;
    vec3 calcite(vec3 p,vec3 w){
      return texture2D(strataTile,p.zy,.76).rgb*w.x+texture2D(strataTile,p.xz,.76).rgb*w.y+texture2D(strataTile,p.xy,.76).rgb*w.z;
    }
    ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
      vec3 face=normalize(cross(dFdx(strataPoint),dFdy(strataPoint)));
      vec3 w=face*face;w*=w;w/=max(dot(w,vec3(1.)),.001);
      vec3 p=strataPoint;
      p.y+=p.x*.21-p.z*.34;
      // Off-axis faults split the beds at a larger scale than the tile.
      vec2 faultPoint=vec2(p.x+.83*p.z,p.y-.21*p.z);
      // Restrict displacement to long wavelengths. Fine displacement folds
      // the detailed projection over on itself on nearly vertical cliffs.
      float warp=textureLod(strataTile,faultPoint*.00038,6.).g-.40;
      float dip=dot(faultPoint,vec2(.0032,.0014))+.4*warp;
      float slip=abs(fract(dip)-.5);
      float widthRock=clamp(fwidth(dip),.002,.2);
      float joint=(1.-smoothstep(.005,.014+widthRock,slip))*(1.-smoothstep(.01,.075,widthRock));
      p.y+=warp*156.+21.*(smoothstep(.44,.56,fract(dip))-fract(dip));
      p.xz+=vec2(.53,-.47)*p.y;
      vec3 block=calcite(p*vec3(.00133,.00187,.0016),w);
      vec3 seams=texture2D(strataTile,vec2(p.x+.32*p.y+p.z*.14,p.z-.57*p.x+p.y)*vec2(.0021,.0036)+.17,1.).rgb;
      float relief=block.g*.66+seams.g*.53;
      float detail=1.-smoothstep(480.,2800.,length(vViewPosition));
      vec3 fleck=vec3(.4);
      if(detail>0.) fleck=calcite(p*vec3(.025,.02,.022),w);
      float shade=mix(.45,1.06,smoothstep(.21,.67,relief));
      float ledge=smoothstep(.28,.84,face.y);
      vec3 rind=mix(vec3(.50,.57,.69),vec3(1.1,1.11,1.16),smoothstep(.17,.55,relief+.07*ledge));
      diffuseColor.rgb*=rind*(shade+.18*ledge)*mix(vec3(1.),clamp(fleck*1.35+.46,.47,1.41),detail);
      diffuseColor.rgb*=1.-joint*.21*(1.-ledge);
      float heightRock=relief*1.9+detail*fleck.g*.21;
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
      vec3 rx=dFdx(-vViewPosition),ry=dFdy(-vViewPosition);
      vec3 tx=cross(ry,normal),ty=cross(normal,rx);
      float determinantRock=dot(rx,tx);
      vec3 slope=(dFdx(heightRock)*tx+dFdy(heightRock)*ty)*sign(determinantRock)/max(abs(determinantRock),.00001);
      normal=normalize(normal-slope/(1.+length(slope)*2.7));
    `,
        );
  };
  material.customProgramCacheKey = () => 'worldkit-limestone-v1';
  material.needsUpdate = true;
}

// Interlocking, offset beds with a common dip. Each bed has a broken lower
// lip and a recessed upper step. The back of the spur embeds along local -Z.
export function createLimestoneSpur({ seed = 1, dip = 0.18 } = {}) {
  let state = seed >>> 0;
  const rand = () =>
    (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  const points = [],
    colors = [],
    indices = [];
  function tri(a, b, c, t) {
    const n = points.length / 3;
    points.push(...a, ...b, ...c);
    indices.push(n, n + 1, n + 2);
    for (let i = 0; i < 3; i++) colors.push(t, t * 0.984, t * 0.95);
  }
  for (let i = 0; i < 15; i++) {
    const u = i / 15,
      side = (i % 3) - 1;
    const cx = side * 0.195 + (rand() - 0.5) * 0.25;
    const cy = (Math.floor(i / 3) - 2) * 0.17 + (rand() - 0.5) * 0.11;
    const w = 0.136 + rand() * 0.177,
      h = 0.1 + rand() * 0.124;
    const projection =
      0.15 + rand() * 0.26 + (0.4 - u) * 0.36 - 0.065 * Math.abs(side);
    const ring = [
      [-1, -0.47],
      [-0.33, -1],
      [0.62, -0.9],
      [1, -0.2],
      [0.86, 0.8],
      [0.23, 1],
      [-0.75, 0.82],
    ];
    const tilt = (rand() - 0.5) * 0.56;
    const course = (z, taper) =>
      ring.map(([x, y]) => {
        const xx = cx + w * (x * taper + (rand() - 0.5) * 0.21);
        return [
          xx,
          cy + h * (y * taper + rand() * 0.29) + xx * dip,
          z + rand() * 0.12 - 0.09 * y + tilt * xx,
        ];
      });
    const root = course(-0.66, 1.42),
      rim = course(projection - 0.13, 1.05),
      face = course(projection, 0.86);
    const tone = 0.77 + rand() * 0.21;
    for (let j = 0; j < ring.length; j++) {
      const k = (j + 1) % ring.length;
      if (j > 0 && k > 0) {
        tri(root[0], root[k], root[j], tone * 0.66);
        tri(face[0], face[j], face[k], tone);
      }
      for (const [a, b] of [
        [root, rim],
        [rim, face],
      ]) {
        const t = tone * (0.76 + 0.19 * ring[j][1]);
        tri(a[j], a[k], b[j], t);
        tri(b[j], a[k], b[k], t);
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(points, 3));
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Long wind lanes on a distant, still reservoir. Reuse the consumer's seamless
// mineral tile as a filtered height field, with no animation or extra reflection pass.
export function createReservoirMaterial(tile) {
  const m = new MeshStandardMaterial({
    name: 'Alpine reservoir',
    color: '#286473',
    roughness: 0.265,
    metalness: 0.19,
  });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.windLanes = { value: tile };
    shader.vertexShader =
      'varying vec2 lakeMetres;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      lakeMetres=(modelMatrix*vec4(transformed,1.)).xz;`,
      );
    shader.fragmentShader =
      'varying vec2 lakeMetres;uniform sampler2D windLanes;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
      vec2 wind=vec2(lakeMetres.x+.4*lakeMetres.y,lakeMetres.y-.21*lakeMetres.x);
      vec2 ripple=texture2D(windLanes,wind*vec2(.0008,.0041)).rg-vec2(.44,.4);
      float shoal=texture2D(windLanes,wind*.00032).g;
      diffuseColor.rgb*=.72+.91*shoal+ripple.x*.5;
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
      normal=normalize(normal+mat3(viewMatrix)*vec3(ripple.x*.19,0.,ripple.y*.32+shoal*.09-.04));`,
        );
  };
  m.customProgramCacheKey = () => 'worldkit-reservoir-v1';
  return m;
}

// Split a coloured indexed heightfield before normal generation. The shoreline
// vertices on adjacent faces are identical, even at kilometre viewing distances.
// The caller owns the arrays. Return the dry index list and fill a water mesh.
export function cutReservoir({ positions, colors, indices }, water, height) {
  const bank = [],
    lake = [],
    cuts = new Map();
  const y = (i) => positions[3 * i + 1];
  function shore(a, b) {
    const key = a < b ? a + ':' + b : b + ':' + a;
    if (cuts.has(key)) return cuts.get(key);
    if (y(a) === height) return a;
    if (y(b) === height) return b;
    const t = (height - y(a)) / (y(b) - y(a)),
      n = positions.length / 3;
    for (let k = 0; k < 3; k++) {
      positions.push(
        k === 1
          ? height
          : positions[a * 3 + k] * (1 - t) + positions[b * 3 + k] * t,
      );
      colors.push(colors[a * 3 + k] * (1 - t) + colors[b * 3 + k] * t);
    }
    cuts.set(key, n);
    return n;
  }
  function fill(a, b, c) {
    if (a === b || b === c || a === c) return;
    for (const i of [a, b, c])
      lake.push(positions[i * 3], height, positions[i * 3 + 2]);
  }
  function dry(a, b, c) {
    if (a !== b && a !== c && b !== c) bank.push(a, b, c);
  }
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2];
    const below =
      Number(y(a) < height) + Number(y(b) < height) + Number(y(c) < height);
    if (!below) bank.push(a, b, c);
    else if (below === 3) fill(a, b, c);
    else {
      // Rotate to put the solitary wet (or dry) vertex first.
      const wet = below === 1;
      const [u, v, w] =
        y(a) < height === wet
          ? [a, b, c]
          : y(b) < height === wet
            ? [b, c, a]
            : [c, a, b];
      const p = shore(u, v),
        q = shore(u, w);
      if (wet) {
        fill(u, p, q);
        dry(p, v, w);
        dry(p, w, q);
      } else {
        dry(u, p, q);
        fill(p, v, w);
        fill(p, w, q);
      }
    }
  }
  water.setAttribute('position', new Float32BufferAttribute(lake, 3));
  water.computeVertexNormals();
  return bank;
}
