import * as T from 'three';
import {
  cabinet,
  V,
  brass,
  bronze,
  gold,
  black,
  red,
  honey,
  pearl,
  velvet,
  midnight,
  rose,
} from './cabinet.js';

function suitShape(i) {
  const s = new T.Shape();
  if (i === 1) {
    s.moveTo(0, -1);
    s.bezierCurveTo(-0.1, -0.71, -1.02, -0.18, -0.98, 0.41);
    s.bezierCurveTo(-0.91, 1.13, -0.23, 1.1, 0, 0.7);
    s.bezierCurveTo(0.23, 1.1, 0.91, 1.13, 0.98, 0.41);
    s.bezierCurveTo(1.02, -0.18, 0.1, -0.71, 0, -1);
  } else if (i === 2) {
    s.moveTo(0, 1.15);
    s.lineTo(0.78, 0);
    s.lineTo(0, -1.15);
    s.lineTo(-0.78, 0);
  } else {
    s.moveTo(-0.39, -1);
    s.quadraticCurveTo(-0.13, -0.92, -0.11, -0.42);
    if (i === 0) {
      s.bezierCurveTo(-0.6, -0.87, -1.25, -0.28, -0.71, 0.31);
      s.lineTo(0, 1.14);
      s.lineTo(0.71, 0.31);
      s.bezierCurveTo(1.25, -0.28, 0.6, -0.87, 0.11, -0.42);
    } else {
      s.bezierCurveTo(-0.94, -1.17, -1.44, 0.45, -0.39, 0.33);
      s.bezierCurveTo(-0.87, 1.42, 0.87, 1.42, 0.39, 0.33);
      s.bezierCurveTo(1.44, 0.45, 0.94, -1.17, 0.11, -0.42);
    }
    s.quadraticCurveTo(0.13, -0.92, 0.39, -1);
  }
  s.closePath();
  return s;
}

export function crest(c, i, x, y, z, r) {
  const shape = suitShape(i);
  for (const [offset, scale, m] of [
    [0, 1.08, brass],
    [-0.19, 1, i === 0 || i === 3 ? honey : rose],
    [-0.36, 0.86, i === 2 || i === 1 ? red : black],
  ]) {
    const b = r * scale;
    c.fit(
      m,
      new T.ExtrudeGeometry(shape, {
        depth: 0.22,
        curveSegments: 6,
        bevelEnabled: false,
      })
        .scale(b, b, 1)
        .translate(x, y, z + offset),
    );
  }
}

function shell(c, x, y, z, r) {
  for (let i = -5; i <= 5; i++) {
    const a = i * 0.25;
    const length = r * (1 - 0.011 * i * i);
    const dx = Math.sin(a),
      dy = Math.cos(a);
    c.line(
      brass,
      x + dx * 0.22,
      y + dy * 0.22,
      x + dx * length,
      y + dy * length,
      z,
      0.15,
      0.14 * length,
    );
    c.line(
      i % 2 ? honey : pearl,
      x + dx * r * 0.24,
      y + dy * r * 0.24,
      x + dx * length * 0.965,
      y + dy * length * 0.965,
      z - 0.45,
      0.06,
      0.077 * length,
    );
  }
  c.fit(gold, new T.SphereGeometry(r * 0.135, 12, 7).translate(x, y, z - 0.43));
}

