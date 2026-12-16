import * as T from 'three';

// Low, eroded ranges enclose the resorts. In world space the near ridges
// move against the skyline as the road climbs the two casino roofs.
export function createRanges() {
  const group = new T.Group();
  const positions = [],
    faces = [],
    tones = [];
  const tau = 2 * Math.PI;
  const wave = (angle, octave, phase) => Math.sin(angle * octave + phase);
  const n = 576;
  for (let band = 0; band < 3; band++) {
    const radius = 3620 + band * 1510;
    const maxRise = 360 + band * 282;
    for (let i = 0; i <= n; i++) {
      const angle = (tau * i) / n;
      const a = angle + band * 2.1;
      const massif =
        0.48 +
        0.19 * wave(a, 4, 0) +
        0.13 * wave(a, 7, 1.7) +
        0.16 * wave(a, 13, 2.2);
      const shoulder =
        0.061 * wave(a, 23, 5.4) +
        0.038 * wave(a, 41, 2.4) +
        0.027 * wave(a, 108, 2.1);
      const rise = maxRise * Math.max(0.12, massif + shoulder);
      const apron = radius + 216 * wave(a, 6, 3.75);
      for (let j = 0; j <= 6; j++) {
        const t = j / 6;
        const rake = wave(a, 36, 1.02) + 0.6 * wave(a, 74, 1.3 * t);
        const r = apron + (t - 1) * 648 + 64 * rake;
        const y = -27 + rise * t * t * (1 + 0.25 * rake * (1 - t));
        const index = positions.length / 3;
        positions.push(
          700 + Math.sin(angle) * r,
          y,
          -100 + Math.cos(angle) * r,
        );
        tones.push(t, band, rake);
        if (i && j)
          faces.push(index - 8, index - 1, index, index, index - 7, index - 8);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('slope', new T.Float32BufferAttribute(tones, 3));
  geometry.setIndex(faces);
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: `
      attribute vec3 slope;
      varying vec3 relief,point;
      void main(){
        point=position;
        relief=slope;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 relief,point;
      void main(){
        vec3 N=normalize(cross(dFdx(point),dFdy(point)));
        float facet=clamp(dot(N,vec3(.67,.43,.6)),0.,1.);
        float light=.22+facet*.52+.10*relief.z;
        vec3 valley=vec3(.01,.009,.024);
        vec3 rock=vec3(.013,.014,.047)+vec3(.016,.012,.017)*light;
        vec3 farRock=vec3(.065,.042,.094)+vec3(.021,.014,.018)*light;
        vec3 col=mix(rock,farRock,relief.y*.43);
        col+=vec3(.043,.018,.009)*exp(-max(0.,point.y)/153.);
        col=mix(valley,col,smoothstep(-2.,47.,point.y));
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Jackpot / foothills over the basin';
  group.add(mesh);

  // Small outlying streets sit below the foothills, in clusters separated
  // by unlit gullies. Omit the city centre covered by the promenade.
  const lights = [],
    tonesRGB = [];
  let seed = 94;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 145; i++) {
    const a = random() * tau;
    const r = 1760 + random() * 1480;
    const count = 8 + Math.floor(26 * random());
    const x = 700 + r * Math.cos(a),
      z = -100 + r * Math.sin(a);
    const tint = i % 5 === 0 ? [0.38, 0.59, 0.98] : [1, 0.44, 0.136];
    for (let j = 0; j < count; j++)
      for (let k = 0; k < 4; k++) {
        if (random() < 0.29) continue;
        const east = x + (j - count / 2) * 16 + 2 * random(),
          south = z + 60 * k + 10 * random();
        lights.push(east, 4 + random() * 9, south);
        const intensity = 0.17 + random() * 0.67;
        tonesRGB.push(...tint.map((v) => v * intensity));
      }
  }
  const lamps = new T.BufferGeometry();
  lamps.setAttribute('position', new T.Float32BufferAttribute(lights, 3));
  lamps.setAttribute('color', new T.Float32BufferAttribute(tonesRGB, 3));
  const points = new T.Points(
    lamps,
    new T.PointsMaterial({
      size: 1.28,
      sizeAttenuation: false,
      vertexColors: true,
      fog: false,
      transparent: true,
      depthWrite: false,
      opacity: 0.61,
    }),
  );
  points.name = 'Jackpot / valley lights';
  group.add(points);
  return { group };
}
