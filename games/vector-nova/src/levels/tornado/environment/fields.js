import { fieldShadows } from './shadows.js';
import * as T from 'three';
import { assetURL } from '../../../assets/url.js';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';

// Irregular plots with split tramlines, dirt margins and long travelling
// waves of bent wheat. Filter the closest rows before they reach a pixel.
function fieldFinish(tile, clock, mask) {
  const mat = new T.MeshStandardMaterial({
    map: tile,
    roughness: 0.88,
    envMapIntensity: 0.44,
  });
  appendShaderPatch(mat, '/wheat-v1', (s) => {
    s.uniforms.harvestTime = clock;
    s.uniforms.shadeMap = { value: mask };
    s.vertexShader =
      'attribute vec2 clearing;varying vec3 ground;\n' +
      replaceShader(
        s.vertexShader,
        '#include <begin_vertex>',
        '#include <begin_vertex>\nground=vec3(clearing,length(objectNormal.xz));',
      );
    s.fragmentShader =
      `
   uniform float harvestTime;
   uniform sampler2D shadeMap;
   varying vec3 ground;
   float plotHash(vec2 p){
     vec3 q = fract(vec3(p.xyx)*vec3(.1151,.1113,.1173));
     q += dot(q,q.yzx+43.45);
     return fract((q.x + q.y)*q.z);
   }
   float cellNoise(vec2 p){
     vec2 i=floor(p),f=fract(p);
     f=f*f*(3.-2.*f);
     return mix(mix(plotHash(i),plotHash(i+vec2(1.,0.)),f.x),mix(plotHash(i+vec2(0.,1.)),plotHash(i+1.),f.x),f.y);
   }
   ` +
      replaceShader(
        s.fragmentShader,
        '#include <map_fragment>',
        `
     vec2 p=vMapUv;
     float gust=cellNoise(p*.029+vec2(.64,.32)*harvestTime);
     float trough=cellNoise(p*vec2(.012,.022)+vec2(.11,.03)*harvestTime);
     float wind=cellNoise(p*vec2(.023,.074)+vec2(gust,trough)*.94+harvestTime*.35);
     float wave=sin(dot(p,vec2(.11,.154))+gust*6.4+12.*trough+harvestTime*2.2);
     vec2 sway=vec2(wave,gust)*.15;
     float patchiness=cellNoise(p*.011);
     // Alternate the direction and size of swaths so that individual
     // stalks dissolve into broad ripples across the distant fields.
     float swath=smoothstep(.23,.8,wind+.09*wave)*(.54+.46*patchiness);
     vec3 crop=mix(texture2D(map,(p+sway)*.032).rgb,
       texture2D(map,(p.yx-sway)*vec2(-.013,.018)).rgb,patchiness*.8);
     float drifts=cellNoise(p*vec2(.036,.077)+gust*.27);
     float bend=sin(p.x*.18+p.y*.083+drifts*9.+5.*gust+harvestTime*1.35);
     crop*=.78+.31*drifts+.072*bend+.23*swath;
     float line=texture2D(map,(p-vec2(gust,wind)*1.27)*vec2(.021,.075)).r;
     crop*=.71+line*.62;
     vec2 grid=p+vec2(4.*sin(p.y*.008),.095*p.x);
     vec2 size=vec2(386.,267.);
     grid+=vec2(62.*floor(grid.y/size.y),0.);
     vec2 cell=floor(grid/size);
     vec2 edge=abs(fract(grid/size+.5)-.5)*size;
     float salt=plotHash(cell);
     float boundary=min(edge.x,edge.y)+1.45*(drifts-.5);
     float lane=mix(grid.x,grid.y,step(.5,salt));
     float aa=min(6.,fwidth(lane));
     float lines=abs(mod(lane,18.)-9.);
     float wheel=1.-smoothstep(.15,.43+aa,abs(lines-1.25));
     float furrow=sin(lane*4.19)*(1.-smoothstep(.14,1.25,aa));
     float dirt=max(ground.x,1.-smoothstep(2.3,4.1,boundary+gust));
     float verge=1.-smoothstep(.8,3.5,abs(boundary-5.1)+1.4*drifts);
     float runoff=smoothstep(.53,.85,ground.z);
     float cloud=cellNoise(p*.0017+vec2(33.,9.));
     float ambient=cellNoise(p*.0034)+.43*cellNoise(p*.013);
     vec3 ripe=mix(vec3(.75,.55,.47),vec3(1.24,1.27,1.),salt);
     ripe=mix(vec3(.49,.69,.4),ripe,smoothstep(.07,.21,salt));
     ripe=mix(ripe,vec3(.51,.68,.39),verge*.67);
     vec3 albedo=crop*ripe*(.97+.067*furrow-.215*wheel*(1.-smoothstep(.6,4.,aa))+.023*wave+.15*gust);
     vec3 earth=vec3(.196,.125,.073)*(.34+crop.r+drifts*.48);
     albedo=mix(albedo,earth,max(dirt,.83*runoff));
     albedo*=mix(.48,1.22,smoothstep(.1,.81,cloud+.2*patchiness));
     // Cold, rain-soaked soil in the shadow sweeping across the farm.
     float core=1.-smoothstep(157.,724.,length(p-vec2(1100.,512.))+92.*drifts);
     albedo*=mix(vec3(1.),vec3(.46,.53,.66),core);
     albedo+=vec3(.044,.022,.003)*swath*(1.-dirt);
     float distanceFade=smoothstep(110.,265.,length(cameraPosition.xz-p));
     float shadow=texture2D(shadeMap,(p+vec2(780.,640.))/vec2(5120.,3840.)).r;
     albedo*=mix(vec3(1.),vec3(.36,.45,.57),shadow*distanceFade);
     diffuseColor.rgb=albedo*(.57+.56*ambient)*(1.-.63*ground.y);
     totalEmissiveRadiance+=crop*vec3(.19,.17,.054)*swath*(1.-dirt)*(1.-ground.y);
   `,
      );
  });
  return mat;
}

