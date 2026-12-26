import * as T from 'three';
import {
  BRASS,
  NEON,
  ROOM,
  MARQUEE,
  LOBBY,
  SKYLINE,
  LANTERN,
} from './facade.js';
import { starburst, pip } from './signs.js';

const light = (hex, value = 1) => new T.Color(hex).multiplyScalar(value);
const gold = light('#ca833e');
const brass = light('#ffbf80');
const cream = light('#ecc695');
const ivory = light('#f9dcc4');
const red = light('#8c1235');
const body = light('#654447');
const dark = light('#372940');
const warm = light('#ffd48a', 2.9);
const glow = light('#ffb968', 2.15);
const hot = light('#ffe7bf', 3.6);
const neon = [
  light('#ff2692', 4.4),
  light('#ffc14a', 2.5),
  light('#ff2840', 3.6),
  light('#4cd7ff', 1.9),
  light('#ffd596', 2.9),
];
const finishes = [cream, body, red, dark, ivory];

// At night each terrace reads as dark glazing between separate ledges.
// The crown of the ledge, its lit underside and the lamp band are independent.
function eaves(b, x, z, w, d, r, y, lamp = warm, bow = 0, steps = 2) {
  b.cornice(x, z, w + 2, d + 2, r, y - 1.8, 2.32, brass, BRASS, bow, steps);
  b.cornice(x, z, w + 3.1, d + 3.1, r, y - 0.74, 1, lamp, MARQUEE, bow, steps);
}

function lobby(b, w, d, h, lamp, stone = cream) {
  const r = Math.min(12, d * 0.22);
  b.tier(0, 0, w - 3, d - 3, r, -2, h - 2, stone, LOBBY, 0, 3, dark);
  b.cornice(0, 0, w, d, r, h - 5, 3.6, red, BRASS, 0, 3);
  b.cornice(0, 0, w + 2, d + 2, r, h - 4.5, 0.65, lamp, NEON);
  eaves(b, 0, 0, w, d, r, h, warm, 0, 3);
  // The recessed drive under the porte-cochère and its two bronze piers.
  const entranceWidth = w * 0.52;
  b.cornice(0, d * 0.5, entranceWidth, 15, 6, h * 0.52, 2, gold);
  b.cornice(
    0,
    d * 0.5,
    entranceWidth + 0.72,
    15.72,
    6,
    h * 0.52 + 0.65,
    0.77,
    hot,
    MARQUEE,
  );
  for (const side of [-1, 1]) {
    b.tier(
      side * entranceWidth * 0.39,
      d * 0.5 + 4.6,
      2.4,
      2.4,
      0.98,
      -1,
      h * 0.52 + 1,
      brass,
      BRASS,
    );
  }
}

// A glazed cylindrical rooftop supper club with a ridged lantern cap.
function lantern(b, x, z, size, y, h, lamp, steps = 4) {
  const r = size * 0.485;
  b.tier(x, z, size, size, r, y, h, body, ROOM, 0, steps, dark);
  b.cornice(
    x,
    z,
    size + 1,
    size + 1,
    r,
    y + h * 0.21,
    1.05,
    lamp,
    NEON,
    0,
    steps,
  );
  b.tier(
    x,
    z,
    size * 1.12,
    size * 1.12,
    r * 1.1,
    y + h - 4,
    5.8,
    warm,
    LANTERN,
    0,
    steps,
    dark,
  );
  b.cornice(
    x,
    z,
    size * 1.22,
    size * 1.22,
    r * 1.2,
    y + h + 1.6,
    1.65,
    brass,
    BRASS,
    0,
    steps,
  );
  b.tier(
    x,
    z,
    size * 0.78,
    size * 0.78,
    r * 0.78,
    y + h + 2.84,
    3.16,
    gold,
    BRASS,
    0,
    steps,
  );
}

