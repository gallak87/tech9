import { GOLD, LACQUER, STONE, TEMPLE } from './village-material.js';

const shu = 0xb22b14,
  kaki = 0xe5501c,
  ink = 0x231f26,
  copper = 0xdb963e;
const sides = [-1, 1];

export function torii(b, site) {
  const { box, lathe, lintel, lantern } = b;
  const { post, width, base } = site;
  b.place(site);
  for (const [i, s] of sides.entries()) {
    const x = s * post;
    box(x, base[i], 0, 4.8, -base[i] + 0.9, 4.8, 0x655950, STONE);
    box(x, 0.9, 0, 5.1, 0.45, 5.1, 0x958271, STONE);
    lathe(
      x,
      1.35,
      0,
      [
        [0, 1.91],
        [0.7, 1.61],
        [4.15, 1.52],
      ],
      16,
      ink,
    );
    lathe(
      x,
      5.5,
      0,
      [
        [0, 1.44],
        [16.55, 1.29],
      ],
      16,
      kaki,
      LACQUER,
    );
    for (const [h, r] of [
      [5.27, 1.57],
      [16.55, 1.47],
      [18.72, 1.45],
      [20.9, 1.69],
    ])
      lathe(
        x,
        h,
        0,
        [
          [0, r],
          [0.24, r],
        ],
        16,
        copper,
        GOLD,
      );
    box(x, 21, 0, 3.6, 0.81, 3.44, shu, LACQUER);
    box(x, 21.68, 0, 4.37, 0.45, 3.62, ink);
    box(s * (post + 4), 16.8, 0, 0.56, 2.05, 1.43, ink);
    box(s * (post - 3.45), 13.9, 0, 0.14, 3.2, 0.14, ink);
    lantern(s * (post - 3.45), 11.21, 0, 1.03);
  }
  box(0, 17, 0, width - 7, 1.55, 1.36, shu, LACQUER);
  box(0, 18.55, 0, 2.65, 2.77, 1.03, kaki, LACQUER);
  box(0, 17.95, 0, 2.31, 3.17, 1.49, copper, GOLD);
  box(0, 18.11, 0, 2.05, 2.89, 1.58, ink);
  for (const s of sides) {
    for (let j = -1; j <= 1; j++)
      box(
        j * 0.46,
        19.25 - Math.abs(j) * 0.22,
        s * 0.812,
        0.31,
        0.87,
        0.08,
        copper,
        GOLD,
      );
  }
  const span = width / 2;
  lintel(span, 21, 1.78, 2.94, 2.36, kaki, LACQUER);
  lintel(span, 22.78, 0.31, 3.33, 2.36, copper, GOLD);
  lintel(span, 23.09, 1.03, 3.85, 2.36, ink, LACQUER);
}

export const tiers = Array.from({ length: 5 }, (_, i) => {
  const span = 64 - 5 * i;
  return { y: 18 * i, span, wall: span * 0.55, rise: i === 4 ? 20 : 13.7 };
});

function gallery(b, site, tier) {
  const { box, lantern } = b;
  const { y, wall } = tier;
  const edge = wall / 2,
    rail = edge + 2.67;
  b.place(site);
  box(0, y, 0, wall + 5.9, 0.95, wall + 5.9, shu, LACQUER);
  box(0, y + 0.95, 0, wall, 9.8, wall, 0x692218, TEMPLE, 8);
  box(0, y + 9.55, 0, wall + 3.3, 1.1, wall + 3.3, shu, LACQUER);
  box(0, y + 10.65, 0, wall + 5.6, 0.61, wall + 5.6, ink);
  box(0, y + 10.87, 0, wall + 5.71, 0.21, wall + 5.71, copper, GOLD);
  box(0, y + 11.26, 0, wall, 7.14, wall, 0x5d2c1d);
  // Separate outer walkways and supporting brackets from the paper screens.
  for (let i = 0; i < 4; i++) {
    b.place(site, (i * Math.PI) / 2);
    box(0, y + 2.62, rail, rail * 2, 0.31, 0.37, kaki, LACQUER);
    box(0, y + 1.45, rail, rail * 2, 0.22, 0.23, kaki, LACQUER);
    box(0, y + 9.09, edge + 2.4, wall + 5, 0.57, 1.1, kaki, LACQUER);
    for (let k = -4; k < 4; k++) {
      const x = (k * edge) / 4;
      box(x, y + 0.94, edge, 0.69, 8.61, 0.72, shu, LACQUER);
      b.closeUp(() => {
        box((k * rail) / 4, y + 0.94, rail, 0.33, 2.14, 0.33, shu, LACQUER);
        box(x, y + 8.49, edge + 1.1, 1.15, 0.64, 2.97, shu, LACQUER);
        box(x, y + 8.53, edge + 2.64, 0.88, 0.45, 0.15, copper, GOLD);
        if (k % 2 === 0) lantern(x, y + 6.48, edge + 2.01, 0.76);
      });
    }
  }
}

export function temple(b, site) {
  const { box, lathe } = b;
  b.place(site);
  box(
    0,
    site.bottom - site.y,
    0,
    76,
    site.y - site.bottom - 1.02,
    76,
    0x71695f,
    STONE,
  );
  box(0, -1.02, 0, 78, 1.02, 78, 0xa89378, STONE);
  for (let i = 0; i < 4; i++) {
    b.place(site, (i * Math.PI) / 2);
    for (const s of sides) {
      box(s * 23.5, 0, 37.4, 27.9, 0.67, 0.95, 0x958575, STONE);
      box(s * 23.5, 2.33, 37.4, 27.9, 0.54, 0.71, shu, LACQUER);
      for (let n = 0; n < 5; n++) {
        const x = s * (9.4 + 5.6 * n);
        box(x, 0, 37.4, 0.7, 3.28, 0.7, shu, LACQUER);
        box(x, 3.28, 37.4, 0.73, 0.41, 0.73, copper, GOLD);
      }
      b.lantern(s * 9.4, 3.89, 37.4, 0.82);
    }
    for (let j = 0; j < 12; j++)
      box(0, -6, 39.4 + j * 0.8, 18.6, 6 - j * 0.45, 0.8, 0x958575, STONE);
  }
  for (const tier of tiers) {
    gallery(b, site, tier);
    b.place(site);
    b.roof(tier.y + 12, tier.span, tier.span, tier.rise, 4.5, kaki, true);
  }
  // Nine increasingly narrow copper rings crown the central mast.
  const tip = tiers.at(-1),
    h = tip.y + 12 + tip.rise;
  lathe(
    0,
    h,
    0,
    [
      [0, 3.8],
      [2.8, 2.3],
      [4.8, 0.85],
      [21, 0.57],
      [25, 0.17],
    ],
    16,
    ink,
  );
  for (let i = 0; i < 9; i++) {
    const r = 3.89 - i * 0.23;
    lathe(
      0,
      h + 4.8 + 1.62 * i,
      0,
      [
        [0, 0.67],
        [0.3, r],
        [0.8, r],
        [1.1, 0.6],
      ],
      16,
      copper,
      GOLD,
    );
  }
  lathe(
    0,
    h + 20,
    0,
    [
      [0, 0.5],
      [2, 1.8],
      [3.1, 1.49],
      [5.3, 0.43],
      [9, 0.02],
    ],
    16,
    copper,
    GOLD,
  );
}
