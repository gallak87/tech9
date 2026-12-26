import * as T from 'three';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';
import {
  createBasaltField,
  finishVolcanicKit,
} from '@worldkit/environment/volcanic';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Channel mouths face an approaching pilot. The lower strands fan out over
// broken clinker benches, always outside the pilot and chase camera envelope.
const chutes = [
  // x, z, local water table, crown, facing, width, streams
  [275, 676, -135, 164, -2.25, 74, 3],
  [-559, 1406, -284, 103, 2.06, 90, 2],
  [241, 1584, -341, 64, -1.68, 78, 4],
  [-1013, 749, -362, 112, 2.65, 102, 3],
  [-1478, 188, -265, 167, 1.28, 118, 5],
  [-1336, -617, -239, 95, 1.39, 113, 2],
  [-749, -1560, -172, 306, 0.34, 112, 3],
  [179, -79, -206, 221, -1.95, 80, 3],
];

export function addRim(group, basalt, time, rockTexture, heightAt, clearance) {
  const { column, geometry, random } = createBasaltField(1681);
  const streams = [];
  // Set back the headwalls into descending terraces around the basin,
  // on both sides of the spill canyon and below the rising furnace roll.
  for (const [cx, cz, radius, base, top] of [
    [-125, 1396, 386, -423, -87],
    [-811, 111, 576, -385, -122],
    [-811, 111, 264, -385, -185],
    [-125, 1396, 472, -414, 80],
  ]) {
    for (let i = 0; i < 150; i++) {
      const a = i * 2.4;
      const r = radius + random() * 69;
      const x = cx + Math.cos(a) * r,
        z = cz + Math.sin(a) * r;
      const w = 17 + random() * 31;
      const y =
        top + 77 * Math.sin(5 * a) + 46 * Math.sin(11 * a) + 82 * random();
      if (
        (z > 965 && x < 210 && z < 1240 && x > -307) ||
        !(y > base) ||
        !clearance.clears(x, z, 2.75 * w, 2.75 * w, y, 0, base)
      )
        continue;
      column(x, base, z, w, y - base, w, w * (random() - 0.5) * 0.44, 0.028);
    }
  }
  for (const [x, z, low, crest, yaw, width, count] of chutes) {
    const point = (u, y, v) =>
      new T.Vector3(
        x + Math.cos(yaw) * u + Math.sin(yaw) * v,
        y,
        z - Math.sin(yaw) * u + Math.cos(yaw) * v,
      );
    function stack(u, v, w, d, top, hot = 0) {
      const p = point(u, 0, v);
      const bottom = Math.min(low - 62, heightAt(p.x, p.z) - 100);
      const size = Math.max(w, d) * 2.4;
      if (
        top > bottom &&
        clearance.clears(p.x, p.z, size, size, top, 0, bottom)
      )
        column(
          p.x,
          bottom,
          p.z,
          w,
          top - bottom,
          d,
          w * (random() - 0.5) * 0.32,
          hot,
        );
    }
    for (let i = 0; i < 58; i++) {
      const u = (random() - 0.5) * width * 2;
      stack(
        u,
        -11 - random() * 51,
        12 + random() * 22,
        18 + random() * 18,
        crest - 0.54 * Math.abs(u) + Math.sin(u * 0.055) * 28 + random() * 43,
      );
    }
    for (let i = 0; i < count; i++) {
      const u = ((i - (count - 1) / 2) * width * 1.14) / count;
      const h = crest - 31 - 0.5 * Math.abs(u) - random() * 46;
      const size = (4 + random() * 6) * (i === 1 ? 1.35 : 1);
      const toe = 52 + random() * 20;
      stack(u, 0, size * 1.7, 31, h + 4, 0.18);
      for (let j = -2; j <= 2; j++) {
        const delta = j * size * 0.46;
        const path = [];
        for (let k = 0; k <= 15; k++) {
          const t = k / 15;
          path.push(
            point(
              u +
                delta * (1 + t * t * 0.9) +
                3.5 * Math.sin(8 * t + i) +
                1.7 * Math.sin(t * 21 + i + j),
              T.MathUtils.lerp(h, low, t),
              14 +
                12 * Math.min(1, t * 9) +
                (toe - 26) * t * t +
                random() * 3.5,
            ),
          );
        }
        const tube = new T.TubeGeometry(
          new T.CatmullRomCurve3(path),
          21,
          size * (j === 0 ? 0.66 : 0.25 + random() * 0.18),
          6,
          false,
        );
        streams.push(tube);
      }
      for (const side of [-1, 1]) {
        for (let k = 0; k < 12; k++) {
          const t = random();
          stack(
            u + side * (size + random() * 16),
            13 + t * t * 42,
            5 + random() * 7,
            9 + random() * 10,
            T.MathUtils.lerp(h + 12, low, t),
            0.08 + random() * 0.14,
          );
        }
      }
    }
  }
  // Overlapping, raked shelves break up the cut slopes on the low run
  // through the fault and the two shoulders of the furnace chimney.
  for (const [x, z, angle, span, crest] of [
    [-209, 727, -0.1, 143, -183],
    [64, 622, 0.12, 178, -162],
    [-357, 568, -0.94, 103, -241],
    [-723, 297, 1.21, 145, -28],
    [-1024, 214, -0.29, 106, -34],
    [-1062, 766, 1.11, 179, -42],
    [-1326, 528, 0.78, 160, 27],
    [-1449, 224, 0.18, 156, 84],
  ]) {
    const inward = Math.sign(x < -600 ? -811 - x : -75 - x);
    for (let i = 0; i < 68; i++) {
      const u = (2 * random() - 1) * span;
      const tier = i % 3;
      const v = inward * (tier * 21 + random() * 17);
      const px = x + Math.sin(angle) * u + Math.cos(angle) * v;
      const pz = z + Math.cos(angle) * u - Math.sin(angle) * v;
      const w = 8 + 12 * random();
      const y =
        crest -
        tier * 43 -
        73 * (u / span) ** 2 +
        21 * Math.sin(u * 0.076) +
        random() * 32;
      const bottom = Math.min(-412, heightAt(px, pz) - 28);
      if (
        y < bottom ||
        !clearance.clears(px, pz, 2.9 * w, 2.9 * w, y, 0, bottom)
      )
        continue;
      column(
        px,
        bottom,
        pz,
        w,
        y - bottom,
        w * 0.91,
        -inward * w * 0.24,
        0.02 + 0.075 * tier,
      );
    }
  }
  const rock = new T.Mesh(geometry(), basalt);
  rock.name = 'Cindercoil / fractured headwalls';
  rock.receiveShadow = true;
  const lava = new T.Mesh(
    mergeGeometries(streams),
    new T.MeshStandardMaterial({
      name: 'Lava / rim spillways',
      roughness: 0.75,
    }),
  );
  for (const part of streams) part.dispose();
  lava.name = 'Cindercoil / cooling tributaries';
  finishVolcanicKit(lava, time, rockTexture);
  group.add(rock, lava);
}