// The opening hotel's central pylon, staircase wings and poolside arcade.
// Stepping each wing in two directions keeps the distant silhouette legible
// through the proscenium on entry and above the banking on exit.
export function starHotel(b) {
  lobby(b, 309, 108, 33, neon[0], ivory);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const w = 114 - i * 12;
      const x = (39 + w * 0.5) * side;
      const z = 3 - i * 2.4;
      const d = 91 - i * 5.9;
      const height = 32 + i * 13.8;
      b.tier(
        x,
        z,
        w,
        d,
        Math.min(19, w * 0.43),
        height,
        14,
        cream,
        ROOM,
        0,
        6,
        dark,
      );
      eaves(b, x, z, w, d, Math.min(19, w * 0.43), height + 13.8, hot, 0, 5);
    }
    b.tier(side * 47, 4, 16, 85, 5, 32, 111, gold, BRASS);
    b.tier(side * 47, 46, 10, 9, 3, 33, 110, cream);
    b.tier(side * 47, 50, 5, 3, 1, 35, 107, warm, LANTERN);
    b.cornice(side * 47, 44, 17, 17, 4, 133, 1.2, hot, MARQUEE);
    lantern(b, side * 47, 40, 15, 140, 7, neon[0]);
  }
  b.tier(0, 0, 87, 91, 12, 32, 122, dark, ROOM, 0, 5, body);
  b.tier(0, 43, 71, 8, 2, 35, 119, red, ROOM);
  // Fluted light pylons and a set-back casino crown.
  for (let i = -3; i <= 3; i++) {
    const x = i * 11;
    const h = 151 - Math.abs(i) * 3;
    b.tier(x, 47, 4.2, 6, 1.4, 35, h - 35, brass, BRASS);
    b.tier(x, 50, 2.1, 1.5, 0.5, 37, h - 38, neon[0], NEON);
    b.tier(x, -45, 2.1, 3, 0.6, 38, h - 38, neon[0], NEON);
  }
  eaves(b, 0, 0, 88, 94, 12, 154, warm, 0, 5);
  b.tier(0, 0, 67, 75, 10, 154, 13, gold, ROOM, 0, 4);
  b.cornice(0, 0, 69, 77, 11, 165, 1.5, neon[0], NEON, 0, 4);
  b.tier(0, 0, 45, 60, 8, 167, 6, brass, BRASS);
  lantern(b, 0, 0, 36, 173, 8, warm, 5);
  starburst(b, 0, 103, 57, 52, neon[0]);
}

// A bowed curtain wall with rounded full-height corner bays and projecting
// parapets. Each setback is occupied with windows and a terrace of its own.
export function crescent(b, w, d, h, seed) {
  const lamp = neon[seed % 5];
  const stone = finishes[seed % 5];
  const base = Math.min(33, h * 0.3);
  lobby(b, w, d, base, lamp);
  const count = seed % 2 ? 4 : 3;
  const step = (h - base) / count;
  for (let i = 0; i < count; i++) {
    const width = w * (0.9 - 0.1 * i);
    const depth = d * (0.65 - 0.062 * i);
    const bow = depth * 0.27;
    const sx = w * ((seed % 3) - 1) * i * 0.043;
    const y = base + step * i;
    const r = Math.min(13, depth * 0.4);
    b.tier(sx, -d * 0.08, width, depth, r, y, step, stone, ROOM, bow, 4, dark);
    eaves(
      b,
      sx,
      -d * 0.08,
      width,
      depth,
      r,
      y + step,
      i === count - 1 ? lamp : warm,
      bow,
      4,
    );
    if (step > 30)
      b.cornice(
        sx,
        -d * 0.08,
        width + 1.28,
        depth + 1.28,
        r,
        y + step * 0.5,
        0.77,
        brass,
        BRASS,
        bow,
        3,
      );
  }
  const side = seed % 2 ? -1 : 1;
  const x = side * w * 0.21;
  b.tier(
    x,
    d * 0.21,
    d * 0.36,
    d * 0.36,
    d * 0.161,
    base,
    h - base,
    body,
    ROOM,
    0,
    5,
  );
  b.tier(x, d * 0.385, 5, 2, 0.6, base, h - base, brass, BRASS);
  b.tier(x, d * 0.395, 2.4, 1, 0.4, base + 4, h - base - 8, lamp, LANTERN);
  lantern(b, x, d * 0.21, d * 0.34, h - 1, 13, lamp);
  if (w > 128) {
    b.tier(-x, d * 0.27, 21, 9, 4, base, h * 0.42, red, BRASS);
    pip(b, -x, h * 0.37 + base - 9, d * 0.325, 8, seed % 3, lamp);
  }
}

