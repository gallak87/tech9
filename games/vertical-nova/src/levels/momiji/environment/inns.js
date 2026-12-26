import { seededRandom } from '../../../track/geometry.js';
import { SHOJI, STONE, MOSS, LAMP } from './village-material.js';

const { sin, cos, hypot, max, min } = Math;

// Try lots in street order. A circle around the full eave projection also
// reserves a small strip of garden between irregularly oriented buildings.
export function placeInns(track, land, sites) {
  const m = track.landmarks;
  const rand = seededRandom(7319);

  function build(x, z, yaw, width, depth, hot = false) {
    const road = land.nearest(x, z);
    const radius = hypot(width, depth) * 0.5;
    if (road.distance < radius + track.width / 2 + 5) return;
    if (
      track.bells.some(
        ({ center }) => hypot(x - center.x, z - center.z) < radius + 73,
      )
    )
      return;
    if (
      sites.some(
        (p) =>
          hypot(x - p.x, z - p.z) < radius + hypot(p.width, p.depth) * 0.5 + 2,
      )
    )
      return;

    const cs = cos(yaw),
      sn = sin(yaw);
    let bottom = Infinity,
      top = -Infinity,
      front = -Infinity;
    for (const u of [-width * 0.5, 0, width * 0.5]) {
      for (const v of [-depth * 0.5, 0, depth * 0.5]) {
        const h = land.height(x + cs * u + sn * v, z - sn * u + cs * v);
        bottom = min(bottom, h);
        top = max(top, h);
        if (v >= 0) front = max(front, h);
      }
    }
    if (bottom < land.water + 1 || top - bottom > 28 || front - bottom > 20)
      return;
    const y = max(front + 1.2, top - 4);
    const near = road.distance < 84;
    const levels = 2 + Math.floor(rand() * (near ? 2 : 3));
    const pool = hot && near;
    const bodyWidth = width - 7,
      bodyDepth = depth - (pool ? 12 : 7);
    // Keep the same footprint for landscaping and collision. Some upper
    // suites step back around a lower tiled wing overlooking the springs.
    const stepped = sites.length % 3 !== 0;
    const inset = stepped ? bodyWidth * 0.33 : 0;
    const offset = (sites.length % 2 ? 1 : -1) * inset * 0.39;
    const gallery =
      y - bottom > 13 &&
      y - land.height(x + sn * depth * 0.5, z + cs * depth * 0.5) > 8;
    sites.push({
      x,
      y,
      z,
      yaw,
      width,
      depth,
      kind: 'inn',
      near,
      pool,
      gallery,
      bodyWidth,
      bodyDepth,
      height: levels * 5.1,
      offset,
      inset,
      levels,
      bottom: bottom - 4,
      beams: rand() > 0.54 ? 0x642e1b : 0x3f2622,
    });
  }

  function street(start, end, offset, hot = false) {
    for (let s = start; s < end; s += 38 + rand() * 12) {
      const { position: p, tangent: t } = track.sample(s);
      const bearing = Math.atan2(t.x, t.z);
      const yaw =
        bearing - Math.sign(offset) * Math.PI * 0.5 + (rand() - 0.5) * 0.4;
      const d = offset + 6 * (rand() - 0.5);
      build(
        p.x + d * cos(bearing),
        p.z - d * sin(bearing),
        yaw,
        29 + 11 * rand(),
        23 + 5 * rand(),
        hot,
      );
    }
  }
  for (const side of [-1, 1]) {
    street(-265, 178, side * 54);
    street(-110, 285, side * 101);
    street(m.onsen + 115, m.bamboo - 320, side * 55, true);
    street(m.ni - 170, m.ni + 185, side * 64);
  }
  street(m.torii - 140, m.ichi + 95, 72);
  street(m.ichi - 70, m.ichi + 26, 126);
  street(m.shore + 390, m.onsen + 110, -53, true);
  street(m.shore + 410, m.onsen + 560, -105);
  street(m.onsen - 82, m.onsen + 358, -158);
  street(m.san - 170, m.san + 60, 76);
  street(m.ridge + 180, m.ridge + 540, -78);
  // The north shore sits well beyond the road. Let the inn lights break up
  // the dark reflection of the forest on the far side of the jump.
  for (let x = -805; x < 612; x += 57)
    for (const z of [1570, 1610, 1670, 1730])
      build(x, z, Math.PI + 0.3 * (rand() - 0.5), 40, 29);
}

