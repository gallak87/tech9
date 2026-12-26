import * as T from 'three';

// The falling lake exposes a vertical face at the breach. Copy the exact
// jagged outline of the pool down to its bed, keeping the rim continuous.
export function addOverflow(lake, depth) {
  const { position: positions, uv } = lake.geometry.attributes;
  // The outside ring of a Worldkit pool has unit-radius UVs.
  let ringStart = positions.count - 1;
  while (
    ringStart > 0 &&
    uv.getX(ringStart - 1) ** 2 + uv.getY(ringStart - 1) ** 2 > 0.99
  )
    ringStart--;
  const points = [],
    uvs = [],
    faces = [];
  for (let i = ringStart; i < positions.count; i++) {
    const j = points.length / 3;
    const x = positions.getX(i),
      z = positions.getZ(i);
    const toe = 1.025 + 0.022 * Math.sin(x * 0.16 + z * 0.31);
    points.push(x, positions.getY(i), z, x * toe, -depth, z * toe);
    uvs.push(0, 0, 0, 0);
    if (j) faces.push(j - 2, j, j - 1, j, j + 1, j - 1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  const face = new T.Mesh(geometry, lake.material);
  face.name = 'Cindercoil / draining scarp';
  lake.add(face);
  return face;
}

export function createClinker(rockTexture) {
  return new T.ShaderMaterial({
    fog: true,
    side: T.DoubleSide,
    uniforms: {
      ...T.UniformsLib.fog,
      stone: rockTexture,
      time: { value: 0 },
      pulse: { value: 0 },
    },
    vertexShader: `
      varying vec3 place;
      varying vec3 axis;
      #include <fog_pars_vertex>
      void main() {
        place = (modelMatrix*vec4(position,1.)).xyz;
        axis = normalize(mat3(modelMatrix)*normal);
        vec4 mvPosition = viewMatrix*vec4(place,1.);
        gl_Position = projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform float time, pulse;
      uniform sampler2D stone;
      varying vec3 place;
      varying vec3 axis;
      #include <fog_pars_fragment>
      vec2 clinker(vec2 p) {
        vec2 base = floor(p), f = fract(p);
        vec2 best = vec2(5.);
        for (int i=-1; i<=1; ++i) for(int j=-1;j<=1;++j) {
          vec2 a = vec2(float(i),float(j));
          vec3 h = fract((base+a).xyx * vec3(.1031,.103,.0973));
          h += dot(h,h.yzx + 33.33);
          vec2 o = fract((h.xx+h.yz)*h.zy);
          vec2 v = a + .16 + o * .68 - f;
          float d = dot(v,v);
          best = vec2(min(best.x,d),max(min(best.y,d),best.x));
        }
        return sqrt(best);
      }
      void main() {
        float vertical = 1. - smoothstep(.45,.82,abs(axis.y));
        vec2 p = mix(place.xz,vec2((place.x+place.z)*1.22,(place.y+time*31.)*.22),vertical);
        vec2 shelf = texture2D(stone,p*.005+vec2(time*.002,0.)).rg;
        float rubble = texture2D(stone,p*.037+vec2(0.,time*.004)).r;
        float dust = texture2D(stone,p*.144).r;
        vec2 warp = texture2D(stone,p*.010).rg;
        vec2 edge = clinker(p*.047+shelf*1.03+warp*.7+rubble*.18+time*.003);
        float width = edge.y - edge.x;
        float channel = 1.-smoothstep(.016,.155,width);
        float hot = clamp((shelf.x-.117)*2.7 + channel*.9 + rubble*.87
          + vertical*.33 + pulse*.05,0.,1.);
        vec3 magma = mix(vec3(.49,.014,.003),vec3(3.,.48,.038),smoothstep(.55,1.,hot));
        vec3 crust = vec3(.033,.021,.024)*(.42+3.2*dust+rubble);
        vec3 color = mix(crust,magma,smoothstep(.27,.81,hot));
        if (vertical > .5) {
          vec2 rivulet = texture2D(stone,p*vec2(.047,.026)+warp*.42).rg;
          color *= mix(vec3(.35,.26,.12),vec3(1.24,.91,.84),smoothstep(.03,.23,rivulet.r));
        }
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