// Vertical strips, paired wings and an illuminated slot around a stepped
// entrance clock tower. Facets project beyond the side wings in both views.
export function palace(b, w, d, h, seed) {
  const lamp = neon[seed % 5];
  const glass = finishes[(seed + 1) % 5];
  const base = Math.min(39, h * 0.24);
  lobby(b, w, d, base, lamp);
  for (const side of [-1, 1]) {
    const x = side * w * 0.286;
    const y = h * (side === 1 && seed % 2 ? 0.9 : 0.78);
    b.tier(
      x,
      0,
      w * 0.346,
      d * 0.67,
      6,
      base,
      y - base,
      glass,
      ROOM,
      0,
      2,
      dark,
    );
    eaves(b, x, 0, w * 0.346, d * 0.67, 6, y, hot);
    b.tier(
      x,
      -d * 0.04,
      w * 0.29,
      d * 0.51,
      5,
      y,
      h * 0.11,
      body,
      ROOM,
      0,
      2,
      dark,
    );
    b.cornice(
      x,
      -d * 0.04,
      w * 0.299,
      d * 0.52,
      5,
      y + h * 0.11 - 1.7,
      1.6,
      lamp,
      NEON,
    );
    for (const face of [-1, 1]) {
      b.tier(
        side * w * 0.419,
        face * d * 0.335,
        5.6,
        4,
        1.2,
        base,
        y - base,
        cream,
      );
      b.tier(
        side * w * 0.419,
        face * (d * 0.335 + 2),
        2,
        1,
        0,
        base + 3,
        y - base - 6,
        warm,
        LANTERN,
      );
    }
  }
  b.tier(0, 0, w * 0.29, d * 0.83, 6, base, h - base, red, ROOM, 0, 2, dark);
  b.tier(0, d * 0.407, w * 0.186, 6, 2, base, h - base + 7, body, BRASS);
  b.tier(0, 0, w * 0.215, d * 0.66, 3, h, 8, cream);
  b.tier(0, 0, w * 0.171, d * 0.52, 3, h + 8, 6, glow, LANTERN, 0, 2, dark);
  for (const side of [-1, 1]) {
    b.tier(
      side * w * 0.115,
      d * 0.416,
      2.4,
      5,
      0.6,
      base,
      h - base,
      lamp,
      NEON,
    );
    b.tier(
      side * w * 0.115,
      -d * 0.416,
      1.7,
      5,
      0.6,
      base,
      h - base,
      lamp,
      NEON,
    );
    b.tier(
      side * w * 0.057,
      d * 0.4 + 3,
      1.2,
      2,
      0,
      base,
      h * 0.42,
      lamp,
      LANTERN,
    );
  }
  pip(b, 0, h * 0.78, d * 0.407 + 4, w * 0.077, seed % 3, lamp);
  b.cornice(0, 0, w * 0.19, d * 0.54, 4, h + 13.9, 0.85, brass, BRASS);
}

// A tall circular tower set against a lower podium. Ribbon balconies wrap
// the cylinder while elevator fins remain legible from each approach.
export function drum(b, w, d, h, seed) {
  const size = Math.min(w, d) * 0.72;
  const lamp = neon[seed % 5];
  const base = h * 0.18;
  lobby(b, w, d, base, lamp, body);
  const rows = Math.max(4, Math.floor((h - base) / 23));
  b.tier(
    0,
    0,
    size,
    size,
    size * 0.482,
    base,
    h - base,
    finishes[seed % 5],
    ROOM,
    0,
    7,
    dark,
  );
  for (let i = 1; i <= rows; i++)
    b.cornice(
      0,
      0,
      size + 4,
      size + 4,
      (size + 4) * 0.48,
      base + ((h - base) * i) / rows - 1.3,
      1.32,
      i === rows ? lamp : glow,
      NEON,
      0,
      6,
    );
  for (const side of [-1, 1]) {
    b.tier(side * size * 0.43, 0, 12, 17, 4, base, h - base + 4, brass, BRASS);
    b.tier(
      side * (size * 0.43 + 6),
      0,
      1.5,
      6,
      0,
      base + 2,
      h - base,
      lamp,
      LANTERN,
    );
  }
  lantern(b, 0, 0, size * 0.6, h, 13, lamp, 7);
  if (w > 126) {
    const x = size * 0.28;
    b.tier(x, 0, 2, 2, 0, h + 8, size * 0.63, brass, BRASS);
    starburst(b, x, h + size * 0.47, 2, size * 0.37, lamp);
  }
}

