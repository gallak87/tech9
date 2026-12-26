import {
  DataTexture,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  RGFormat,
  ShaderMaterial,
} from 'three';
import { sunDirection } from './horizon.js';
import { mineralLayout } from './mineral-layout.js';
import { rootPlan } from './root-crown.js';

// A single two-channel footprint atlas covers all three roots, their
// terraces and the low bronze piers. R is contact, G is raking sunlight.
// The same projection survives on Low and beyond the realtime shadow map.
function saltShadows(track) {
  const size = 512,
    cell = 12;
  const pixels = new Uint8Array(size * size * 2);
  function mark({ x, z }, radius, height) {
    const dx = (-sunDirection.x * height) / sunDirection.y;
    const dz = (-sunDirection.z * height) / sunDirection.y;
    const inv = 1 / (dx * dx + dz * dz);
    const start = (a, b) =>
      Math.max(
        0,
        Math.floor((a + Math.min(0, b) - radius * 2.1) / cell + size / 2),
      );
    const end = (a, b) =>
      Math.min(
        size,
        Math.ceil((a + Math.max(0, b) + radius * 2.1) / cell + size / 2),
      );
    const i0 = start(x, dx),
      i1 = end(x, dx),
      j0 = start(z, dz),
      j1 = end(z, dz);
    for (let j = j0; j < j1; j++) {
      for (let i = i0; i < i1; i++) {
        const u = (i + 0.5 - size / 2) * cell - x,
          v = (j + 0.5 - size / 2) * cell - z;
        const t = Math.max(0, Math.min(1, (dx * u + dz * v) * inv));
        const r = radius * (1 - 0.7 * t);
        const d = Math.sqrt((u - dx * t) ** 2 + (v - dz * t) ** 2) / r;
        const k = (j * size + i) * 2;
        const contact = Math.max(
          0,
          1 - Math.sqrt(u * u + v * v) / (2 * radius),
        );
        const shadow = Math.max(0, Math.min(1, (1.4 - d) * 1.6)) * (1 - t * t);
        pixels[k] = Math.max(pixels[k], 255 * contact);
        pixels[k + 1] = Math.max(pixels[k + 1], 255 * shadow);
      }
    }
  }
  for (const { foot, size } of mineralLayout(track).roots)
    mark(foot, size, 1360);
  for (const { origin, width, depth, peak } of rootPlan(track)[0])
    mark(origin, (width + depth) * 0.53, peak);
  const atlas = new DataTexture(pixels, size, size, RGFormat);
  atlas.minFilter = atlas.magFilter = LinearFilter;
  atlas.needsUpdate = true;
  return atlas;
}

// White evaporite crust and pools of saturated jade brine. A low grazing
// reflection picks up the same light as the sky beyond the three roots.
export function createSaltFlat(track, texture) {
  const shades = saltShadows(track);
  const floor = new Mesh(
    new PlaneGeometry(43000, 43000).rotateX(-Math.PI / 2),
    new ShaderMaterial({
      name: 'Worldspire / buried jade salt pan',
      uniforms: {
        rock: { value: texture },
        sunrise: { value: sunDirection },
        shades: { value: shades },
      },
      vertexShader: `
        varying vec3 floorPosition;
        void main(){
          floorPosition=position;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec3 floorPosition;
        uniform sampler2D rock;
        uniform sampler2D shades;
        uniform vec3 sunrise;
        void main(){
          vec2 p=floorPosition.xz;
          vec3 ray = normalize(floorPosition-cameraPosition);
          float sun=max(dot(sunrise,ray),0.);
          vec3 sky=vec3(.205,.37,.39)+vec3(.55,.20,.07)*pow(sun,6.);
          float toward=max(0.,dot(ray.xz,normalize(sunrise.xz)));
          sky+=vec3(1.,.45,.16)*(.28*pow(toward,54.)+2.6*pow(toward,960.));
          vec2 shade=texture2D(shades,p/6144.+.5).rg;
          shade*=1.-smoothstep(2650.,3050.,max(abs(p.x),abs(p.y)));
          // Long meanders dry out near the foot of each rise. Use a
          // broad, filtered pigment field to keep the crust matte.
          float grain=clamp((texture2D(rock,p/5200.,5.).r-.044)*8.,-.25,.25);
          float channel=sin(dot(p,vec2(.0021,.0057))+sin(p.x*.0053)+grain);
          float drift=sin(dot(p,vec2(.0041,-.0021))+.6*channel);
          float bed=.48+.27*channel+.19*drift+.27*grain+.68*shade.r;
          float crust=smoothstep(.25,.37,bed);
          float edge=smoothstep(.21,.31,bed)*(1.-smoothstep(.31,.4,bed));
          vec3 salt=vec3(.59,.54,.43)*(.66+.13*drift+grain*.33);
          vec3 pools=mix(vec3(.058,.23,.233),vec3(.19,.396,.348),smoothstep(0.,.34,bed));
          vec3 surface=mix(pools,salt,crust)+vec3(.26,.24,.2)*edge;
          surface+=vec3(1.,.58,.26)*pow(sun,65.)*(.38+grain);
          surface*=mix(vec3(1.),vec3(.32,.49,.62),shade.g);
          surface*=mix(vec3(1.),vec3(.11,.16,.23),smoothstep(.03,.62,shade.r));
          float haze=smoothstep(380.,6780.,distance(floorPosition,cameraPosition));
          gl_FragColor=vec4(mix(surface,sky,sqrt(haze)),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  floor.name = 'Worldspire / salt flat';
  floor.material.addEventListener('dispose', () => shades.dispose());
  return floor;
}