export function arch() {
  const c = cabinet();
  const path = [[-24, -4, -1, 0]];
  for (const sign of [-1, 1]) {
    for (let i = 0; i <= 10; i++) {
      const a = ((sign < 0 ? i : 10 - i) * Math.PI) / 20;
      const u = sign * Math.cos(a),
        v = Math.sin(a);
      path.push([sign * 16 + u * 8, 14 + v * 8, u, v]);
    }
  }
  path.push([24, -4, 1, 0]);
  c.mould(path, [
    [0, 3],
    [0, -2.9, velvet],
    [0.24, -3.21, gold],
    [0.58, -3.28, brass],
    [0.7, -3.11, bronze],
    [1.65, -3.11],
    [1.79, -3.34, brass],
    [1.95, -3.36, gold],
    [2.13, -3.12, bronze],
    [3.12, -3.12],
    [3.25, -3.35, brass],
    [3.46, -3.4, gold],
    [3.77, -2.85, brass],
    [6.32, -2.85, velvet],
    [6.51, -3.2, brass],
    [6.86, -3.2, honey],
    [7.16, -2.75, brass],
    [7.16, 3, black],
    [0, 3, velvet],
  ]);
  shell(c, 0, 21.56, -3.94, 7);
  for (const side of [-1, 1]) {
    const x = side * 30;
    c.panel(black, x, 11, 0, 6.4, 31, 5.4);
    for (let i = -2; i <= 2; i++) {
      const u = x + i * 0.75;
      c.line(i % 2 ? bronze : gold, u, -3, u, 22, -3, 0.41);
    }
    for (const h of [-2, 3, 19, 21, 23]) {
      c.panel(brass, x, h, -0.7, 6.45, 0.78, 6.7);
      c.panel(gold, x, h + 0.5, -0.8, 6.6, 0.22, 6.85);
    }
    shell(c, x, 19.6, -4.3, 6);
  }
  return c.assemble('Grand Marquee / scalloped brass arch');
}

// A wall bay faces down the road in local coordinates. Rotate its face
// in towards the player when wrapping it around the casino corners.
export function bay(i) {
  const c = cabinet();
  c.panel(i % 2 ? midnight : velvet, 0, 11, 1, 18.22, 30, 2);
  c.panel(black, 0, 1, -0.3, 18.31, 8, 1);
  for (const y of [2.4, 4.8, 20.2, 24.7]) {
    c.panel(gold, 0, y, -0.84, 18.2, 0.48, 0.92);
    c.panel(y > 5 ? honey : bronze, 0, y + 0.4, -1, 18.2, 0.23, 0.83);
  }
  const ogive = [];
  for (let j = 0; j <= 18; j++) {
    const a = (j * Math.PI) / 18;
    ogive.push([
      -6.8 * Math.cos(a),
      14 + 7.8 * Math.sin(a),
      -Math.cos(a),
      Math.sin(a),
    ]);
  }
  ogive.unshift([-6.8, 4, -1, 0]);
  ogive.push([6.8, 4, 1, 0]);
  c.mould(ogive, [
    [0, 0],
    [0, -1.32, bronze],
    [0.22, -1.55, gold],
    [0.45, -1.5, honey],
    [0.93, -0.62, brass],
    [1.3, 0, bronze],
  ]);
  crest(c, i, 0, 12.85, -0.95, 5.27);
  for (const x of [-8.56, 8.56]) {
    c.line(gold, x, -3, x, 25, -0.72, 0.68);
    for (const y of [7, 16.7]) {
      c.line(brass, x, y, x, y + 4.1, -1.51, 0.58);
      c.line(pearl, x, y + 0.69, x, y + 3.51, -1.86, 0.37);
      c.line(gold, x, y - 0.82, x, y, -1.51, 0.18, 0.71);
      c.line(gold, x, y + 4.1, x, y + 4.91, -1.51, 0.71, 0.18);
    }
  }
  return c.assemble('Grand Marquee / neon suit gallery ' + i);
}

export function arcade() {
  const c = cabinet();
  for (const sign of [-1, 1]) {
    const x = sign * 25;
    c.panel(black, x, 10.5, 0, 3.4, 29.2, 3.7);
    for (const i of [-1, 0, 1]) {
      c.line(i === 0 ? pearl : brass, x + i, -4, x + i, 24, -1.81, 0.46);
    }
    for (const y of [1.3, 4.4, 17, 19]) {
      c.panel(brass, x, y, 0, 4.5, 1.1, 4.55);
      c.panel(honey, x, y - 0.5, 0, 4.61, 0.29, 4.69);
    }
    c.rod(gold, V(x, 16, 0), V(x * 0.53, 25, 0), 1.42, 0.51);
    shell(c, x, 18.7, -2.74, 6.68);
  }
  c.panel(velvet, 0, 26, 0, 54, 4.1, 3.95);
  for (const y of [24, 27.95]) {
    c.panel(brass, 0, y, 0, 54, 0.74, 4.68);
    c.panel(honey, 0, y, 0, 54, 0.25, 4.78);
  }
  return c.assemble('Pavilion / champagne colonnade');
}