// Lower street-front hotels with a lit canopy, glazing between limestone
// pylons and small projecting neon emblems on some corner bays.
export function cabaret(b, w, d, h, seed) {
  const lamp = neon[seed % 5];
  const base = Math.min(17, h * 0.47);
  b.tier(0, 0, w, d, 5, -1, base + 1, finishes[seed % 5], LOBBY, 0, 2, dark);
  b.cornice(0, 0, w + 4, d + 4, 6, base - 1.2, 1.32, hot, MARQUEE);
  b.tier(0, -2, w * 0.89, d * 0.69, 4, base, h - base, body, ROOM, 0, 2, dark);
  b.cornice(0, -2, w * 0.9, d * 0.7, 4, h - 0.85, 1, lamp, NEON);
  const sx = (seed % 2 ? 0.284 : -0.284) * w;
  b.tier(
    sx,
    d * 0.293,
    10,
    10,
    2,
    base * 0.53,
    h - base * 0.53 + 8,
    brass,
    BRASS,
  );
  b.tier(
    sx,
    d * 0.293 + 5,
    7,
    2,
    0,
    base * 0.6,
    h - base * 0.6 + 7,
    lamp,
    LANTERN,
  );
  if (seed % 3 === 1) pip(b, sx, h + 2, d * 0.293 + 6.3, 5, seed % 3, lamp);
  b.tier(-sx * 0.28, -3, w * 0.33, d * 0.31, 1, h, 5, body);
}

// At a distance the contour of a resort, its crown and the changing window
// pattern carry the image. Preserve those silhouettes without the lower arcade.
export function skyline(b, w, d, h, seed) {
  const steps = seed % 3 === 0 ? 1 : 0;
  const r = steps ? d * 0.27 : 0;
  const finish = seed % 4 === 1 ? sapphire : finishes[seed % 5];
  const base = Math.min(13, h * 0.24);
  b.tier(0, 0, w + 3, d + 3, r, -1, base + 1, dark, LOBBY, 0, steps, dark);
  b.tier(0, 0, w + 4, d + 4, r, base - 1.2, 1.25, gold, BRASS, 0, steps, dark);
  b.tier(0, 0, w, d, r, base, h - base, finish, SKYLINE, 0, steps, dark);
  b.cornice(
    0,
    0,
    w + 1,
    d + 1,
    r,
    h - 4,
    1.65,
    seed % 3 ? glow : neon[seed % 5],
    NEON,
    0,
    steps,
  );
  const offset = seed % 2 ? w * 0.072 : -w * 0.072;
  b.tier(
    offset,
    0,
    w * 0.72,
    d * 0.7,
    r * 0.5,
    h,
    5 + h * 0.083,
    body,
    SKYLINE,
    0,
    steps,
    dark,
  );
  if (seed % 5 === 0 && h > 74) {
    const y = h + 5 + h * 0.083;
    b.tier(offset, 0, w * 0.53, d * 0.49, 0, y, 9, finish, SKYLINE, 0, 1, dark);
    b.tier(offset, 0, w * 0.34, d * 0.33, 0, y + 9, 4, glow, LANTERN);
    b.tier(offset, 0, 1.4, 1.4, 0, y + 13, 19, neon[seed % 5], NEON);
  } else if (seed % 4 === 1) {
    b.tier(
      -offset,
      0,
      w * 0.24,
      d * 0.56,
      0,
      h + 4 + h * 0.083,
      6,
      glow,
      LANTERN,
      0,
      1,
      body,
    );
    b.tier(-w * 0.32, d * 0.5, 2.4, 2.4, 0, 3, h - 6, neon[seed % 5], NEON);
  }
}

// The far end of the Strip trades the round supper clubs for cut glass,
// tapering fins and the high vertical marquees of the theatre district.
const ice = light('#55efff', 2.46);
const pearl = light('#d6dfff', 3.14);
const fuchsia = light('#ff1c9b', 3.68);
const iris = light('#933fff', 2.74);
const indigo = light('#202364');
const sapphire = light('#13467b');

