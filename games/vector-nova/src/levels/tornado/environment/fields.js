import * as T from 'three';
import { assetURL } from '../../../assets/url.js';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';

// Irregular plots with split tramlines, dirt margins and long travelling
// waves of bent wheat. Filter the closest rows before they reach a pixel.
function fieldFinish(tile, clock) {
  const mat = new T.MeshStandardMaterial({
    map: tile,
    roughness: 0.88,
    envMapIntensity: 0.44,
  });
  appendShaderPatch(mat, '/wheat-v1', (s) => {
    s.uniforms.harvestTime = clock;
    s.vertexShader =
      'attribute vec2 clearing;varying vec2 ground;\n' +
      replaceShader(
        s.vertexShader,
        '#include <begin_vertex>',
        '#include <begin_vertex>\nground=clearing;',
      );
    s.fragmentShader =
      `
   uniform float harvestTime;
   varying vec2 ground;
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
     float wave=sin(dot(p,vec2(.13,.2))+gust*4.+harvestTime*2.2);
     vec2 sway=vec2(wave,gust)*.15;
     vec3 crop=texture2D(map,(p+sway)*.053).rgb;
     vec2 grid=p+vec2(4.*sin(p.y*.008),.095*p.x);
     vec2 size=vec2(386.,267.);
     grid+=vec2(62.*floor(grid.y/size.y),0.);
     vec2 cell=floor(grid/size);
     vec2 edge=abs(fract(grid/size+.5)-.5)*size;
     float salt=plotHash(cell);
     float boundary=min(edge.x,edge.y);
     float lane=mix(grid.x,grid.y,step(.5,salt));
     float aa=min(6.,fwidth(lane));
     float lines=abs(mod(lane,18.)-9.);
     float wheel=1.-smoothstep(.15,.43+aa,abs(lines-1.25));
     float furrow=sin(lane*4.19)*(1.-smoothstep(.14,1.25,aa));
     float dirt=max(ground.x,1.-smoothstep(2.4,3.7,boundary+gust));
     float ambient=cellNoise(p*.0034)+.43*cellNoise(p*.013);
     vec3 ripe=mix(vec3(.75,.55,.47),vec3(1.24,1.27,1.),salt);
     ripe=mix(vec3(.24,.57,.5),ripe,smoothstep(.07,.21,salt));
     vec3 albedo=crop*ripe*(.97+.106*furrow-.32*wheel*(1.-smoothstep(.6,4.,aa))+.056*wave+.15*gust);
     albedo=mix(albedo,vec3(.25,.155,.084)*(.56+crop.r),dirt);
     diffuseColor.rgb=albedo*(.57+.56*ambient)*(1.-.63*ground.y);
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
  return g;
}

export async function createFields({ land, plots }) {
  const clock = { value: 0 };
  const tile = await new T.TextureLoader().loadAsync(
    assetURL('assets/levels/tornado/wheat.png'),
  );
  tile.wrapS = tile.wrapT = T.RepeatWrapping;
  tile.anisotropy = 4;
  tile.colorSpace = T.SRGBColorSpace;
  const group = new T.Mesh(gridGeometry(land, plots), fieldFinish(tile, clock));
  group.name = 'Tornado Alley / wheat, fallow ground and headlands';
  group.receiveShadow = true;
  return {
    group,
    update({ time, reducedMotion }) {
      clock.value = reducedMotion ? 0 : time;
    },
    dispose() {
      group.geometry.dispose();
      group.material.dispose();
      tile.dispose();
    },
  };
}
