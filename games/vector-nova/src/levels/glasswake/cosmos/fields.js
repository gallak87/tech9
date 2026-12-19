import * as T from 'three';
import { createLcgRandom } from '../../../environment/random.js';

// A periodic field shared by stellar dust, the weather deck and outflow.
// RG holds adjacent Z samples for 3D lookups; B and A are independent seeds.
export function createFlowField() {
  const rand = createLcgRandom(81719);
  const data = new Uint8Array(256 * 256 * 4);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4;
      data[i] = rand() * 256;
      data[(((y - 59) & 255) * 256 + ((x - 31) & 255)) * 4 + 1] = data[i];
      data[i + 2] = rand() * 256;
      data[i + 3] = rand() * 256;
    }
  const field = new T.DataTexture(data, 256, 256);
  field.name = 'Glasswake / gas, ions and dust';
  field.wrapS = field.wrapT = T.RepeatWrapping;
  field.minFilter = field.magFilter = T.LinearFilter;
  field.needsUpdate = true;
  return field;
}

// Radii are in units of planetary radius. R = optical depth, G = ice fraction.
// Wide clear divisions break up the two belts, with narrow shepherded rings
// beyond them and a much fainter skirt whose edge the comet actually crosses.
const belts = [
  [1.084, 1.154, 0.13, 0.23],
  [1.163, 1.169, 0.25, 0.46],
  [1.18, 1.236, 0.33, 0.43],
  [1.24, 1.28, 0.57, 0.68],
  [1.282, 1.299, 0.42, 0.36],
  [1.301, 1.443, 0.83, 0.67],
  [1.445, 1.511, 0.98, 0.84],
  [1.511, 1.522, 0.9, 0.49],
  [1.523, 1.542, 1, 0.98],
  [1.555, 1.561, 0.33, 0.75],
  [1.575, 1.581, 0.18, 0.42],
  [1.601, 1.642, 0.68, 0.69],
  [1.644, 1.764, 0.49, 0.47],
  [1.777, 1.819, 0.71, 0.76],
  [1.826, 1.845, 0.4, 0.76],
  [1.863, 1.868, 0.64, 0.97],
  [1.901, 1.905, 0.51, 0.8],
  [1.94, 2.334, 0.055, 0.82],
];

export function createRingField() {
  const rand = createLcgRandom(75977);
  const size = 4096;
  const data = new Uint8Array(size * 2);
  const byte = (v) => Math.max(0, Math.min(255, v * 255));
  let groove = 0;
  for (let i = 0; i < size; i++) {
    const r = 1 + ((i + 0.5) / size) * 1.4;
    const band = belts.find(([a, b]) => r >= a && r < b);
    if (!band) continue;
    if (rand() < 0.1) groove = rand() ** 3;
    const fine = rand() + 0.5 * Math.sin(534 * r) + 0.6 * Math.sin(138 * r);
    data[i * 2] = byte(band[2] * (0.86 + 0.17 * fine - groove * 0.48));
    data[i * 2 + 1] = byte(band[3] + 0.1 * fine);
  }
  const field = new T.DataTexture(data, size, 1, T.RGFormat);
  field.name = 'Glasswake / optical depth and ice by orbital radius';
  field.generateMipmaps = true;
  field.minFilter = T.LinearMipmapLinearFilter;
  field.magFilter = T.LinearFilter;
  field.needsUpdate = true;
  return field;
}

export function createStarField(uniforms) {
  const rand = createLcgRandom(98663);
  const count = 15500;
  const coords = new Float32Array(count * 3);
  const radiances = new Float32Array(count * 3);
  const normal = uniforms.galactic.value;
  const east = new T.Vector3(normal.z, 0, -normal.x).normalize();
  const north = new T.Vector3().crossVectors(east, normal);
  const p = new T.Vector3();
  for (let i = 0; i < count; i++) {
    const longitude = rand() * 2 * Math.PI;
    const latitude =
      i < 7000 ? rand() * 2 - 1 : (rand() + rand() + rand() - 1.5) * 0.18;
    const scale = Math.sqrt(1 - latitude * latitude);
    p.copy(normal).multiplyScalar(latitude);
    p.addScaledVector(east, Math.cos(longitude) * scale);
    p.addScaledVector(north, Math.sin(longitude) * scale);
    p.toArray(coords, 3 * i);
    const luminance = (i < 7000 ? 0.24 : 0.09) + 1.5 * rand() ** 15;
    const warmth = rand();
    radiances.set(
      [
        luminance * (0.6 + 0.75 * warmth),
        luminance * 0.92,
        luminance * (1.51 - 0.87 * warmth),
      ],
      3 * i,
    );
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(coords, 3));
  geometry.setAttribute('color', new T.BufferAttribute(radiances, 3));
  const material = new T.ShaderMaterial({
    name: 'Glasswake / stars occulted by the copper giant',
    uniforms,
    vertexColors: true,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    vertexShader: `
      uniform vec3 planet, pole;
      uniform float radius;
      uniform sampler2D rings;
      varying vec3 tint;
      void main() {
        vec3 center = (planet - cameraPosition) / radius;
        vec3 gap = cross(position,center);
        float visible = dot(center,position) > 0. ? smoothstep(1.,1.025,dot(gap,gap)) : 1.;
        float incidence=dot(position,pole);
        if(abs(incidence)>.001) {
          float t=dot(center,pole)/incidence;
          float r=length(t*position-center);
          if(t>0. && r>1. && r<2.4)
            visible *= 1.-textureLod(rings,vec2((r-1.)/1.4,.5),2.).r;
        }
        tint = color*visible;
        vec4 clip = projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position = clip.xyww;
        gl_PointSize = 2.9 + 1.65*color.g;
      }
    `,
    fragmentShader: `
      varying vec3 tint;
      void main() {
        vec2 p = gl_PointCoord - .5;
        gl_FragColor = vec4(tint, .60*exp(-22.*dot(p,p)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const field = new T.Points(geometry, material);
  field.name = 'Glasswake / galactic clusters';
  field.userData.reflectionExclude = true;
  field.renderOrder = -999;
  field.frustumCulled = false;
  return field;
}
