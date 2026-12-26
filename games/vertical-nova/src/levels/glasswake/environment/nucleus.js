import * as T from 'three';
import {
  createCometNucleus,
  cometVariation as variation,
} from '@worldkit/environment/comet';
import { cometSun } from '../cosmos/index.js';

const cache = new WeakMap();
const up = new T.Vector3(0, 1, 0);

// The same closed mesh supplies bridge foundations and physical faces at each jump.
function build(track) {
  const leap = (s) =>
    track.jumps.find((j) => s >= j.takeoff - 62 && s <= j.landingStart + 72);

  return createCometNucleus({
    ...nucleusBounds(track),
    sun: cometSun(),
    trim: (x, y, z) => (x < 320 && z < 260 ? y - 323 - 0.7 * x : -Infinity),
    deposit(rock) {
      for (let s = 0; s < track.length; s += 134) {
        const { position: p, tangent: t } = track.sample(s);
        const lateral = new T.Vector3().crossVectors(up, t).normalize();
        const n = variation(s + 21);
        const cave = s > 2650 && s < 3350;
        const horizon = s < 650 || s > 7700;
        const fall = s > 3680 && s < 5470;
        const open =
          leap(s) || (s > 5640 && s < 6800) || (s > 7270 && s < 7840);
        if (!open && !fall) {
          const base = p.clone().addScaledVector(up, horizon ? -601 : -465);
          rock(base, 364 + n * 120, 385 + n * 54, 485 - n * 125, 0.19, 0.05);
          if (horizon) continue;
          const side = variation(Math.floor(s / 400)) < 0.54 ? 1 : -1;
          const cliff = p
            .clone()
            .addScaledVector(lateral, side * (237 + 100 * n));
          cliff.y += cave ? 37 : -154;
          rock(
            cliff,
            224 + n * 107,
            231 + variation(s + 4) * 360,
            268,
            0.36,
            -0.14,
          );
          if (cave)
            rock(p.clone().addScaledVector(up, 82), 298, 315, 350, 0.26, -0.05);
        }
        if (s % 268 === 0 && !open && !fall) {
          const side = variation(s + 83) < 0.5 ? -1 : 1;
          const pylon = p
            .clone()
            .addScaledVector(lateral, side * (106 + 144 * n));
          pylon.y -= 130;
          rock(
            pylon,
            93 + 80 * n,
            111 + 217 * variation(s + 2),
            117,
            0.24,
            -0.26,
          );
        }
      }
      // The plunge passes the broken end of a thrust sheet. Its leaning
      // buttresses give the pilot a continuous reference through both rolls.
      rock(new T.Vector3(2100, 78, 440), 623, 341, 356, 0.39, -0.17);
      rock(new T.Vector3(1920, 353, 420), 401, 453, 251, 0.29, -0.12);
      for (let i = 0; i < 11; i++) {
        const h = 155 + variation(i + 84) * 325;
        rock(
          new T.Vector3(1510 + i * 89, 130 + h * 0.46, 480 + i * 22),
          91 + variation(i) * 88,
          h,
          168,
          0.36,
          -0.08,
        );
      }
      // Fins of the sunward ridge protrude into space to the right of the grid.
      for (let i = 0; i < 7; i++) {
        const h = 261 + variation(i + 123) * 241;
        rock(
          new T.Vector3(330 + i * 43, 253 + i * 10, -119 - i * 103),
          125,
          h,
          135,
          0.13,
          -0.09,
        );
      }
      // Delaminated crown. Thin, steeply inclined beds are still part
      // of the mass, so the forked silhouettes cast real shadows.
      for (const [x, y, z, dir] of [
        [1110, 470, -800, 1],
        [2680, 686, 340, -1],
        [2230, 690, 352, 1],
        [-605, 238, -250, 1],
        [1690, 325, -710, 1],
        [1470, 232, 570, 1],
      ]) {
        for (let i = 0; i < 9; i++) {
          const h = 119 + variation(i + x) * 323;
          rock(
            new T.Vector3(
              x + i * 58,
              y - 110 + variation(i + z) * 125,
              z + i * 15,
            ),
            54 + h * 0.11,
            h,
            113,
            dir * (0.33 + 0.14 * variation(i)),
            0.19,
          );
        }
      }
    },
    carve(clear) {
      for (let s = 0; s < track.length; s += 16) {
        const { position: p } = track.sample(s),
          j = leap(s);
        // Stock and upgraded craft can fly hundreds of metres beyond the lip.
        // Leave the receiver open until they are back on the ice.
        const sky = s < 2840 || s > 3490;
        if (s >= 2300 && s <= 3100 && s % 32 === 0) {
          const extra = 1 - T.MathUtils.smoothstep(s, 2560, 3080);
          clear(
            p.clone().addScaledVector(up, 140 * extra),
            118,
            116 + 125 * extra,
          );
        }
        const radius = 95 + 15 * Math.sin(s / 88) + 11 * Math.cos(s / 160);
        clear(p, radius);
        if (s % 48 === 0) {
          if (sky) {
            clear(p.clone().addScaledVector(up, 253), radius * 2.08, 316);
            if (s > 3600 && s < 5490) clear(p, 140, 185);
          } else {
            const d = Math.sin(s * 0.042);
            clear(
              p.clone().add(new T.Vector3(5, 46 + d * 17, d * 33)),
              104 + 12 * d,
              146 + 22 * d,
            );
          }
        }
        if (j && s % 32 === 0) {
          const f = T.MathUtils.clamp(
            (s - j.takeoff) / (j.landingStart - j.takeoff),
            0,
            1,
          );
          const u = track
            .sample(j.takeoff)
            .position.clone()
            .lerp(track.sample(j.landingStart).position, f);
          clear(
            u.clone().addScaledVector(up, 203),
            155 + 103 * Math.sin(f * Math.PI),
            492,
          );
          if (f > 0.03 && f < 0.95)
            clear(u.clone().addScaledVector(up, -316), 173, 490);
        }
      }
    },
  });
}

export function nucleusBounds(track) {
  const bounds = new T.Box3();
  for (let s = 0; s < track.length; s += 25)
    bounds.expandByPoint(track.sample(s).position);
  bounds.expandByScalar(1000);
  const route = [],
    flights = [];
  for (let s = 0; s < track.length; s += 24) {
    const p = track.sample(s).position;
    route.push(p);
    if (track.jumps.some((j) => s >= j.takeoff - 60 && s <= j.landingEnd + 60))
      flights.push(p);
  }
  return { bounds, outcrops: { path: route, columns: flights } };
}

export function getCometTerrain(
  track,
  material = new T.MeshBasicMaterial({ side: T.DoubleSide }),
) {
  if (!cache.has(track)) cache.set(track, build(track));
  const g = cache.get(track);
  const mesh = new T.Mesh(g, material);
  mesh.name = 'Glasswake / split carbon nucleus';
  return mesh;
}