function jewel(b, x, y, z, r) {
  const tip = new T.Vector3(x, y + 1.77 * r, z);
  const point = new T.Vector3(x, y - 1.25 * r, z);
  const waist = (i) =>
    new T.Vector3(
      x + r * Math.cos((Math.PI * i) / 4),
      y,
      z + r * Math.sin((Math.PI * i) / 4),
    );
  for (let i = 0; i < 8; i++) {
    const a = waist(i),
      c = waist(i + 1);
    b.facet(tip, c, a, [ice, iris, pearl, sapphire][i % 4], NEON);
    b.facet(point, a, c, [indigo, iris, ice, fuchsia][i % 4], NEON);
  }
}

function needle(b, x, y, z, size, lamp) {
  for (let i = 0; i < 3; i++) {
    const w = size * (1 - i * 0.29);
    b.tier(x, z, w, w, w * 0.39, y + size * 0.26 * i, size * 0.27, gold, BRASS);
    b.tier(
      x,
      z,
      w + 0.26,
      w + 0.26,
      w * 0.39,
      y + size * (0.26 * i + 0.17),
      size * 0.064,
      lamp,
      NEON,
    );
  }
  b.tier(
    x,
    z,
    size * 0.11,
    size * 0.11,
    0.42,
    y + size * 0.76,
    size * 1.78,
    pearl,
    NEON,
  );
  jewel(b, x, y + size * 2.58, z, size * 0.23);
}

// Central glass lift with setbacks above the ballroom, two ranks of
// stepped fins and a jewel cradled between the arms above the roofline.
export function tiara(b, w, d, h, seed) {
  const sideLamp = seed % 2 ? ice : fuchsia;
  const middle = seed % 2 ? fuchsia : ice;
  const deck = h * 0.15;
  lobby(b, w, d, deck, sideLamp, indigo);
  const crest = h * 0.84;
  b.tier(
    0,
    -d * 0.08,
    w * 0.34,
    d * 0.72,
    8,
    deck,
    crest - deck,
    sapphire,
    ROOM,
    0,
    2,
    indigo,
  );
  b.tier(
    0,
    d * 0.3,
    w * 0.21,
    d * 0.25,
    5,
    deck,
    crest - deck - 4,
    indigo,
    ROOM,
  );
  for (const side of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const x = side * w * (0.185 + j * 0.084);
      const y = h * (0.91 - j * 0.126);
      const depth = d * (0.73 - 0.086 * j);
      b.tier(
        x,
        0,
        w * 0.109,
        depth,
        4,
        deck,
        y - deck,
        j % 2 ? indigo : sapphire,
        ROOM,
      );
      eaves(b, x, 0, w * 0.109, depth, 4, y, j % 2 ? middle : sideLamp);
      b.tier(x, depth * 0.49, 4, 4, 1, deck, y - deck + 2, brass, BRASS);
      b.tier(
        x,
        depth * 0.49 + 2,
        2.42,
        2,
        0.8,
        deck + 2,
        y - deck,
        sideLamp,
        NEON,
      );
      if (j < 2) needle(b, x, y, 0, w * 0.067 - j * 4, sideLamp);
    }
    for (let i = 0; i < 3; i++) {
      const x = side * w * (0.094 - i * 0.028);
      const bottom = deck + 5 + i * 10;
      const y = crest + 19 - i * 13;
      b.tier(x, d * 0.424, 4.1, 4, 0.9, bottom, y - bottom, brass, BRASS);
      b.tier(
        x,
        d * 0.424 + 2.08,
        2.12,
        1.2,
        0,
        bottom + 2,
        y - bottom - 1,
        middle,
        NEON,
      );
    }
  }
  eaves(b, 0, -d * 0.08, w * 0.33, d * 0.72, 6, crest, pearl);
  b.tier(0, 0, w * 0.22, d * 0.47, 3, crest, 9, brass, BRASS);
  b.tier(0, 0, w * 0.17, d * 0.36, 3, crest + 9, 7, sideLamp, LANTERN);
  jewel(b, 0, crest + 12 + w * 0.145, 0, w * 0.132);
  pip(b, 0, h * 0.53, d * 0.461, w * 0.102, 2, pearl);
}