// On a steep lot, expose a recessed lower gallery instead of carrying the
// retaining wall up to the first floor. Stairs follow the outer ledge.
function terrace(b, p) {
  const { box } = b;
  const { width: w, depth: d, near, beams, gallery } = p;
  const h = p.y - p.bottom,
    face = d / 2;
  if (!gallery) {
    box(0, -h, 0, w - 0.65, h - 0.47, d - 0.65, 0x736b59, MOSS);
    box(0, -0.47, 0, w, 0.47, d, 0xad9272, STONE);
    return;
  }
  box(0, -h, 0, w, h - 10, d, 0x766f5c, MOSS);
  box(0, -10, -0.88, w - 2.4, 3.24, d - 2.5, 0x686853, MOSS);
  box(0, -6.85, -0.66, w - 1, 0.51, d - 1.32, 0x9c8974, STONE);
  box(0, -6.34, 0, w - 6, 5.7, d - 6, beams, SHOJI, Math.round(w / 4));
  box(0, -0.69, 0, w, 0.69, d, 0x442a23);
  if (!near) return;
  b.closeUp(() => {
    for (let j = -2; j <= 2; j++)
      box((j * (w - 3)) / 4, -6.4, face - 1, 0.53, 5.87, 0.53, beams);
    box(0, -4.88, face - 0.82, w - 2, 0.24, 0.29, 0xb44322);
    // The steps are on the exposed side of the terrace, below the spa.
    const side = p.x > 0 ? -1 : 1;
    const x = side * (w * 0.5 - 4.4);
    box(x, -6.33, face + 0.76, 4.8, 6.33, 3.23, 0x706452, MOSS);
    for (let i = 0; i < 16; i++) {
      const height = (6.33 * (i + 1)) / 17;
      box(
        x - side * (2.77 + (15 - i) * 0.72),
        -6.33,
        face + 0.76,
        0.72,
        height,
        3.23,
        0x998574,
        STONE,
      );
    }
    box(0, -7.1, face + 0.51, w - 0.91, 0.78, 3.97, 0x7d7560, STONE);
    for (const s of [-1, 1]) {
      const u = s * (w / 2 - 2.6);
      box(u, -12.2, face - 0.26, 1.89, 5.14, 1.93, 0x625649, MOSS);
      box(u, -0.14, face - 0.33, 0.42, 1.99, 0.48, beams);
      box(u, 1.72, face - 0.33, 0.74, 0.91, 0.74, 0xc07d2a, LAMP);
      box(u, 2.63, face - 0.33, 0.92, 0.24, 0.92, beams);
    }
  });
}

export function ryokan(b, p) {
  const { box } = b;
  const { levels, near, beams, pool, inset, offset } = p;
  b.place(p);
  terrace(b, p);
  const { bodyWidth, bodyDepth: depth, height: top } = p;
  const pitch = top / levels;
  const front = depth / 2;
  for (let j = 0; j < levels; j++) {
    const y = j * pitch;
    const upper = j === levels - 1;
    const x = upper ? offset : 0;
    const width = upper ? bodyWidth - inset : bodyWidth;
    const columns = Math.round(width / 4);
    box(x, y, 0, width + 3, 0.52, depth + 3, beams);
    box(x, y + 0.5, 0, width, pitch - 0.5, depth, beams, SHOJI, columns);
    box(x, y + 4.38, 0, width + 0.67, 0.56, depth + 0.66, beams);
    if (near)
      b.closeUp(() => {
        box(x, y + 2, front + 1.25, width + 2.62, 0.22, 0.26, 0xa23d21);
        for (let i = -2; i <= 2; i++) {
          const u = x + (width * i) / 4;
          box(u, y + 0.5, front + 1.25, 0.26, 1.67, 0.26, beams);
        }
        for (const sign of [-1, 1])
          box(
            x + (sign * width) / 2,
            y + 0.5,
            front + 0.15,
            0.36,
            4.15,
            0.39,
            beams,
          );
      });
  }
  if (inset)
    b.roof(
      top - pitch - 0.61,
      bodyWidth + 6.7,
      depth + 6.7,
      1.9,
      0.82,
      beams,
      false,
    );
  const width = bodyWidth - inset;
  box(offset, top - 0.25, 0, width + 3.4, 1.24, depth + 3.4, 0x4b2d26);
  b.roof(
    top + 0.69,
    width + 6.42,
    depth + 6,
    inset ? 6.71 : 4.47,
    inset ? 1.96 : 1.14,
    beams,
    near,
    offset,
  );
  if (!near) return;
  b.closeUp(() => {
    for (const s of [-1, 1]) {
      const u = s * (bodyWidth * 0.5 - 1.25);
      box(u, 4.24, front + 1.3, 0.2, 0.31, 2.41, beams);
      box(u, 2.81, front + 2, 0.79, 1.47, 0.81, 0xe89829, LAMP);
      box(u, 2.66, front + 2, 0.94, 0.16, 0.94, beams);
    }
  });
  if (pool) {
    const z = front + 3.68;
    box(0, 0, z, p.width * 0.53, 0.68, 4.13, 0x938375, STONE);
    box(0, 0.68, z, p.width * 0.53 - 0.61, 0.04, 3.49, 0x60b6b2);
  }
}
