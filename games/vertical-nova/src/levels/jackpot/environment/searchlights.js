import * as T from 'three';

// A translucent slice through each searchlight, always cut parallel to
// the eye. The falloff integrates a cone through increasingly thin dust.
export function createSearchlights() {
  const group = new T.Group();
  group.name = 'Jackpot / rooftop searchlights';
  const beams = [];
  for (const [x, y, z, angle] of [
    [-60, 14, 465, 0.1],
    [303, 14, 465, -0.15],
    [-180, 98, 566, 0.32],
    [661, 105, 575, -1.2],
    [403, 155, 1192, 1.35],
    [1627, 162, 1080, 1.6],
    [1262, 10, 845, -0.4],
    [1840, 22, 315, 0.4],
    [1750, 100, -746, -0.8],
    [868, 100, -884, -1.2],
    [1100, 12, -500, 0.8],
    [1350, 172, -1470, 0.8],
    [602, 125, -1048, 1.14],
    [-112, 91, -1380, 1.2],
    [-400, 150, -617, -0.45],
    [-164, 93, -35, 0.75],
  ]) {
    for (const side of [-1, 1]) {
      beams.push([
        x + side * Math.cos(angle) * 6,
        y,
        z + side * Math.sin(angle) * 6,
        angle,
        side,
        Math.abs(x + z) % 23,
      ]);
    }
  }
  const geo = new T.InstancedBufferGeometry();
  geo.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, start] of [
    ['basePoint', 0],
    ['phase', 3],
  ]) {
    geo.setAttribute(
      name,
      new T.InstancedBufferAttribute(
        new Float32Array(beams.flatMap((b) => b.slice(start, start + 3))),
        3,
      ),
    );
  }
  geo.instanceCount = beams.length;
  const time = { value: 0 };
  const material = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    forceSinglePass: true,
    depthWrite: false,
    uniforms: { time },
    vertexShader: `
      attribute vec3 basePoint,phase;
      uniform float time;
      varying vec2 p;
      varying float light;
      void main(){
        p=position.xy;
        float s=sin(.42*time+phase.z);
        float a=phase.x+.34*s;
        vec3 axis=vec3(vec2(cos(a),sin(a))*(.44*phase.y+.29*s),1.).xzy;
        vec3 dir=cameraPosition-basePoint;
        vec3 across=normalize(cross(axis,dir));
        vec3 point=basePoint+axis*p.y*465.+across*p.x*(1.3+p.y*32.);
        light=1.-smoothstep(400.,1700.,length(dir));
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      varying float light;
      void main(){
        float u=1.-p.x*p.x;
        float k=light*u*u*pow(1.-p.y,3.)*(.24+1.5*exp(-p.y*28.));
        gl_FragColor=vec4(.45,.68,1.,k);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(geo, material);
  mesh.frustumCulled = false;
  group.add(mesh);
  return {
    group,
    update(frame) {
      time.value = frame.showTime;
    },
  };
}
