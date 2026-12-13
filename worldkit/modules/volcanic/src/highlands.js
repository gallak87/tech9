import * as T from 'three';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';

// A closed sweep of crumpled rock behind the playable terrain. Sample in
// Cartesian space so that every octave crosses longitude zero continuously.
export function createVolcanicHighlands({
  radius,
  height,
  seed,
  sunDirection,
  haze,
  rockTexture,
}) {
  const noise = new ImprovedNoise();
  const light = sunDirection.clone().normalize(),
    air = new T.Color(haze);
  const count = 690,
    rows = 13,
    vertices = [],
    indices = [];
  const crumple = (x, y, z) => {
    let s = 0,
      amp = 0.57;
    for (let o = 0; o < 5; o++) {
      s += amp * (0.42 - Math.abs(noise.noise(x, y, z)));
      x = x * 2.1 + 3.1;
      y = y * 2.02 + 4;
      z = z * 2.1 - 7;
      amp *= 0.54;
    }
    return s;
  };
  for (let i = 0; i < count; i++) {
    const a = (i * 2 * Math.PI) / count,
      x = Math.cos(a),
      z = Math.sin(a);
    const arc = noise.noise(x * 2.9, seed, z * 2.9);
    const ridge =
      0.54 +
      0.47 * arc +
      0.11 * Math.sin(a * 6 + 1.7) +
      0.12 * noise.noise(x * 11, seed, z * 11);
    for (let j = 0; j < rows; j++) {
      const v = j / (rows - 1),
        h = crumple((7 + v) * x, seed + 3.4 * v, (7 + v) * z);
      const peak = v - 0.7 - h * 0.13;
      const r = radius * (1 + 0.36 * v + arc * 0.12 + h * 0.12);
      const shelf = (ridge + h * 0.43) * Math.max(0, 1 - Math.abs(peak) * 1.43);
      const y = height * (shelf - 0.18 - 0.018 * Math.sin(shelf * 55));
      vertices.push(x * r, y, z * r);
      if (!j) continue;
      const k = i * rows + j,
        b = ((i + 1) % count) * rows + j;
      indices.push(k - 1, b - 1, k, k, b - 1, b);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  const { position, normal } = g.attributes,
    colors = new Float32Array(position.count * 3);
  const c = new T.Color(),
    n = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    n.fromBufferAttribute(normal, i);
    const lit = Math.max(0, n.dot(light));
    const ash = T.MathUtils.smoothstep(n.y, 0.31, 0.93);
    const elevation = position.getY(i) / height;
    const x = position.getX(i),
      z = position.getZ(i),
      y = position.getY(i);
    const cut = crumple(x * 0.034, y * 0.023, z * 0.034);
    const v = (lit * (0.047 + 0.097 * ash) + 0.061 * ash) * (0.29 + cut * 1.46);
    c.setRGB(0.025 + v, 0.024 + 0.91 * v, 0.042 + 0.86 * v).lerp(
      air,
      0.94 -
        (radius > 1800 ? 0.33 : 0.57) *
          T.MathUtils.smoothstep(elevation, 0.015, 0.53),
    );
    c.toArray(colors, i * 3);
  }
  g.deleteAttribute('normal');
  g.setAttribute('color', new T.BufferAttribute(colors, 3));
  const material = new T.ShaderMaterial({
    uniforms: { basalt: rockTexture },
    vertexColors: true,
    side: T.DoubleSide,
    vertexShader: `varying vec3 stone,shade;
      void main(){
        stone=position;shade=color;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `uniform sampler2D basalt;
      varying vec3 stone,shade;
      void main(){
        vec2 cut=vec2(stone.x*.0063+stone.z*.0076,stone.y*.005);
        float ridge=texture2D(basalt,cut*vec2(1.5,.61)).r;
        float ash=texture2D(basalt,cut*vec2(2.8,1.8)+ridge*.12).g;
        float relief=smoothstep(.03,.31,ridge*.58+ash*.42);
        vec3 radiance=shade*mix(.71,1.52,relief);
        float depth=1.-smoothstep(-160.,270.,stone.y);
        gl_FragColor=vec4(mix(mix(radiance,shade,depth),vec3(.226,.173,.202),.31+.32*depth),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(g, material);
  mesh.name = 'Volcanic highlands';
  return mesh;
}