// A flared observation lounge hanging above a dark shaft, with a lower
// horseshoe of suites and cockpit-height strips of dancing blue light.
export function observatory(b, w, d, h) {
  const size = Math.min(w, d);
  const base = 32;
  lobby(b, w, d, base, iris, sapphire);
  const cylinder = (width, y, height, color, kind) =>
    b.tier(
      0,
      0,
      width,
      width,
      width * 0.493,
      y,
      height,
      color,
      kind,
      0,
      6,
      indigo,
    );
  for (let i = 0; i < 3; i++) {
    const width = (0.86 - 0.12 * i) * size;
    cylinder(width, base + i * 22, 22, i % 2 ? sapphire : indigo, ROOM);
    eaves(
      b,
      0,
      0,
      width,
      width,
      width * 0.488,
      base + (i + 1) * 22,
      i === 1 ? ice : fuchsia,
      0,
      5,
    );
  }
  cylinder(size * 0.41, 98, h - 101, indigo, ROOM);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const x = Math.cos(a) * size * 0.205,
      z = Math.sin(a) * size * 0.205;
    b.tier(x, z, 2.21, 2.21, 0.8, 98, h - 100, i % 3 ? iris : ice, NEON);
  }
  for (let i = 0; i < 4; i++) {
    const width = (0.55 + i * 0.112) * size;
    cylinder(width, h - 9 + i * 4, 4.02, brass, BRASS);
    cylinder(width + 0.7, h - 7 + i * 4, 1.8, i % 2 ? fuchsia : pearl, NEON);
  }
  cylinder(size * 0.82, h + 7, 14, sapphire, ROOM);
  cylinder(size * 0.85, h + 21, 3, ice, LANTERN);
  eaves(
    b,
    0,
    0,
    size * 0.875,
    size * 0.875,
    size * 0.426,
    h + 25,
    fuchsia,
    0,
    6,
  );
  cylinder(size * 0.6, h + 25, 7, sapphire, ROOM);
  cylinder(size * 0.53, h + 32, 3, iris, NEON);
  needle(b, 0, h + 35, 0, size * 0.26, ice);
}

// The street and the lobby meet at several shallow marble steps. The
// raised forecourt is wider at the entrance under the porte-cochère.
export function forecourt(b, w, d, form) {
  const radius = form === cabaret ? 6 : 13;
  b.tier(0, 0, w + 7, d + 7, radius + 2, 0, 0.78, dark, BRASS, 0, 2, dark);
  b.tier(0, 0, w + 5, d + 5, radius + 1, 0.78, 0.52, gold, BRASS, 0, 2, body);
  if (form === cabaret) return;
  const door = w * 0.61;
  b.tier(0, d * 0.5, door + 7, 17, 7, 0.012, 0.54, dark, BRASS, 0, 3, body);
  b.tier(0, d * 0.5, door, 15, 6, 0.55, 1, brass, BRASS, 0, 3, dark);
  for (const side of [-1, 1]) {
    const x = side * w * 0.393;
    b.tier(x, d * 0.5, w * 0.156, 11, 4, 0.05, 1.95, brass, BRASS, 0, 2, dark);
    b.tier(x, d * 0.5, w * 0.148, 10, 4, 1.99, 2.71, light('#274d31'));
    b.tier(x, d * 0.5 + 5.2, w * 0.116, 0.64, 0, 1.1, 0.78, warm, MARQUEE);
  }
}

// Cut-glass lanterns alternate with the palms in the second water garden.
export function gardenLight(b) {
  b.tier(0, 0, 15, 10, 4, 0, 1.9, gold, BRASS, 0, 2, dark);
  b.tier(0, 0, 13, 8, 3, 1.8, 0.92, iris, NEON);
  for (let i = -1; i <= 1; i++) {
    const height = i === 0 ? 29 : 17;
    const x = i * 4.28;
    b.tier(x, 0, 3.12, 3.12, 1, 2.7, height, indigo, BRASS);
    b.tier(x, 0, 1.3, 3.67, 0.4, 4, height - 2, i === 0 ? ice : fuchsia, NEON);
    jewel(b, x, height + 5.4, 0, i === 0 ? 2.71 : 1.94);
  }
}
