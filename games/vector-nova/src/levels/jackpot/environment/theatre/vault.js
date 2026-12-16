import * as T from 'three';
import {
  cabinet,
  V,
  turn,
  brass,
  bronze,
  black,
  gold,
  honey,
  pearl,
  rose,
  red,
  ice,
  midnight,
} from './cabinet.js';
import { crest } from './marquee.js';

// Recessed gold channels, alternating roulette keys and five stone settings.
export function portal(vault) {
  const c = cabinet(),
    light = vault ? ice : rose;
  c.halo(0, 0, 27.6, [
    [0, 2],
    [0, -2, black],
    [0.54, -2.5, gold],
    [0.94, -2.5, light],
    [1.31, -2.25, brass],
    [2.49, -2.25],
    [2.84, -2.5, brass],
    [3.07, -2.51, honey],
    [3.44, -1.7, bronze],
    [6.12, -1.65, vault ? midnight : red],
    [6.4, -2, brass],
    [6.78, -2.1, gold],
    [7.24, -1.9, brass],
    [7.24, 2, black],
    [0, 2, black],
  ]);
  for (let i = 0; i < 60; i++) {
    const a = (i * turn) / 60,
      x = Math.cos(a),
      y = Math.sin(a);
    c.panel(
      i % 2 ? brass : i % 4 ? honey : pearl,
      x * 32.3,
      y * 32.3,
      -1.83,
      2.26,
      i % 5 === 0 ? 1.61 : 0.49,
      0.52,
      a,
    );
    if (i % 12 === 0) {
      c.panel(
        black,
        x * 32.7,
        y * 32.7,
        -2.1,
        6.84,
        6.84,
        1.06,
        a + 0.25 * Math.PI,
      );
      c.panel(
        gold,
        x * 32.7,
        y * 32.7,
        -2.69,
        5.9,
        5.9,
        0.46,
        a + 0.25 * Math.PI,
      );
      c.panel(light, x * 32.7, y * 32.7, -3.04, 5, 5, 0.44, a + 0.25 * Math.PI);
    }
  }
  return c.assemble(
    vault ? 'Vault / combination dial' : 'Royal Flush / ruby dial',
  );
}

export function dialBase() {
  const c = cabinet();
  for (const side of [-1, 1]) {
    const x = side * 18;
    c.panel(bronze, x, -10.5, 0, 3.8, 11, 3.7);
    c.line(gold, x, -6, x * 1.45, -12, -0.3, 2.1);
    c.line(honey, x, -6, x * 1.45, -12, -2, 0.45);
    c.line(brass, x, -11, x * 0.69, -24, -0.3, 1.8, 3);
    c.line(black, x, -12, x, -21, -0.1, 1.9, 2.7);
  }
  return c.assemble('Royal Flush / road coupling');
}

export function card(i) {
  const c = cabinet();
  c.panel(brass, 0, 0, 0, 10, 15, 1.5);
  c.panel(pearl, 0, 0, -0.8, 9.34, 14.32, 0.26);
  c.panel(black, 0, 0, -1, 8.8, 13.8, 0.22);
  for (const side of [-1, 1]) {
    c.panel(honey, side * 3.6, -side * 5.58, -1.16, 1, 1, 0.24, 0.785);
  }
  crest(c, i, 0, 0, -1.56, 3.92);
  return c.assemble('Royal Flush / face card ' + i);
}

// A six-sided crown sits inside the circular pool. Its points alternate
// between corrugated brass fans and backlit, faceted garnet fins.
export function crown() {
  const c = cabinet();
  c.cut(black, [
    [21, 0],
    [21, 12],
    [16, 16],
    [13, 29],
    [11, 33],
    [11, 74],
    [19, 86],
    [18, 93],
    [8, 98],
    [5, 116],
    [0, 144],
  ]);
  for (const [r, y] of [
    [21, 4],
    [20, 11],
    [14, 23],
    [11, 36],
    [11, 69],
    [17, 83],
    [19, 89],
    [16, 94],
    [6.5, 109],
  ]) {
    c.cut(brass, [
      [r, y - 3],
      [r + 1.9, y - 1],
      [r + 1.9, y + 1],
      [r, y + 3],
    ]);
    c.cut(pearl, [
      [r + 2, y - 0.6],
      [r + 2, y + 0.6],
    ]);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * turn) / 12,
      h = i % 2 ? 126 : 150;
    const p = (r, y, theta = a) =>
      V(r * Math.cos(theta), y, r * Math.sin(theta));
    c.rod(brass, p(12, 14), p(20, 89), 3.2, 1.61);
    c.rod(i % 2 ? honey : rose, p(14, 14), p(21, 89), 1.8, 0.95);
    c.rod(gold, p(17, 89), p(21, h), 4.4, 0.18);
    c.rod(pearl, p(21, 93), p(21.8, h), 1.34, 0.22);
    c.rod(red, p(15, 92), p(19, h - 6, a + 0.42), 4.7, 0.61);
    c.fit(
      pearl,
      new T.OctahedronGeometry(2.55).scale(1, 2.3, 1).translate(...p(21, h)),
    );
    for (let j = -1; j <= 1; j++) {
      c.rod(gold, p(11, 37), p(18, 62, a + j * 0.19), 0.56, 1.31);
    }
  }
  c.rod(gold, V(0, 110, 0), V(0, 174, 0), 4, 1);
  c.fit(
    rose,
    new T.OctahedronGeometry(16).scale(1, 1.55, 1).translate(0, 159, 0),
  );
  c.fit(
    pearl,
    new T.OctahedronGeometry(8).scale(1, 5.2, 1).translate(0, 163, 0),
  );
  for (let i = 0; i < 8; i++) {
    const a = (i * turn) / 8;
    c.rod(
      honey,
      V(0, 163, 0),
      V(39 * Math.cos(a), 163, 39 * Math.sin(a)),
      6,
      0.25,
    );
  }
  return c.assemble('Lucky Horseshoe / illuminated crown');
}
