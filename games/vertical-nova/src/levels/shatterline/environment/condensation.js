import * as T from 'three';

// Depth-tested wind shear. Each pocket has its own elevation and edge,
// leaving the racing volume between the two walls open all the way down.
export function createCondensation(track, materials) {
  const layer = new T.Group();
  layer.name = 'Shatterline / mountain cloud breaks';
  const material = new T.ShaderMaterial({
    depthWrite: false,
    transparent: true,
    uniforms: { drift: { value: 0 } },
    vertexShader: `
    attribute vec3 puff;
    varying vec2 local;
    varying float seed,opacity;
    void main(){
      vec4 eye=modelViewMatrix*vec4(position,1.);
      seed=position.x*.029+position.z*.012;
      local=uv*2.-1.;
      vec2 axis=(viewMatrix*vec4(0.,1.,0.,0.)).xy;
      vec2 above=normalize(axis+vec2(.0001,0.));
      vec2 crosswind=vec2(above.y,-above.x);
      eye.xy+=crosswind*local.x*puff.x+above*local.y*puff.y;
      opacity=puff.z*smoothstep(110.,360.,-eye.z)*(1.-smoothstep(3000.,6200.,-eye.z));
      gl_Position=projectionMatrix*eye;
    }`,
    fragmentShader: `
    uniform float drift;
    varying vec2 local;
    varying float seed,opacity;
    float randomAt(vec2 p){
      vec3 q=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
      q+=dot(q,q.yzx+19.19);
      return fract((q.x+q.y)*q.z);
    }
    float noise2d(vec2 p){
      vec2 cell=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(randomAt(cell),randomAt(cell+vec2(1.,0.)),f.x),
                 mix(randomAt(cell+vec2(0.,1.)),randomAt(cell+1.),f.x),f.y);
    }
    void main(){
      float r=dot(local,local);
      if(r>=1.)discard;
      vec2 p=local*vec2(6.,2.6)+vec2(seed+drift,seed);
      float cloud=.56*noise2d(p)+.28*noise2d(p*2.24)+.16*noise2d(p*5.8);
      float body=(1.-smoothstep(.04,1.,r))*smoothstep(.17,.74,cloud+.12-.18*r);
      float light=smoothstep(-.35,.75,local.y+.51*cloud);
      gl_FragColor=vec4(mix(vec3(.39,.51,.64),vec3(1.07,.966,.826),light),body*opacity);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  materials.add(material);
  const pockets = [];
  function cloud(station, offsets) {
    const positions = [],
      sizes = [],
      uv = [],
      indices = [];
    for (const [along, across, height, width, rise, strength] of offsets) {
      const f = track.sample(station);
      const p = f.position
        .addScaledVector(f.tangent, along)
        .addScaledVector(f.right, across);
      p.y += height;
      const a = positions.length / 3;
      for (let i = 0; i < 4; i++) {
        positions.push(p.x, p.y, p.z);
        sizes.push(width, rise, strength);
      }
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      indices.push(a, a + 1, a + 2, a, a + 2, a + 3);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    g.setAttribute('puff', new T.Float32BufferAttribute(sizes, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(indices);
    g.computeBoundingSphere();
    g.boundingSphere.radius += Math.max(...offsets.map((row) => row[3]));
    const mesh = new T.Mesh(g, material);
    mesh.userData.aoExclude = true;
    layer.add(mesh);
    pockets.push(mesh);
  }
  const [first, crown, last] = track.jumps.filter((j) => j.hero);
  cloud(first.takeoff, [
    [840, -650, -280, 500, 165, 0.88],
    [1140, -780, -260, 670, 220, 0.92],
    [1250, -510, -350, 418, 180, 0.88],
    [780, 800, -220, 746, 212, 0.74],
    [1350, 970, -430, 820, 210, 0.64],
  ]);
  cloud(crown.takeoff, [
    [1050, 930, -410, 845, 190, 0.69],
    [1400, 520, -500, 530, 146, 0.67],
    [730, -720, -450, 580, 164, 0.7],
    [460, -840, -260, 608, 170, 0.61],
  ]);
  for (const side of [-1, 1]) {
    const shelf = [];
    for (let i = 0; i < 12; i++) {
      const across = side * (468 + i * 62 + 94 * Math.sin(i * 3.71));
      const along = 204 + i * 114 + side * 64;
      shelf.push([
        along,
        across,
        -210 - i * 32 + Math.sin(i * 2) * 86,
        Math.abs(across) * 0.91,
        150 + (i % 4) * 32,
        0.89,
      ]);
    }
    cloud(last.takeoff, shelf);
  }
  cloud(0, [
    [660, 960, -237, 1020, 161, 0.7],
    [1350, -1260, -289, 920, 177, 0.83],
    [1840, 830, -639, 938, 190, 0.86],
  ]);
  return {
    group: layer,
    update(time, reduced, camera) {
      material.uniforms.drift.value = reduced ? 0 : time * 0.014;
      if (camera)
        for (const mesh of pockets) {
          const b = mesh.geometry.boundingSphere;
          mesh.visible = camera.position.distanceTo(b.center) < 6400 + b.radius;
        }
    },
  };
}
