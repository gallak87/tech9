import * as T from 'three';
import { randomSequence } from './geometry.js';
import { saffronSun } from './sunlight.js';

// Two stationary escarpments around the basin, behind the playable landscape.
// A stepped caprock profile leaves open gaps between isolated buttes. The
// windward talus below each tower fans out well beyond its upper rim.
export function createCanyons(resources, weathering, survey) {
  const random = randomSequence(72931);
  const fracture = randomSequence(8252);
  const positions = [],
    indices = [],
    colors = [];
  const tau = Math.PI * 2;
  const ledges = [
    [-0.45, -398, 0.91],
    [0.21, -212, 1.08],
    [0.38, -117, 0.89],
    [0.44, -74, 1.11],
    [0.53, -37, 0.82],
    [0.81, -9, 0.91],
    [0.91, -16, 1.14],
    [1, 12, 1],
  ];
  for (const [radius, count, layer] of [
    [3520, 642, 0],
    [5000, 560, 1],
  ]) {
    const start = positions.length / 3;
    const towers = [];
    for (let i = 0; i < count;) {
      const width = 3 + random() ** 2 * 22;
      const height = (122 + random() * 258) * (1 + layer * 0.46);
      towers.push({ at: i, width, height });
      if (random() < 0.78)
        towers.push({
          at: i + width + 2,
          width: 1.8 + random() * 2.5,
          height: height * (0.5 + random() * 0.47),
        });
      i += width * 1.35 + 9 + random() * 19;
    }
    for (let i = 0; i < count; i++) {
      const a = (tau * (i + 0.32 * random())) / count;
      let top = 0;
      for (const tower of towers) {
        const dx = Math.abs(i - tower.at);
        const t = Math.min(dx, count - dx) / tower.width;
        const mass =
          0.21 * (1 - T.MathUtils.smoothstep(t, 0.41, 1.6)) +
          0.79 * (1 - T.MathUtils.smoothstep(t, 0.31, 0.67));
        top = Math.max(top, tower.height * mass);
      }
      const ridge = 67 + 34 * Math.cos(a * 13 + layer) + random() * 22;
      // Leave a low saddle behind the westward grazer sightline.
      const west = T.MathUtils.smoothstep(Math.cos(a - 3.58), 0.89, 0.997);
      const elevation =
        ridge + top * (1 - west * 0.83) * (0.9 + 0.12 * random());
      const wall =
        radius + 107 * Math.sin(a * 14) + 140 * Math.sin(a * 6) + random() * 65;
      const fault = 0.89 + 0.15 * random();
      const faultHeight = (0.5 - fracture()) * 0.2;
      const buttress = 0.7 + 0.68 * fracture();
      const tilt = 0.14 * Math.sin(a * 16) + 0.34 * (fracture() - 0.5);
      for (const [j, [rise, depth, tone]] of ledges.entries()) {
        const r =
          wall +
          depth * (0.66 + top / 620) * buttress +
          random() * 12 +
          (fracture() - 0.5) * 45;
        const terrace = rise + faultHeight * Math.sin(Math.PI * rise);
        const y = j ? terrace * elevation + random() * 8 : -270;
        const angle =
          a + ((tilt * rise + (fracture() - 0.5) * 0.47) * tau) / count;
        positions.push(
          survey.center.x + Math.cos(angle) * r,
          y,
          survey.center.z + Math.sin(angle) * r,
        );
        colors.push(fault * tone, layer, rise);
        if (!j) continue;
        const k = start + i * ledges.length + j;
        const n = start + ((i + 1) % count) * ledges.length + j;
        indices.push(k - 1, n - 1, k, k, n - 1, n);
      }
    }
  }
  const geometry = resources.geometry(new T.BufferGeometry());
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('stratum', new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  const material = resources.material(
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: {
        weathering: { value: weathering },
        sun: { value: saffronSun },
      },
      vertexShader: `
      attribute vec3 stratum;
      varying vec3 stone, point;
      void main(){
        stone=stratum;
        point=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      uniform highp sampler3D weathering;
      uniform vec3 sun;
      varying vec3 stone, point;
      void main(){
        vec3 normal=normalize(cross(dFdx(point),dFdy(point)));
        float light=.50+.35*dot(normal,sun);
        float distanceToEye=distance(cameraPosition,point);
        float sediment=texture(weathering,point*vec3(.0005,.002,.0005)).r;
        float cracks=texture(weathering,point*vec3(.0022,.0006,.0022)+sediment*.015).r;
        float rubble=texture(weathering,point*vec3(.0039,.0048,.0039)).r;
        float strata=point.y*.115+sediment*2.9+point.x*.003+rubble*.72;
        float shelf=sin(strata)*(1.-smoothstep(.2,2.7,fwidth(strata)));
        float remoteness=smoothstep(980.,5100.,distanceToEye);
        float erosion=stone.x*(.86+.26*sediment+.054*shelf+.21*(rubble-.5));
        erosion*=1.-.29*smoothstep(.47,.81,cracks);
        vec3 rock=mix(vec3(.145,.048,.078),vec3(.82,.41,.21),light)*erosion;
        float haze=clamp(.115+.44*remoteness+.16*stone.y,0.,.82);
        float dust=1.-smoothstep(25.,240.+stone.y*140.,point.y+42.*(sediment-.5));
        float foot=1.-smoothstep(12.,106.,point.y+30.*(rubble-.5));
        vec3 air=mix(vec3(.41,.342,.59),vec3(.84,.51,.32),dust);
        vec3 color=mix(rock,air,haze+.38*(1.-haze)*dust);
        color=mix(color,vec3(.87,.54,.34),foot*.83);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  const wall = new T.Mesh(geometry, material);
  // The AO override uses the undeformed model pose. It must never
  // project this background silhouette across the animated grazer.
  wall.userData.aoExclude = true;
  wall.name = 'Saffron / distant caprock and eroded canyon rim';
  return wall;
}
