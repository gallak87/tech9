import * as T from 'three';
import {
  createCometNucleus,
  cometVariation,
} from '@worldkit/environment/comet';
import { cometSun } from '../glasswake/cosmos/index.js';
import { createGlasswakeEnvironment } from '../glasswake/environment/index.js';
import { nucleusBounds } from '../glasswake/environment/nucleus.js';

const vertical = new T.Vector3(0, 1, 0);

// The grid and the return both look along the open limb. The high side of
// the loop crosses the first split, then dives into the subsurface fault.
function fractureTerrain(track, material) {
  const geometry = createCometNucleus({
    ...nucleusBounds(track),
    sun: cometSun(),
    deposit(rock) {
      // A dark central mass and the two roots that carry the road. Leave a
      // deep break below the crest, visible through the glass between spans.
      rock(new T.Vector3(493, -188, 16), 717, 448, 804, 0.29, -0.19);
      for (let s = 0; s < track.length; s += 112) {
        const { position, tangent } = track.sample(s);
        const flank = vertical.clone().cross(tangent).normalize();
        const n = cometVariation(s + 7);
        const at = (x, y) =>
          position
            .clone()
            .addScaledVector(flank, x)
            .addScaledVector(vertical, y);
        const crest = s > 680 && s < 1460;
        const vault = s > 3000 && s < 3510;
        rock(at(0, crest ? -561 : -402), 320, 325 + 63 * n, 312, 0.19, -0.06);
        if (vault) {
          rock(at(-10, 107), 275, 293 + n * 135, 288, 0.21, -0.15);
        }
        // Tall, leaning fins on alternating sides. Offset the two lips so
        // the pack sees daylight through the split even at its narrowest.
        if (s > 420 && s < 2820) {
          const h = crest ? 538 + n * 175 : 345 + 168 * n;
          rock(at(276 + 40 * n, -83), 219, h, 227 + 62 * n, 0.41, -0.17);
          if (crest || s > 2350)
            rock(at(-264, -119), 171 + 80 * n, h * 0.89, 179, 0.28, -0.32);
        }
        if (s > 2700 && s < 3940) {
          rock(at(240, -93), 260, 495 + n * 225, 215, 0.36, -0.19);
          rock(at(-297, -131), 254, 387 + n * 209, 229, 0.15, -0.27);
        }
        if (s > 4140 && s < 4620)
          rock(at(240, -175), 187, 299 + n * 227, 184, 0.19, -0.14);
      }
      // The torn edge above the vault. Stagger the crowns against space,
      // leaving the far side of the descent open to the twin tails.
      for (const [x, z, lean, height] of [
        [251, 483, 0.32, 834],
        [539, 1135, 0.44, 894],
        [828, 232, -0.29, 741],
        [448, -515, 0.39, 763],
        [250, -971, 0.22, 509],
      ]) {
        for (let i = 0; i < 7; i++) {
          const h = height * (0.59 + 0.41 * cometVariation(x + i));
          rock(
            new T.Vector3(x + i * 47, h * 0.39 - 82, z + i * 19),
            71 + i * 7,
            h * 0.7,
            127,
            lean,
            -0.17,
          );
        }
      }
    },
    carve(clear) {
      for (let s = 0; s < track.length; s += 16) {
        const p = track.sample(s).position;
        const span = 112 + 10 * Math.sin(s / 82) + 8 * Math.cos(s / 43);
        clear(p, span, 124);
        if (s % 32 !== 0) continue;
        if (s > 2980 && s < 3520) {
          clear(p.clone().addScaledVector(vertical, 52), 119, 172);
        } else {
          const crest = s > 610 && s < 1420;
          clear(
            p.clone().addScaledVector(vertical, 276),
            crest ? 165 : 233,
            408,
          );
          if (crest) clear(p.clone().addScaledVector(vertical, -121), 94, 195);
        }
      }
    },
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Fracture / split nucleus';
  return mesh;
}

const fracture = {
  terrain: fractureTerrain,
  stations: [
    [132, -1, 11],
    [739, 1, 0],
    [1490, -1, 9],
    [2310, 1, 10],
    [3160, -1, 0],
    [3710, 1, 0],
    [4350, -1, 12],
  ],
  trails: [
    { s: 225, side: -1, height: 118, offset: 375, size: 108 },
    { s: 1760, side: -1, height: 119, offset: 398, size: 120 },
    { s: 2810, side: -1, height: 376, offset: 380, size: 91 },
    { s: 4270, side: -1, height: 121, offset: 343, size: 97 },
  ],
  vents: [
    { s: 398, side: 1, height: 640 },
    { s: 1210, side: -1, height: 927 },
    { s: 1940, side: 1, height: 730 },
    { s: 2550, side: -1, height: 763 },
    { s: 3830, side: 1, height: 849 },
    { s: 4660, side: -1, height: 579 },
  ],
  wind: {
    origin: [2050, 350, 70],
    length: 3310,
    width: 2290,
    height: 1550,
    count: 2600,
  },
  climate: {
    shelters: [[2870, 3050, 3470, 3670]],
    storms: [
      [400, 615, 820, 1090],
      [1910, 2170, 2440, 2790],
      [3670, 3830, 3950, 4230],
    ],
  },
};

export function createGlasswakeEliminatorEnvironment(context) {
  return createGlasswakeEnvironment(context, fracture);
}
