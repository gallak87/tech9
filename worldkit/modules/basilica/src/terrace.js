import * as T from 'three';

// Cluster roots are real surface points, so the hanging mantle follows
// chipped shelves and overhangs even on nonuniformly scaled islands.
export function createHangingGarden(rock, { radiusX, radiusZ, depth }) {
  const positions = [],
    colors = [],
    indices = [];
  let seed = 751;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const p = rock.attributes.position;
  const count = rock.index?.count ?? p.count;
  const v = new T.Vector3(),
    a = new T.Vector3(),
    b = new T.Vector3();
  const read = (t, i) =>
    t.fromBufferAttribute(p, rock.index ? rock.index.getX(i) : i);
  const tone = new T.Color();
  function vertex(x, y, z, lum) {
    positions.push(x, y, z);
    colors.push(tone.r * lum, tone.g * lum, tone.b * lum);
  }
  function spray(x, y, z, r, height, azimuth, tint) {
    tone.set(tint);
    const dx = Math.cos(azimuth),
      dz = Math.sin(azimuth);
    const base = positions.length / 3;
    for (let i = 0; i <= 4; i++) {
      const t = i / 4,
        w = r * (0.15 + Math.sin((t + 0.21) * 2.6) * (0.42 + 0.63 * random()));
      const h = y - t * height,
        offset = Math.sin(t * 2.7) * r * 0.6;
      for (const side of [-1, 1])
        vertex(
          x + dx * w * side + dz * offset,
          h + random() * r * 0.44,
          z + dz * w * side - dx * offset,
          (1.21 - t * 0.84) * (0.64 + random() * 0.7),
        );
      if (i < 4) {
        const j = base + 2 * i;
        indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
      }
    }
  }
  // Prefer horizontal ledges, with a second population on the broken flanks.
  const budget = Math.round((radiusX + radiusZ) * 0.48);
  for (let i = 0, planted = 0; i < count && planted < budget; i++) {
    const index = 3 * Math.floor(random() * (count / 3));
    read(v, index);
    read(a, index + 1);
    read(b, index + 2);
    v.add(a)
      .add(b)
      .multiplyScalar(1 / 3);
    if (v.y < -0.5 * depth || Math.hypot(v.x / radiusX, v.z / radiusZ) < 0.69)
      continue;
    if (v.y < -10 && random() < 0.89) continue;
    const yaw = Math.atan2(v.z, v.x);
    const size = 1.26 + random() * 2.06;
    for (let j = 0; j < 6; j++) {
      const t = yaw + j * 2.39;
      spray(
        v.x + Math.cos(t) * size * 0.39,
        v.y + size * (0.44 + random() * 0.67),
        v.z + Math.sin(t) * size * 0.39,
        size * (0.65 + random() * 0.57),
        size * (j === 0 ? 2.4 + random() * 1.3 : 1.18 + random() * 1.84),
        t,
        [0x495726, 0x718031, 0x34492e, 0x6c7429, 0x7e7131, 0x4b5c27][j],
      );
    }
    planted++;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
export function createHangingGardenMaterial() {
  const m = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.92,
  });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 drape;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n drape=position;',
      );
    shader.fragmentShader =
      'varying vec3 drape;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      float resolved=1.-smoothstep(.12,.73,length(fwidth(drape)));
      vec3 leaf=fract(floor(drape*2.5)*vec3(.151,.164,.103));
      leaf+=dot(leaf,leaf.zxy+33.61);
      float spot=fract((leaf.x+leaf.y)*leaf.z);
      if(spot<resolved*.23)discard;
      diffuseColor.rgb*=1.+(spot-.5)*resolved;
      totalEmissiveRadiance+=diffuseColor.rgb*.127;`,
      );
  };
  return m;
}
