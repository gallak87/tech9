import * as T from 'three';
import {
  createFoliageSprayGeometry,
  mergeParts,
  randomSource,
} from './geometry.js';
import { transformFoliageWindGeometry } from '../../weather/src/foliage-geometry.js';

// A rib grows out of the stem, then sweeps across the actual bank before
// disappearing below its surface. Share vertices between ribs and hollows.
function buttress(position, height, ground, random) {
  const lobes = 5 + Math.floor(random() * 2);
  const count = 4 * lobes;
  const spin = random() * Math.PI * 2;
  const lean = (random() - 0.5) * 0.8;
  const radii = Array.from({ length: lobes }, () => 0.72 + random() * 0.58);
  const angles = Array.from({ length: lobes }, () => random() * 0.3 - 0.15);
  const positions = [],
    colors = [],
    uv = [],
    indices = [];
  // Duplicate only the texture seam so bark wraps without a stretched strip.
  for (let i = 0; i <= count; i++) {
    const k = Math.floor((i % count) / 4),
      blend = (i % 4) / 4;
    const reach = radii[k];
    const azimuth =
      spin +
      ((i % count) / count +
        T.MathUtils.lerp(angles[k], angles[(k + 1) % lobes], blend) / lobes) *
        Math.PI *
        2;
    const ridge = [1, 0.22, 0, 0.28][i % 4];
    const rib = ridge * reach;
    for (const [ring, [radius, rise]] of [
      [0.024, 0.175 + rib * 0.041],
      [0.055 + rib * 0.021, 0.075 + rib * 0.046],
      [0.077 + rib * 0.047, 0.025 + rib * 0.032],
      [0.088 + rib * 0.09, 0.004 + rib * 0.009],
      [0.097 + rib * 0.113, -0.023],
    ].entries()) {
      const a = azimuth + lean * ring * 0.17;
      const x = position.x + Math.cos(a) * radius * height;
      const z = position.z + Math.sin(a) * radius * height;
      const soil = ground(x, z);
      const y =
        ring === 0
          ? position.y + rise * height
          : T.MathUtils.lerp(position.y, soil, Math.min(1, ring * 0.38)) +
            rise * height;
      positions.push(x, y, z);
      const light = (0.56 + 0.46 * ridge) * [0.98, 1, 0.91, 0.68, 0.39][ring];
      colors.push(
        light * (1 - ring * 0.065),
        light,
        light * (1 - ring * 0.038),
      );
      uv.push((i / count) * height * 0.049, height * (rise - radius) * 0.086);
      if (ring > 0 && i < count) {
        const j = i * 5 + ring,
          n = (i + 1) * 5 + ring;
        indices.push(j - 1, n - 1, j, j, n - 1, n);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const normal = geometry.attributes.normal;
  for (let i = 0; i < 5; i++) {
    const n = count * 5 + i;
    const average = new T.Vector3()
      .fromBufferAttribute(normal, i)
      .add(new T.Vector3().fromBufferAttribute(normal, n))
      .normalize();
    normal.setXYZ(i, average.x, average.y, average.z);
    normal.setXYZ(n, average.x, average.y, average.z);
  }
  geometry.computeBoundingSphere();
  return geometry;
}

/** A sloping bed of slate and two detached splinters. The bottom perimeter
 * is closed and planar so the caller can bury every foot on uneven terrain. */
export function createSlateGeometry(seed = 0, detail = 'high') {
  const random = randomSource(seed);
  const positions = [],
    colors = [],
    indices = [];
  const tilt = 0.09 + 0.095 * random();
  function slab(cx, cz, width, depth, height, sides) {
    const start = positions.length / 3;
    const rim = Array.from({ length: sides }, (_, i) => {
      const a = ((i + 0.36 * random()) * Math.PI * 2) / sides;
      const u = Math.cos(a),
        v = Math.sin(a);
      const r = (0.76 + 0.23 * random()) / Math.hypot(u * u, v * v) ** 0.5;
      return {
        x: width * u * r,
        z: depth * v * r,
        chip: random(),
        lichen: random(),
      };
    });
    // Bedrock, an undercut flake, exposed cheek and a worn, mossy crown.
    const layers = [
      [1.13, 0, 0.24],
      [1.01, 0.48, 0.56],
      [0.91, 0.56, 0.32],
      [0.99, 0.62, 0.85],
      [0.88, 0.93, 0.89],
      [0.74, 1, 0.92],
    ];
    for (const [j, [scale, lift, tone]] of layers.entries()) {
      for (const [i, p] of rim.entries()) {
        const fracture = p.chip * 0.15;
        const spread = scale - fracture * lift + 0.055 * random();
        const x = cx + p.x * spread - width * lift * 0.16;
        const z = cz + p.z * spread;
        const y = lift
          ? height * lift - (x * tilt + z * 0.1 + fracture * height) * lift
          : -3.6;
        const moss =
          T.MathUtils.smoothstep(lift, 0.68, 1) * (0.34 + 0.66 * p.lichen);
        const tint = tone * (0.72 + 0.28 * p.chip);
        positions.push(x, y, z);
        colors.push(
          tint * (1 - moss * 0.43),
          tint * (1 + moss * 0.08),
          tint * (1 - moss * 0.64),
        );
        if (j > 0) {
          const k = start + (j - 1) * sides + i,
            n = start + (j - 1) * sides + ((i + 1) % sides);
          indices.push(k, k + sides, n, n, k + sides, n + sides);
        }
      }
    }
    const top = start + (layers.length - 1) * sides;
    const base = positions.length / 3;
    positions.push(
      cx,
      -3.6,
      cz,
      cx - width * 0.16,
      height - cx * tilt - cz * 0.1,
      cz,
    );
    colors.push(0.12, 0.12, 0.12, 0.37, 0.69, 0.32);
    for (let i = 0; i < sides; i++) {
      const n = (i + 1) % sides;
      indices.push(base, start + i, start + n, base + 1, top + n, top + i);
    }
  }
  slab(
    0,
    0,
    7 + random(),
    4.8 + random(),
    4.9 + random(),
    detail === 'high' ? 12 : 8,
  );
  slab(4.6, 2.1, 4.8, 3.8, 3.8 + random(), detail === 'high' ? 8 : 6);
  slab(-3.4, -3.8, 3.4, 3.1, 1.5 + random(), detail === 'high' ? 7 : 5);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function groundFronds(random) {
  const fans = [];
  for (let i = 0; i < 9; i++) {
    const size = 8 + random() * 7;
    const fan = createFoliageSprayGeometry({
      length: size,
      width: size * (0.68 + 0.24 * random()),
      bend: size * 0.23,
      tint: [
        0.78 + random() * 0.51,
        1.04 + random() * 0.44,
        0.61 + random() * 0.4,
      ],
      wind: true,
      phase: i * 0.91,
    });
    const rotation = new T.Matrix4().makeRotationFromEuler(
      new T.Euler(
        -(0.22 + i * 0.102),
        i * 2.4 + random() * 0.25,
        random() * 0.55 - 0.27,
        'YXZ',
      ),
    );
    fan.applyMatrix4(rotation);
    transformFoliageWindGeometry(fan, rotation);
    fans.push(fan);
  }
  return mergeParts(fans);
}

/** Returned geometries belong to the caller. Trees supply a world-space
 * base and full height in metres; the consumer owns placement and clearance. */
export function createForestUnderstory({ seed = 165 } = {}) {
  const random = randomSource(seed);
  return {
    createButtress: ({ position, height }, surfaceHeight) =>
      buttress(position, height, surfaceHeight, random),
    createFronds: () => groundFronds(random),
  };
}

export function createForestBankMaterial({ waterLevel = 0 } = {}) {
  const material = new T.MeshStandardMaterial({
    name: 'Living Forest / moss banks and submerged slate',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.93,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.bankWaterLevel = { value: waterLevel };
    shader.vertexShader =
      `varying vec3 bankP,bankN;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      bankP=(modelMatrix*vec4(transformed,1.)).xyz;
      bankN=mat3(modelMatrix)*normal;`,
      );
    shader.fragmentShader =
      `
      varying vec3 bankP,bankN;
      uniform float bankWaterLevel;
      float bankHash(vec2 p){
        vec3 v=fract(p.xyx*vec3(.1031,.103,.0973));
        v+=dot(v,v.yzx+33.33);
        return fract((v.x+v.y)*v.z);
      }
      float bankNoise(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(bankHash(i),bankHash(i+vec2(1.,0.)),f.x),
                   mix(bankHash(i+vec2(0.,1.)),bankHash(i+1.),f.x),f.y);
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 bed=bankP.xz+bankP.y*vec2(.28,-.31);
      float soil=bankNoise(bed*.022);
      float damp=bankNoise(bed*.093+soil*4.);
      float aggregate=bankNoise(bed*.38+damp*2.);
      float footprint=length(fwidth(bankP));
      float grit=mix(bankNoise(bed*1.34),.5,smoothstep(.28,1.6,footprint));
      float steep=1.-smoothstep(.57,.9,normalize(bankN).y);
      float shore=1.-smoothstep(.4,12.,bankP.y-bankWaterLevel+aggregate*2.);
      float moss=smoothstep(.41,.73,.44*soil+.38*damp+.18*aggregate);
      float shelf=bankP.y*.24+bed.x*.049+.17*aggregate+.43*damp;
      float seam=abs(fract(shelf)-.5);
      float crack=1.-smoothstep(.012,.042+min(.27,fwidth(shelf)),seam);
      vec3 humus=diffuseColor.rgb*vec3(.84,.58,.43);
      vec3 growth=diffuseColor.rgb*vec3(1.25,1.21,.73);
      vec3 cover=mix(humus,growth,moss);
      vec3 slate=diffuseColor.rgb*vec3(.67,.78,.89)*(1.-.52*crack);
      diffuseColor.rgb=mix(cover,slate,clamp(.79*steep+shore*.7,0.,1.));
      diffuseColor.rgb*=(.5+.47*aggregate+.35*grit+.18*damp)*(1.-.39*shore);
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(.9-.17*damp-.3*shore-.11*steep,.32,.97);
    `,
        );
  };
  material.customProgramCacheKey = () => 'living-forest-bank-v3';
  return material;
}
