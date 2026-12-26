import * as T from 'three';
import { SPILLWAY as S, spillOpening } from '../spillway.js';
import { replaceShader } from '../../../renderer/shader-patch.js';

// Each side of the notch is an actual open edge. Rows near the source are
// denser because the vanes sweep farther during a metre of newly falling water.
export function createCurtain(parent, heavy) {
  const clock = { value: 0 };
  const height = heavy ? S.height : S.veilHeight;
  const bottom = heavy ? S.bottom : S.veilBottom;
  const rows = 112,
    columns = 34;
  const geometry = new T.PlaneGeometry(1, 1, columns, rows);
  const material = new T.MeshBasicMaterial({
    name: heavy ? 'Zephyr / cut silver discharge' : 'Zephyr / rose veil',
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
  });
  material.customProgramCacheKey = () =>
    heavy ? 'zephyr-discharge-v1' : 'zephyr-veil-v1';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.streamClock = clock;
    shader.vertexShader =
      `
      uniform float streamClock;
      varying vec4 flow;
      varying float edge;
    ` +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float down=max(0.,${height.toFixed(1)}-position.y);
      float t=sqrt(2.*down/${S.gravity.toFixed(1)});
      float u=t-streamClock;
      float fold=sin(position.x*2.1+sin(u*6.))*0.35+sin(position.x*4.8+u*3.)*.14;
      transformed.z+=fold*smoothstep(0.,6.,down);
      flow=vec4(position.x,t,u,position.y);
      edge=min(uv.x,1.-uv.x);
    `,
      );
    shader.fragmentShader =
      `
      varying vec4 flow;
      varying float edge;
      float hashDrop(vec2 p) {
        vec3 f=fract(p.xyx*vec3(.1099,.1051,.0978));
        f+=dot(f,f.yzx+33.33);
        return fract((f.x+f.y)*f.z);
      }
      float foamNoise(vec2 p) {
        vec2 a=floor(p), b=fract(p);
        b=b*b*(3.-2.*b);
        return mix(mix(hashDrop(a),hashDrop(a+vec2(1.,0.)),b.x),
                   mix(hashDrop(a+vec2(0.,1.)),hashDrop(a+1.),b.x),b.y);
      }
    ` +
      replaceShader(
        shader.fragmentShader,
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 uvFall=vec2(flow.x,flow.z);
      float footprint=length(fwidth(uvFall));
      float broad=foamNoise(uvFall*vec2(.42,2.3));
      float ropes=foamNoise(uvFall*vec2(1.5,5.1)+vec2(broad*.65,13.));
      float droplets=mix(.5,foamNoise(uvFall*vec2(6.,11.)+ropes*.5),1.-smoothstep(.15,.6,footprint));
      float spark=smoothstep(.53,.93,ropes*.35+droplets*.65);
      float rim=1.-smoothstep(.0,.09,edge);
      float foam=clamp(.44*broad+.41*ropes+.29*droplets+.56*rim,0.,1.);
      vec3 water=mix(vec3(.038,.153,.202),vec3(.77,.91,1.04),foam*foam);
      vec3 sunlight=vec3(.64,.50,.32)*(spark+rim*.45);
      diffuseColor.rgb=water+sunlight;
      float density=${heavy ? '0.66' : '0.23'}+rim*.45;
      float thickness=clamp(density*(.72+.50*ropes+.33*spark),0.,.97);
      diffuseColor.a=thickness*(.50+.5*smoothstep(0.,3.,1./gl_FragCoord.w));
    `,
      );
  };
  const sheets = (heavy ? [-1, 1] : [0]).map((side, i) => {
    const mesh = new T.Mesh(i ? geometry.clone() : geometry, material);
    mesh.name = material.name;
    mesh.renderOrder = 3;
    mesh.userData.aoExclude = true;
    mesh.geometry.boundingSphere = new T.Sphere(
      new T.Vector3(0, (height + bottom) / 2, 0),
      (height - bottom) / 2 + 7,
    );
    parent.add(mesh);
    const p = mesh.geometry.attributes.position;
    if (heavy) p.setUsage(T.DynamicDrawUsage);
    return { side, p };
  });
  function place(time) {
    for (const { side, p } of sheets) {
      for (let row = 0; row <= rows; row++) {
        const y = height - (height - bottom) * (row / rows) ** 2;
        const c = spillOpening(time, y);
        const a = heavy
          ? side < 0
            ? S.inside
            : c + S.opening / 2
          : -S.veilWidth / 2;
        const b = heavy
          ? side > 0
            ? S.outside
            : c - S.opening / 2
          : S.veilWidth / 2;
        for (let j = 0; j <= columns; j++)
          p.setXYZ(row * (columns + 1) + j, a + ((b - a) * j) / columns, y, 0);
      }
      p.needsUpdate = true;
    }
  }
  if (!heavy) place(0);
  return (time, flow) => {
    clock.value = flow;
    if (heavy) place(time);
  };
}
