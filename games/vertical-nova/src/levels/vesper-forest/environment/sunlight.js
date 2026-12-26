import * as T from 'three';
import { randomSource } from './terrain.js';

// Each swath points through a break in the roof. Orient its cross-section
// towards the viewer, keeping the world-space axis fixed through the bank.
export function addSunlight({ track, group, lifetime }) {
  const random = randomSource(737);
  const shafts = [],
    uv = [],
    index = [],
    spread = [],
    motes = [],
    sizes = [];
  const direction = new T.Vector3(0.76, 0.52, 0.42).normalize();
  const low = new T.Vector3();
  const high = new T.Vector3();
  for (const [s, offset, width, length] of [
    [335, -52, 42, 270],
    [785, 22, 66, 380],
    [1350, 22, 44, 290],
    [1570, -86, 45, 400],
    [2150, -16, 48, 470],
    [2500, 36, 42, 545],
    [2870, -51, 64, 392],
    [3100, 21, 70, 340],
    [3490, -70, 47, 250],
    [7030, -20, 37, 261],
    [7620, 32, 36, 250],
    [8150, -30, 39, 260],
  ]) {
    const f = track.sample(s);
    low
      .copy(f.position)
      .addScaledVector(f.right, offset)
      .addScaledVector(direction, -length * 0.28);
    if (s === 7030) low.y += 17;
    high.copy(low).addScaledVector(direction, length);
    const id = shafts.length / 3;
    for (const p of [low, high])
      for (const side of [-1, 1]) {
        shafts.push(p.x, p.y, p.z);
        uv.push(side, Number(p === high));
        spread.push(width, s);
      }
    index.push(id, id + 1, id + 2, id + 2, id + 1, id + 3);
    for (let i = 0; i < 100; i++) {
      const t = random() * 0.52 + 0.09;
      const q = low.clone().lerp(high, t);
      motes.push(
        q.x + width * (random() - 0.5),
        q.y + width * (random() - 0.5),
        q.z + width * (random() - 0.5),
      );
      sizes.push(1 + random() * 2.8);
    }
  }
  function geometry(positions) {
    const g = lifetime.own(new T.BufferGeometry());
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    g.computeBoundingSphere();
    g.boundingSphere.radius += 120;
    return g;
  }
  const light = geometry(shafts);
  light.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  light.setAttribute('spread', new T.Float32BufferAttribute(spread, 2));
  light.setIndex(index);
  const seed = geometry(motes);
  seed.setAttribute('size', new T.Float32BufferAttribute(sizes, 1));
  const time = { value: 0 };
  const material = (vertexShader, fragmentShader) =>
    lifetime.own(
      new T.ShaderMaterial({
        uniforms: { time },
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
        forceSinglePass: true,
        vertexShader,
        fragmentShader,
      }),
    );
  const sun = new T.Mesh(
    light,
    material(
      `
    attribute vec2 spread;
    varying vec4 beam;
    void main(){
      vec3 axis=normalize(vec3(.76,.52,.42));
      vec3 d=normalize(cross(cameraPosition-position,axis));
      vec3 p=position+d*spread.x*uv.x*(1.22-uv.y*.58);
      vec4 eye=modelViewMatrix*vec4(p,1.);
      beam=vec4(uv,spread.y,-eye.z);
      gl_Position=projectionMatrix*eye;
    }`,
      `
    varying vec4 beam;
    void main(){
      float x=beam.x;
      float grain=sin(35.*x+beam.z)+sin(17.1*x)+sin(9.2*x+beam.z);
      float light=pow(max(0.,1.-abs(x)),1.64)*(.74+.112*grain);
      light*=smoothstep(0.,.48,beam.y)*(1.-smoothstep(.6,1.,beam.y));
      light*=smoothstep(14.,78.,beam.w)*(1.-smoothstep(440.,710.,beam.w));
      gl_FragColor=vec4(1.,.72,.34,light*.46);
    }`,
    ),
  );
  const dust = new T.Points(
    seed,
    material(
      `
    attribute float size;
    uniform float time;
    varying float fade;
    void main(){
      vec3 p=position+vec3(4.*sin(position.z+time*.8),6.*sin(position.x+time*.52),4.*cos(time*.48+position.y));
      vec4 eye=modelViewMatrix*vec4(p,1.);
      fade=smoothstep(8.,45.,-eye.z)*(1.-smoothstep(120.,310.,-eye.z));
      gl_PointSize=clamp(160.*size/max(1.,-eye.z),1.,6.);
      gl_Position=projectionMatrix*eye;
    }`,
      `
    varying float fade;
    void main(){
      gl_FragColor=vec4(1.,.75,.27,fade*(1.-smoothstep(.08,.5,length(gl_PointCoord-.5)))*.72);
    }`,
    ),
  );
  sun.name = 'Vesper / canopy light through the rain';
  dust.name = 'Vesper / backlit pollen';
  for (const mesh of [sun, dust]) {
    mesh.userData.reflectionExclude = mesh.userData.aoExclude = true;
    group.add(mesh);
  }
  return (presentation, settings) => {
    time.value = presentation.time;
    dust.visible = !settings.reducedMotion && settings.quality !== 'low';
  };
}
