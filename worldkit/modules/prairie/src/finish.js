import * as T from 'three';

// Two scales of repeatable weathering plus a high-frequency grit channel.
// The object-space projection travels with rolling stock and turning blades.
export function createPrairieMaterial() {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  let seed = 17;
  const hash = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const samples = Float32Array.from({ length: size * size }, hash);
  const n = (x, y, mask) => samples[(y & mask) * size + (x & mask)];
  function noise(x, y, s) {
    const a = x / s,
      b = y / s,
      i = Math.floor(a),
      j = Math.floor(b),
      m = size / s - 1;
    const u = T.MathUtils.smoothstep(a - i, 0, 1),
      v = T.MathUtils.smoothstep(b - j, 0, 1);
    return T.MathUtils.lerp(
      T.MathUtils.lerp(n(i, j, m), n(i + 1, j, m), u),
      T.MathUtils.lerp(n(i, j + 1, m), n(i + 1, j + 1, m), u),
      v,
    );
  }
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const k = (j * size + i) * 4;
      data[k] =
        255 *
        (noise(i, j, 64) * 0.34 +
          noise(i, j, 16) * 0.29 +
          noise(i, j, 8) * 0.21 +
          noise(i, j, 2) * 0.16);
      data[k + 1] =
        255 *
        (noise(i, j, 8) * 0.55 + noise(i, j, 4) * 0.28 + noise(i, j, 1) * 0.17);
      data[k + 2] = samples[k / 4] * 255;
      data[k + 3] = 255;
    }
  const weather = new T.DataTexture(data, size, size);
  weather.wrapS = weather.wrapT = T.RepeatWrapping;
  weather.minFilter = T.LinearMipmapLinearFilter;
  weather.magFilter = T.LinearFilter;
  weather.generateMipmaps = true;
  weather.needsUpdate = true;
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.66,
    metalness: 0.12,
  });
  material.name = 'Prairie · painted steel, siding and slip-form concrete';
  material.customProgramCacheKey = () => 'prairie-finish-v1';
  const surface = `
  varying vec3 prairieP;
  varying vec3 prairieN;
  varying float finishId;
  varying float oxideSeed;
  `;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.prairieSurface = { value: weather };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + surface)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      prairieP=position;
      prairieN=normal;
      finishId=uv.x;
      oxideSeed=0.;
      #ifdef USE_INSTANCING_COLOR
        oxideSeed=instanceColor.r*27.11+instanceColor.g*19.27;
      #endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\n' + surface + '\nuniform sampler2D prairieSurface;',
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
      vec3 wall=abs(prairieN);
      vec2 m=wall.y>max(wall.x,wall.z)?prairieP.xz:vec2(wall.z>wall.x?prairieP.x:prairieP.z,prairieP.y);
      float pixel=max(.001,length(fwidth(m)));
      vec3 finish=texture2D(prairieSurface,m/8.+oxideSeed).rgb;
      float streak=texture2D(prairieSurface,m*vec2(.23,.027)+oxideSeed).g;
      float stain=clamp(finish.r*.47+finish.g*.21+streak*.32,0.,1.);
      float grit=finish.b-.5;
      diffuseColor.rgb*=max(.55,.81+stain*.38+grit*.15);
      roughnessFactor+=grit*.13;
      if(finishId>7.5){
        // Flaking boxcar oxide, with longer runs on the side wall.
        float chips=smoothstep(.6,.72,stain+grit*.11);
        float ash=1.-smoothstep(1.4,2.33,prairieP.y);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.51,.39,.29),chips*.66);
        diffuseColor.rgb*=.58+.72*stain+.15*grit-ash*.17;
        roughnessFactor=.52+.33*chips+ash*.21;
        metalnessFactor=.22+.19*chips;
      }else if(finishId>6.5){
        diffuseColor.rgb*=.66+streak*.59;
      }else if(finishId>5.5){
        totalEmissiveRadiance+=vec3(1.45,.61,.13);
      }else if(finishId>4.5){
        roughnessFactor=.2;
        metalnessFactor=.62;
      }else if(finishId>3.5){
        float boards=abs(fract(m.x/.35)-.5);
        float joint=(1.-smoothstep(.008,.042+pixel,boards*.35))*(1.-smoothstep(.015,.33,pixel));
        diffuseColor.rgb*=.73+.5*streak-.35*joint;
      }else if(finishId>2.5){
        roughnessFactor=.35+.21*stain;
        metalnessFactor=.23;
      }else if(finishId>1.5){
        float joint=abs(fract(prairieP.y/2.97)-.5)*2.97;
        float form=(1.-smoothstep(.015,.062+pixel,joint))*(1.-smoothstep(.09,1.3,pixel));
        float foot=1.-smoothstep(0.,5.,prairieP.y);
        float wet=smoothstep(.53,.79,stain);
        diffuseColor.rgb*=vec3(.79+.4*finish.r-.19*form-.33*wet)-vec3(.33,.4,.43)*foot;
        roughnessFactor=.83-.23*wet;
        metalnessFactor=.015;
      }else if(finishId>.5){
        roughnessFactor=.33+.36*stain;
        metalnessFactor=.42;
      }`,
      );
  };
  material.addEventListener('dispose', () => weather.dispose());
  return material;
}