// Keep the shared basalt's physical metre scale and relief. Confine molten
// channels to the low caldera floor and the exposed faces of the terraces.
export function heatBasalt(material, time) {
  appendShaderPatch(material, '-cindercoil-exposed-strata-v1', (shader) => {
    shader.uniforms.ccTime = time;
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <lights_physical_fragment>',
      `
      vec3 rockP = ccWorld;
      float fault = texture2D(ccRock, rockP.xz*.0024+rockP.y*.00049).r;
      float tile = texture2D(ccRock, rockP.xz*.019+rockP.y*.003).g;
      float ccAltitude = smoothstep(-300.,150.,rockP.y);
      float scarp = rockP.y + 187.*fault + tile*11. + rockP.z*.17 - rockP.x*.08;
      float band = sin(scarp*.118)+.35*sin(scarp*.326);
      diffuseColor.rgb *= mix(vec3(.37,.44,.58),vec3(.76,.78,.86),ccAltitude)
        * (.88+.12*band);
      float chink = abs(fault-.111)+.12*abs(tile-.19);
      float heatBand = smoothstep(.8,1.32,band)*(1.-smoothstep(-165.,30.,rockP.y));
      float glow = heatBand*(1.-smoothstep(.001,.018,chink))*.32;
      float hotFloor = 1.-smoothstep(-382.,-252.,rockP.y);
      float warmed = (1.-smoothstep(-360.,-162.,rockP.y))*smoothstep(.14,.29,fault);
      totalEmissiveRadiance += vec3(.41,.038,.008)*(hotFloor*.61+warmed)*(.45+1.6*tile);
      float burn = clamp(.58+tile*1.3+.045*sin(rockP.y*.47+ccTime*1.7),0.,1.);
      totalEmissiveRadiance += vec3(2.57,.28,.019)*glow*burn;
      #include <lights_physical_fragment>`,
    );
  });
}
