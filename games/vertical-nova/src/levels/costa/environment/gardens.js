import * as T from 'three';
import { seededRandom } from '../../../track/geometry.js';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';
import { batch } from '../batch.js';
import { terraces } from './terraces.js';
import { canopyDetail } from './detail.js';
import { townLots } from './town/lots.js';

function leaves(grain) {
  const mat = new T.MeshStandardMaterial({ roughness: 0.89 });
  return appendShaderPatch(mat, '/costa-gardens', (shader) => {
    shader.uniforms.grain = { value: grain };
    shader.vertexShader =
      'varying vec3 stem;varying float crown;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        `
    #include <begin_vertex>
    stem=(instanceMatrix*vec4(position,1.)).xyz;
    crown=position.y;`,
      );
    shader.fragmentShader =
      'varying vec3 stem;varying float crown; uniform sampler2D grain;\n' +
      replaceShader(
        shader.fragmentShader,
        '#include <color_fragment>',
        `
    #include <color_fragment>
    vec2 p=stem.xz+stem.y*vec2(.54,1.12);
    vec4 g=texture2D(grain,p*.065);
    vec4 n=texture2D(grain,p*.31);
    float fleck=g.g*.44+g.b*.24+n.g*.23+n.b*.09;
    diffuseColor.rgb*=(.45+.54*smoothstep(-.65,.64,crown))*(.36+1.31*smoothstep(.32,.71,fleck)+.48*(n.a-.5));
    float petals=smoothstep(.1,.35,diffuseColor.r-diffuseColor.g);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.038,.084,.007),petals*(1.-smoothstep(.34,.5,n.g)));
    diffuseColor.rgb+=mix(vec3(.096,.079,.014),vec3(.42,.12,.19),petals)*smoothstep(.53,.73,fleck);
    diffuseColor.rgb*=.81+smoothstep(.31,.82,n.b)*.6;
  `,
      );
  });
}

// Plant above the true cut, leaving the tilted camera, both wings and
// the whole aerial corridor open. Keep the taller silhouettes in clumps.
export function gardens(group, track, land, grain, masonry) {
  const rand = seededRandom(123871),
    lots = townLots(track, land);
  const mat = leaves(grain);
  const rock = new T.MeshStandardMaterial({
    roughness: 0.93,
    flatShading: true,
  });
  appendShaderPatch(rock, '/costa-boulders', (shader) => {
    shader.uniforms.grain = { value: grain };
    shader.vertexShader =
      'varying vec3 stone;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        '#include <begin_vertex>\nstone=(instanceMatrix*vec4(position,1.)).xyz;',
      );
    shader.fragmentShader =
      'varying vec3 stone;uniform sampler2D grain;\n' +
      replaceShader(
        shader.fragmentShader,
        '#include <color_fragment>',
        `
    #include <color_fragment>
    vec2 p=stone.xz+stone.y*vec2(.14,1.35);
    vec4 micro=texture2D(grain,p*.033),vein=texture2D(grain,p*.082);
    float strata=smoothstep(.38,.61,dot(micro.rgb,vec3(.41,.33,.26))+.33*(vein.g-.5));
    diffuseColor.rgb*=(.42+strata*.56+vein.b*.36)*(.58+.42*smoothstep(-.5,4.,stone.y));
   `,
      );
  });
  const trunk = new T.MeshStandardMaterial({ roughness: 0.94 });
  const bush = new T.IcosahedronGeometry(1, 0);
  bush.computeVertexNormals();
  const stone = new T.DodecahedronGeometry(1, 0);
  const bole = new T.CylinderGeometry(0.53, 1, 1, 5);
  const quill = new T.LatheGeometry(
    [
      [0.26, -1],
      [0.91, -0.59],
      [0.97, -0.1],
      [0.65, 0.59],
      [0, 1],
    ].map((p) => new T.Vector2(...p)),
    6,
  );
  const pos = quill.attributes.position;
  for (let i = 0; i < pos.count; i++)
    pos.setY(i, pos.getY(i) + Math.sin((i % 30) * 17.39) * 0.073);
  quill.computeVertexNormals();
  const districts = new Map();
  const road = [];
  for (let s = 0; s < track.length; s += 14)
    road.push(track.sample(s).position);
  function outsideLanes(row, detailScale = 1) {
    return {
      at(center, rotation, w, h, d, paint) {
        // Include the rotated bounds and the outer leaves that appear near the camera.
        const radius = Math.max(w, h, d) * detailScale + track.width / 2 + 2;
        for (const f of road)
          if (center.distanceToSquared(f) < radius * radius) return;
        row.at(center, rotation, w, h, d, paint);
      },
      finish: row.finish,
    };
  }
  function grove(z) {
    const k = Math.floor((z + 730) / 640);
    if (!districts.has(k))
      districts.set(k, {
        pom: outsideLanes(
          batch(group, bush, mat, 'Lemon trees and bougainvillea'),
          1.21,
        ),
        spear: batch(group, quill, mat, 'Italian cypresses'),
        stem: batch(group, bole, trunk, 'Stone pine / trunk'),
        shelf: outsideLanes(batch(group, stone, rock, 'Fractured limestone')),
      });
    return districts.get(k);
  }
  const r = new T.Quaternion(),
    p = new T.Vector3(),
    e = new T.Euler();
  const green = [0x344f1c, 0x465f24, 0x5c7324, 0x375d22, 0x44652b, 0x647524];
  const pick = (palette) => palette[Math.floor(rand() * palette.length)];
  const flowers = [0xc70c54, 0xf31774, 0xed3598, 0xa31186, 0xf1a52e];
  function plant(x, z, kind, h) {
    const y = land.heightAt(x, z);
    if (y < 4 || (Math.abs(x - 533) < 62 && Math.abs(z - 1693) < 61)) return;
    if (x < 0 && z > -300 && z < 100 && kind === 'spire') return;
    const reach = kind === 'pine' ? h * 0.51 : h * 0.17;
    for (const a of road)
      if (
        Math.abs(a.z - z) < 47 &&
        Math.abs(a.x - x) < 47 &&
        (a.z - z) ** 2 + (a.x - x) ** 2 < (29 + reach) ** 2
      )
        return;
    for (const b of lots) {
      const u = x - b.x,
        v = z - b.z;
      if (
        Math.abs(u) < 72 &&
        Math.abs(v) < 72 &&
        Math.abs(b.cs * u - b.sn * v) < b.width * 0.5 + reach * 0.64 + 6.1 &&
        Math.abs(b.sn * u + b.cs * v) < b.depth * 0.5 + reach * 0.64 + 8.1
      )
        return;
    }
    const { spear, pom, stem } = grove(z);
    const a = rand() * 6.28;
    r.setFromEuler(e.set(0.025, a, 0.036));
    if (kind === 'spire') {
      const w = h * (0.078 + rand() * 0.054);
      spear.at(
        p.set(x, y + h * 0.32, z),
        r,
        w,
        h * 0.68,
        w,
        pick([0x173823, 0x30451e, 0x273d14, 0x224422]),
      );
    } else if (kind === 'pine') {
      stem.at(
        p.set(x, y + h * 0.18, z),
        r,
        h * 0.049,
        h * 1.16,
        h * 0.049,
        0x624433,
      );
      const paint = pick(green);
      for (let i = 0; i < 5; i++) {
        const alpha = a + i * 1.57,
          d = i === 4 ? 0 : h * 0.216;
        pom.at(
          p.set(
            x + d * Math.cos(alpha),
            y + h * (i === 4 ? 0.91 : 0.75 + rand() * 0.11),
            z + d * Math.sin(alpha),
          ),
          r,
          h * 0.31,
          h * (0.13 + 0.095 * rand()),
          h * 0.29,
          i % 3 ? paint : pick(green),
        );
      }
    } else {
      const flower = rand() < 0.15;
      const tint = pick(flower ? flowers : green);
      pom.at(p.set(x, y + 1.3, z), r, h, h * 0.76, h * 0.93, pick(green));
      if (flower)
        for (let i = 0; i < 3; i++)
          pom.at(
            p.set(
              x + Math.cos(a + i * 2) * h * 0.49,
              y + 1.2 + h * 0.45,
              z + Math.sin(a + i * 2) * h * 0.51,
            ),
            r,
            h * 0.55,
            h * 0.56,
            h * 0.53,
            tint,
          );
    }
  }
  for (let i = 0; i < 1110; i++) {
    const z = rand() * 5090 - 741,
      x = land.shore(z) + rand() ** 1.48 * 1220;
    const kind = rand() < 0.48 ? 'spire' : 'pine';
    for (let j = 0, n = 1 + rand() * 3; j < n; j++)
      plant(x + rand() * 39, z + rand() * 29, kind, 14 + rand() * 25);
  }
  for (let s = 0; s < track.length; s += 10) {
    const { position, tangent } = track.sample(s);
    for (const side of [-1, 1]) {
      const d = side * (34 + rand() * 7);
      const x = position.x + d * tangent.z,
        z = position.z - d * tangent.x;
      if (rand() < 0.63) plant(x, z, 'shrub', 4 + rand() * 5);
      if (rand() < 0.43)
        plant(x, z, rand() > 0.31 ? 'spire' : 'pine', 23 + rand() * 19);
    }
  }
  terraces(group, land, lots, masonry, (x, y, z, index, seed) => {
    const { pom, spear } = grove(z);
    const h = 1 + rand() * 1.41;
    r.setFromEuler(e.set(0.045, rand() * 2, 0.026));
    pom.at(p.set(x, y, z), r, h * 1.51, h, h * 1.38, pick(green));
    if ((seed + index) % 4 === 0) {
      const height = 3 + rand() * 5.5;
      spear.at(
        p.set(x + 0.7, y + height * 0.81, z - 0.3),
        r,
        1.33,
        height,
        1.49,
        0x263f16,
      );
    } else if ((seed + index) % 3 === 0) {
      for (let i = -1; i <= 1; i++)
        pom.at(
          p.set(x + 1.52 * i, y - h * 0.22, z + 0.4),
          r,
          h,
          h * (i ? 1.37 : 2.9),
          h * 1.5,
          pick(flowers),
        );
    }
  });
  // Use the same survey heights as the coast triangles. Overlap clusters
  // with the bank at their foot rather than lining up a string of rocks.
  for (let z = -700; z < 4580; z += 5 + rand() * 6) {
    const x = land.shore(z);
    const { shelf, pom } = grove(z);
    const w = 3 + rand() ** 1.6 * 21;
    r.setFromEuler(e.set(0.09, rand() * 4, rand() * 0.44));
    shelf.at(
      p.set(x + 4, 0.1, z),
      r,
      w * 0.72,
      w * 1.39,
      w,
      pick([0x999286, 0xb7b1a3, 0x877f74, 0xcfbfaa]),
    );
    if (rand() < 0.78) {
      const sx = x + 19 + rand() * 12,
        y = land.heightAt(sx, z);
      shelf.at(p.set(sx - 6, y - 7, z), r, w * 0.84, w * 1.26, w, 0xb4a392);
      pom.at(p.set(sx, y + 1, z), r, w * 0.7, w * 0.42, w * 0.86, pick(green));
    }
  }
  // Roughen exposed road cuts in the upper towns without clipping the shoulder.
  for (let s = 0; s < track.length; s += 11) {
    const { position: p0, tangent } = track.sample(s);
    for (const d of [-1, 1]) {
      const delta = (42 + rand() * 25) * d,
        x = p0.x + tangent.z * delta,
        z = p0.z - tangent.x * delta;
      const y = land.heightAt(x, z);
      if (
        y < p0.y - 24 ||
        y < 20 ||
        lots.some(
          (l) =>
            Math.abs(x - l.x) < l.width * 0.6 &&
            Math.abs(z - l.z) < l.depth * 0.6,
        )
      )
        continue;
      const { pom, shelf } = grove(z);
      r.setFromEuler(e.set(0.03, rand() * 3, 0.24));
      const w = 6 + rand() * 8;
      shelf.at(p.set(x, y - w * 0.65, z), r, w, w * 1.97, w * 1.12, 0xb0a792);
      for (let i = 0; i < 4; i++)
        pom.at(
          p.set(x - 4 + rand() * 12, y + rand() * 5, z + rand() * 8),
          r,
          w * 0.49,
          w * 0.53,
          w * 0.84,
          i === 1 && rand() < 0.14 ? pick(flowers) : pick(green),
        );
    }
  }
  const crowns = [],
    chunks = [];
  for (const district of districts.values())
    for (const row of Object.values(district)) {
      const mesh = row.finish();
      if (!mesh) continue;
      if (row === district.pom) crowns.push(mesh);
      mesh.computeBoundingBox();
      chunks.push(mesh);
    }
  const updateLeaves = canopyDetail(group, crowns, mat);
  return (eye) => {
    for (const mesh of chunks) {
      const d = mesh.boundingBox.distanceToPoint(eye);
      mesh.visible = d < 2550;
      mesh.castShadow = d < 345;
    }
    updateLeaves(eye);
  };
}
