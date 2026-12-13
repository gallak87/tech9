import { BufferGeometry, Float32BufferAttribute, ShaderMaterial } from 'three';

// A split central spine with talus fans and a family of shorter columns
// along one strike. Unit height, centred on the buried foot, Y up.
export function createColumnarRidge({ seed = 1, columns = 27, crown } = {}) {
  if (!Number.isInteger(columns) || columns < 1)
    throw new RangeError('Column count must be a positive integer');
  let state = seed >>> 0;
  function random() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  const positions = [],
    colors = [];
  const lean = (random() - 0.5) * 0.32;
  const coreRadius = crown ?? 0.15 + 0.19 * random();
  const split = 0.24 + 0.56 * random();
  function face(a, b, c) {
    for (const point of [a, b, c]) {
      const [x, y, z, ao] = point;
      positions.push(x, y, z);
      colors.push(ao, ao, ao);
    }
  }
  for (let i = 0; i < columns; i++) {
    const phase = random() * Math.PI * 2;
    const radial = i === 0 ? 0 : Math.pow(random(), 0.74);
    const x = Math.cos(phase) * radial,
      z = Math.sin(phase) * radial * 0.52;
    const height =
      i === 0
        ? 1
        : Math.min(1, (0.49 + random() * 0.55) * (1 - split * radial));
    const radius = i === 0 ? coreRadius : 0.054 + 0.24 * Math.pow(random(), 2);
    const slope = lean + (random() - 0.5) * 0.16 + x * 0.14;
    const cant = (random() - 0.5) * 0.19;
    const turn = random() * 6.28;
    const section = Array.from({ length: 9 }, (_, k) => {
      const theta = turn + ((k + random() * 0.27) * Math.PI * 2) / 9;
      const r = k % 3 === 1 ? 0.59 : 0.86 + 0.24 * random();
      return [Math.cos(theta) * r, Math.sin(theta) * r, 0.85 + random() * 0.12];
    });
    const ring = (y, w, ox, oz) =>
      section.map(([a, b, h]) => {
        const v = y * h * height;
        return [
          x + v * slope + radius * (a * w + ox),
          v,
          z + cant * v + radius * (b * w + oz),
          0.46 + 0.46 * y + 0.08 * random(),
        ];
      });
    const rings = [
      ring(0, 2.08, 0, 0),
      ring(0.37, 1.12, 0, 0),
      ring(0.74, 0.76, 0.06, 0.12),
      ring(0.98, 0.31, 0.21, 0.14),
    ];
    const tip = [
      x + slope * height + 0.35 * radius,
      height,
      z + cant * height + 0.21 * radius,
      1,
    ];
    for (let k = 0; k < 9; k++) {
      const next = (k + 1) % 9;
      face([x, 0, z, 0.4], rings[0][k], rings[0][next]);
      for (let r = 1; r < rings.length; r++) {
        const a = rings[r - 1],
          b = rings[r];
        face(a[k], b[k], a[next]);
        face(b[k], b[next], a[next]);
      }
      face(rings[3][k], tip, rings[3][next]);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// Horizon only. Scatter into the existing sky below each summit. Using the
// local height avoids a common waterline between differently scaled ranges.
export function createCloudRidgeMaterial({ sunDirection }) {
  return new ShaderMaterial({
    name: 'Cloud sea / distant lithic folds',
    // Occlude rear columns within a massif. Fully dissolved tips/feet
    // discard below, so they contribute neither colour nor scene depth.
    transparent: true,
    depthWrite: true,
    vertexColors: true,
    uniforms: { sunAxis: { value: sunDirection.clone().normalize() } },
    vertexShader: `
      #include <common>
      varying vec3 world;
      varying vec3 facet;
      varying float elevation;
      varying float baseHeight;
      varying float exposure;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        facet=inverseTransformDirection(normalMatrix*normal,viewMatrix);
        elevation=position.y;
        baseHeight=modelMatrix[3].y;
        exposure=color.r;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }
    `,
    fragmentShader: `
      uniform vec3 sunAxis;
      varying vec3 world;
      varying vec3 facet;
      varying float elevation;
      varying float baseHeight;
      varying float exposure;
      void main(){
        float dist=distance(world,cameraPosition);
        vec3 d=normalize(world-cameraPosition);
        float sunset=smoothstep(.52,1.,dot(d,sunAxis));
        float dusk=1.-smoothstep(600.,5300.,cameraPosition.y);
        float incident=max(dot(normalize(facet),sunAxis)*.83+.17,0.);
        float fluting=sin(dot(world.xz,vec2(.059,.029))+world.y*.012+2.*sin(world.z*.042));
        vec3 stone=vec3(.034,.033,.058)+vec3(.53,.19,.072)*incident*(1.-dusk*.53);
        stone*=exposure*(.97+.03*fluting);
        vec3 fog=mix(vec3(.31,.36,.45),vec3(.063,.196,.249),dusk);
        fog+=vec3(.29,.16,.075)*sunset*(1.-dusk*.69);
        float haze=1.-exp(-dist*.000084);
        float eddy=.07*sin(world.x*.0031+world.z*.002)+.026*sin(dot(world.xz,vec2(.011,-.007)));
        float air=smoothstep(.035,.68,elevation+eddy);
        // High outcrops disappear behind their supporting cloud layer
        // when viewed from below. Keep the nearest sea stack silhouettes.
        air*=1.-smoothstep(.03,.18,d.y);
        air*=smoothstep(250.,1120.,cameraPosition.y-baseHeight);
        if(air<.001)discard;
        vec3 radiance=mix(stone,fog,haze+(1.-air)*.24);
        gl_FragColor=vec4(radiance,air);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}