function gridGeometry(land, plots) {
  const { cols, rows, left, top, step, heights, shade } = land;
  const pad = 14,
    nx = cols + 2 * pad,
    nz = rows + 2 * pad,
    count = nx * nz;
  const positions = new Float32Array(3 * count),
    uv = new Float32Array(2 * count),
    masks = new Float32Array(2 * count);
  const indices = new Uint32Array((nx - 1) * (nz - 1) * 6);
  let at = 0;
  for (let j = -pad; j < rows + pad; j++)
    for (let i = -pad; i < cols + pad; i++) {
      const u = T.MathUtils.clamp(i, 0, cols - 1),
        v = T.MathUtils.clamp(j, 0, rows - 1);
      const k = (j + pad) * nx + i + pad,
        b = v * cols + u;
      // Widen only the distant outer apron. Border vertices share the exact
      // terrain height and grid stride used by the railway and the landing checks.
      const x = left + i * step + 2.5 * (i - u) ** 3,
        z = top + j * step + 2.5 * (j - v) ** 3;
      const rise =
        Math.min(1, Math.hypot(i - u, j - v) * 0.14) *
        (96 + 42 * Math.sin(x * 0.006) + 46 * Math.cos(z * 0.005));
      positions.set([x, heights[b] + rise, z], 3 * k);
      uv.set([x, z], 2 * k);
      masks[2 * k + 1] = shade[b];
      if (i < cols + pad - 1 && j < rows + pad - 1) {
        indices.set([k, k + nx, k + 1, k + 1, k + nx, k + nx + 1], at);
        at += 6;
      }
    }
  for (const { x, z, r } of plots) {
    const cx = (x - left) / step + pad,
      cz = (z - top) / step + pad,
      reach = r / step + 1.6;
    for (
      let j = Math.max(0, Math.ceil(cz - reach));
      j <= Math.min(nz - 1, cz + reach);
      j++
    )
      for (
        let i = Math.max(0, Math.ceil(cx - reach));
        i <= Math.min(nx - 1, cx + reach);
        i++
      ) {
        const k = 2 * (j * nx + i),
          d = Math.hypot(i - cx, j - cz) * step;
        masks[k] = Math.max(
          masks[k],
          1 - T.MathUtils.smoothstep(d, r * 0.68, r + 10),
        );
        masks[k + 1] = Math.max(
          masks[k + 1],
          1 - T.MathUtils.smoothstep(d, r * 0.24, r + 4),
        );
      }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(positions, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  g.setAttribute('clearing', new T.BufferAttribute(masks, 2));
  g.setIndex(new T.BufferAttribute(indices, 1));
  g.computeVertexNormals();
  return { g, nx, nz };
}

// Reuse the grid vertices and normals but cull unseen swathes, including
// the long horizon apron, before drawing their field and shadow layers.
function sectors({ g, nx, nz }, material) {
  const chunks = [],
    index = g.index.array;
  const frustum = new T.Frustum(),
    vp = new T.Matrix4();
  const cuts = (n) => [
    0,
    ...Array.from({ length: Math.ceil((n - 29) / 52) }, (_, i) => 14 + i * 52),
    n - 15,
    n - 1,
  ];
  const xs = cuts(nx),
    zs = cuts(nz);
  for (let j = 1; j < zs.length; j++)
    for (let i = 1; i < xs.length; i++) {
      const x = xs[i - 1],
        z = zs[j - 1],
        w = xs[i] - x,
        h = zs[j] - z;
      const triangles = new Uint32Array(w * h * 6);

      for (let k = 0; k < h; k++) {
        const first = 6 * ((z + k) * (nx - 1) + x);
        triangles.set(index.subarray(first, first + 6 * w), k * w * 6);
      }

      const box = new T.Box3(),
        v = new T.Vector3();
      for (let k = z; k <= z + h; k++)
        for (let u = x; u <= x + w; u++)
          box.expandByPoint(
            v.fromBufferAttribute(g.attributes.position, k * nx + u),
          );
      chunks.push({ box, triangles, visible: true });
    }
  // Repack only when the set changes. Keep one copy of positions, normals
  // and UVs for the whole prairie and a single draw for its visible tiles.
  g.index.setUsage(T.DynamicDrawUsage);
  const group = new T.Mesh(g, material);
  group.receiveShadow = true;
  group.frustumCulled = false;
  function cull(camera) {
    if (!camera) return;
    frustum.setFromProjectionMatrix(
      vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    let changed = false;
    for (const tile of chunks) {
      const visible = frustum.intersectsBox(tile.box);
      changed ||= visible !== tile.visible;
      tile.visible = visible;
    }
    if (!changed) return;
    let n = 0;
    for (const tile of chunks)
      if (tile.visible) {
        index.set(tile.triangles, n);
        n += tile.triangles.length;
      }
    g.setDrawRange(0, n);
    if (n) {
      g.index.clearUpdateRanges();
      g.index.addUpdateRange(0, n);
      g.index.needsUpdate = true;
    }
  }
  return { group, cull };
}

export async function createFields({ track, land, plots, solids }) {
  const clock = { value: 0 };
  const tile = await new T.TextureLoader().loadAsync(
    assetURL('assets/levels/tornado/wheat.png'),
  );
  tile.wrapS = tile.wrapT = T.RepeatWrapping;
  tile.anisotropy = 4;
  tile.colorSpace = T.SRGBColorSpace;
  const mask = fieldShadows(track, land, solids);
  const material = fieldFinish(tile, clock, mask);
  const { group, cull } = sectors(gridGeometry(land, plots), material);
  group.name = 'Tornado Alley / wheat, fallow ground and headlands';

  return {
    group,
    update({ time, reducedMotion, camera }) {
      cull(camera);
      clock.value = reducedMotion ? 0 : time;
    },
    dispose() {
      group.geometry.dispose();
      mask.dispose();
      material.dispose();
      tile.dispose();
    },
  };
}
