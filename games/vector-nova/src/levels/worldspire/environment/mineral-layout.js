import { Vector3, MathUtils, Ray } from 'three';

// The same signed rock field seats the load arms and the moving leaves,
// and is triangulated once for both driving views and physical contacts.
// Positive values are solid. Shape the vertical flutes before cutting the
// course so both sides of a portal have one continuous geological strike.
const layouts = new WeakMap();
const spacing = 64;
const rise = 86;
const radius = 84;
const width = radius * 2 + 1;
const layers = 152;
const stride = width * width;
const origin = -4 * rise;
const axisY = new Vector3(0, 1, 0);

function groundDirection(frame) {
  return new Vector3(frame.tangent.x, 0, frame.tangent.z).normalize();
}

function stoneBody(track) {
  const body = new Float32Array(layers * stride).fill(-1e4);
  const launch = track.sample(track.jumps.at(-1).takeoff);
  const travel = groundDirection(launch);
  const side = axisY.clone().cross(travel);
  const summit = track.sample(0).position.y + 1190;
  const lintel = launch.position.y;
  const level = (y) => Math.round((y - origin) / rise);
  const cell = (x) => Math.round(x / spacing) + radius;

  // Raise three unequal roots into the same broad, broken ceiling above the
  // final flight. Their feet fan out on the flat on either side of its axis.
  const roots = [
    [1650, -1570, 415, 0.35],
    [2120, 1650, 490, -0.28],
    [4530, -610, 525, 0.11],
  ].map(([ahead, across, size, drift]) => {
    const foot = launch.position
      .clone()
      .addScaledVector(travel, ahead)
      .addScaledVector(side, across);
    foot.y = 0;
    return { foot, size, drift };
  });

  // Sister columns grow out of the same core. Their peaks and bases sit at
  // unequal heights. Interpolate the long stroke between fracture shelves.
  // Section keys: elevation, center X/Z and radius.
  const columns = [
    [
      [1720, 180, 450, 1070],
      [2340, 100, 440, 1830],
      [3850, 0, 45, 1560],
      [4840, -120, -100, 920],
      [6570, 0, 0, 1160],
      [7700, 170, 380, 1540],
      [9300, 340, 735, 1240],
      [10500, 110, 120, 956],
      [11340, -80, 20, 636],
      [summit, 50, 60, 5],
    ],
    [
      [6250, 235, 180, 610],
      [7660, 660, 1380, 1050],
      [8870, 1110, 1790, 1350],
      [9930, 1170, 1720, 1190],
      [10500, 810, 1090, 610],
      [11240, 770, 920, 5],
    ],
    [
      [7840, 1000, 1400, 610],
      [8830, 1300, 2170, 1100],
      [9850, 1750, 2420, 795],
      [10350, 1880, 2170, 420],
      [10850, 1840, 1890, 0],
    ],
    [
      [8440, 400, 810, 280],
      [9310, 80, 2150, 445],
      [10010, 530, 2130, 330],
      [10510, 435, 1980, 0],
    ],
    [
      [7050, 1250, 1210, 610],
      [8170, 1370, 2400, 640],
      [8710, 1250, 3130, 470],
      [9060, 1340, 3140, 120],
      [9230, 1410, 2960, 0],
    ],
    [
      [9560, -250, 140, 220],
      [10500, -690, 280, 388],
      [11250, -585, 45, 252],
      [12010, -450, 40, 0],
    ],
    [
      [1970, 80, 800, 1040],
      [2850, 475, 1450, 1300],
      [3900, 580, 1790, 710],
      [4680, 520, 2100, 390],
      [5050, 655, 2250, 0],
    ],
    [
      [1750, 420, 1410, 480],
      [2120, 960, 2480, 1140],
      [2800, 1390, 2900, 996],
      [3420, 1710, 2560, 563],
      [3980, 1790, 2300, 0],
    ],
    [
      [1660, 1450, 2260, 360],
      [1830, 1510, 3020, 480],
      [2030, 1660, 3470, 600],
      [2470, 1810, 3780, 554],
      [2890, 1990, 3470, 0],
    ],
    [
      [1890, 1620, 2360, 575],
      [2260, 1750, 3200, 730],
      [2620, 2080, 3420, 532],
      [3080, 2320, 3200, 290],
      [3560, 2210, 3340, 0],
    ],
  ];
  for (let layer = 0; layer < layers; layer++) {
    const y = origin + rise * layer;
    const fuse = MathUtils.smoothstep(y, lintel - 580, lintel + 370);
    columns.forEach((profile, index) => {
      const seam = profile.findIndex(([h]) => h >= y);
      if (seam < 1) return;
      const [base, bx, bz, br] = profile[seam - 1];
      const [cap, tx, tz, tr] = profile[seam];
      const h = (y - base) / (cap - base);
      const cx = bx + (tx - bx) * h,
        cz = bz + (tz - bz) * h,
        r = br + (tr - br) * h;
      const extent = Math.ceil((r * 1.48 + 90) / spacing);
      const tilt = index * 0.561 + Math.sin(y * 0.00125) * 0.055 + y * 0.00006;
      const limit = Math.min(y - profile[0][0], profile.at(-1)[0] - y);
      for (
        let k = Math.max(0, cell(cz) - extent);
        k <= Math.min(width - 1, cell(cz) + extent);
        k++
      ) {
        const z = (k - radius) * spacing - cz;
        for (
          let i = Math.max(0, cell(cx) - extent);
          i <= Math.min(width - 1, cell(cx) + extent);
          i++
        ) {
          const x = (i - radius) * spacing - cx;
          const a = Math.atan2(z, x) + tilt;
          const fold =
            1 +
            0.112 * Math.cos(4 * a) +
            0.092 * Math.sin(7 * a + 0.67) +
            0.094 * Math.sin(13 * a - y * 0.0006) +
            0.065 * Math.cos(22 * a) +
            0.036 * Math.cos(31 * a + y * 0.00081);
          const v = Math.min(limit, r * fold - Math.sqrt(x * x + z * z));
          const n = layer * stride + k * width + i;
          body[n] = Math.max(body[n], v);
        }
      }
    });
    if (y > lintel + 680) continue;
    for (const { foot, size, drift } of roots) {
      const u = MathUtils.clamp(y / (lintel + 680), 0, 1);
      const cx =
        foot.x * (1 - 0.66 * u * u) + Math.sin(u * Math.PI) * drift * 275;
      const cz =
        foot.z * (1 - 0.63 * u * u) + Math.sin(u * Math.PI) * drift * 195;
      const breadth = size * (0.82 + 0.57 * Math.exp(-y / 375) + fuse * 0.56);
      const limit = Math.ceil((breadth * 1.37 + 78) / spacing);
      for (
        let k = Math.max(0, cell(cz) - limit);
        k <= Math.min(width - 1, cell(cz) + limit);
        k++
      ) {
        const z = (k - radius) * spacing - cz;
        for (
          let i = Math.max(0, cell(cx) - limit);
          i <= Math.min(width - 1, cell(cx) + limit);
          i++
        ) {
          const x = (i - radius) * spacing - cx;
          const a = Math.atan2(z, x) + drift;
          const r =
            breadth *
            (1 +
              0.097 * Math.cos(6 * a) +
              0.09 * Math.sin(13 * a + y * 0.0011));
          const v = Math.min(r - Math.sqrt(x * x + z * z), lintel + 640 - y);
          const index = layer * stride + k * width + i;
          body[index] = Math.max(body[index], v);
        }
      }
    }
  }

  // A vertical succession of overlapping chambers follows the physical
  // route. Cut the *entire* interval between launch tangent and receiver,
  // allowing the slow falling line and the shallower boosted one to coexist.
  function cleave(x, y, z, half, height) {
    const first = Math.max(0, cell(x - half) - 2);
    const last = Math.min(width - 1, cell(x + half) + 2);
    for (
      let j = Math.max(0, level(y - height) - 2);
      j <= Math.min(layers - 1, level(y + height) + 2);
      j++
    ) {
      const dy = ((origin + j * rise - y) * half) / height;
      for (
        let k = Math.max(0, cell(z - half) - 2);
        k <= Math.min(width - 1, cell(z + half) + 2);
        k++
      ) {
        const dz = (k - radius) * spacing - z;
        let index = j * stride + k * width + first;
        for (let i = first; i <= last; i++, index++) {
          const dx = (i - radius) * spacing - x;
          body[index] = Math.min(
            body[index],
            Math.sqrt(dx * dx + dy * dy + dz * dz) - half,
          );
        }
      }
    }
  }
  // Split the ore into crooked vertical seams. Opening pockets alternate
  // between the walls, leaving a continuous trace through the drop.
  for (let s = 7350; s < 13750; s += 233) {
    const { position: p } = track.sample(s);
    const dir = s * 0.007;
    const u = 122 + 45 * Math.cos(s * 0.022);
    cleave(
      p.x + 190 * Math.cos(dir),
      p.y + 130,
      p.z + 183 * Math.sin(dir),
      u,
      u * 3.6,
    );
  }
  for (let s = -80; s < track.length + 70; s += 38) {
    const { position: p } = track.sample(s);
    const w = 186 + 34 * Math.cos(s * 0.007) + 22 * Math.sin(s * 0.015);
    cleave(p.x, p.y, p.z, w, w * 1.29);
  }
  for (let s = 2300; s <= 4700; s += 67) {
    const p = track.sample(s).position;
    cleave(p.x, p.y + 380, p.z, 298, 518);
    cleave(p.x + 70, p.y + 870, p.z, 510, 685);
  }
  for (const jump of track.jumps) {
    const entry = track.sample(jump.takeoff);
    const aim = groundDirection(entry);
    const slope =
      entry.tangent.y / Math.hypot(entry.tangent.x, entry.tangent.z);
    for (let s = jump.takeoff; s < jump.landingEnd; s += 46) {
      const p = track.sample(s).position;
      const run = aim.dot(p.clone().sub(entry.position));
      const top = entry.position.y + run * slope;
      const low = p.y;
      const height = Math.max(0, top - low);
      const half = 251 + Math.sin(s * 0.011) * 37;
      cleave(p.x, low + height * 0.5, p.z, half, height * 0.5 + 265);
    }
  }

  // Split the rising face so the Heart bridge can be seen from below.
  // Let the split run all the way through to the open sky on one side.
  for (const [below, above] of [
    [13900, 7200],
    [5000, 4050],
  ]) {
    const p = track.sample(below).position,
      end = track.sample(above).position;
    const steps = Math.ceil(p.distanceTo(end) / 72);
    for (let i = 0; i <= steps; i++) {
      const q = p.clone().lerp(end, i / steps);
      const w = 235 + 72 * Math.sin(i * 0.36);
      for (let j = 0; j < 6; j++)
        cleave(q.x - w * j * 0.7, q.y, q.z + w * j, w, w * 1.35);
    }
  }

  // Long shear lines break the tunnel cross section but leave the centre
  // and the entire flight corridor clear.
  for (let i = 0; i < body.length; i++) {
    if (Math.abs(body[i]) > 108) continue;
    const x = i % width,
      y = Math.floor(i / stride),
      z = Math.floor(i / width) % width;
    body[i] +=
      18 * Math.sin(x * 3.5 + z * 2.2 + y * 0.51) +
      13 * Math.cos(x * 2.3 - z * 1.8 - y * 0.32);
  }

  // Bury the anchor in the first load-bearing face, not on the nominal
  // contour. This allows the keel supports to follow uneven clefts.
  function value(p) {
    if (p.y < 0) return 1e3;
    const i = cell(p.x),
      j = level(p.y),
      k = cell(p.z);
    if (i < 0 || k < 0 || i >= width || k >= width || j >= layers) return -1e4;
    return body[j * stride + k * width + i];
  }
  return { body, roots, value };
}

function findSeat(stone, center, directions, depth) {
  const point = new Vector3();
  for (let t = 55; t < 1900; t += 20) {
    for (const n of directions) {
      point.copy(center).addScaledVector(n, t);
      if (stone.value(point) > depth) return point;
    }
  }
  return null;
}

// The leaves' anchors must penetrate the rendered surface even along the
// overhanging vaults. A horizontal ray at each seat resolves the nearest
// actual triangle along the mineral fault. This runs once per track.
function wallDistance({ points, indices }, start, direction, reach) {
  const ray = new Ray(start, direction);
  const hit = new Vector3();
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  const y = start.y;
  let depth = Infinity;
  for (let i = 0; i < indices.length; i += 3) {
    const u = 3 * indices[i],
      v = 3 * indices[i + 1],
      w = 3 * indices[i + 2];
    if (
      points[u + 1] < y === points[v + 1] < y &&
      points[u + 1] < y === points[w + 1] < y
    )
      continue;
    if (
      !ray.intersectTriangle(
        a.fromArray(points, u),
        b.fromArray(points, v),
        c.fromArray(points, w),
        false,
        hit,
      )
    )
      continue;
    depth = Math.min(depth, hit.distanceTo(start));
  }
  return depth < reach ? depth : null;
}

function veins(track, stone) {
  const anchors = [];
  const fixtures = [];
  const shaft = { start: 11100, end: 13900 };
  // Grouped in the order they are read from the racing line. Open each
  // fault in sequence, with a long breath of bare daylight between groups.
  const seats = [
    980, 1380, 2860, 3490, 4080, 4680, 5560, 5990, 6310, 6750, 7170, 7820, 8210,
    8570, 8840, 9260, 9930, 10340, 10750, 11150, 11520, 11810, 12190, 12500,
    12940, 13350, 13690, 14860, 15200, 15750, 16590, 17190, 17820, 18160, 18580,
    19340, 19710, 20210, 22110, 22760, 23580, 24120, 24810,
  ];
  for (const s of seats) {
    const frame = track.sample(s);
    const p = frame.position;
    const cross = axisY.clone().cross(groundDirection(frame));
    const toward = new Vector3(-p.x, 0, -p.z).normalize();
    const opposite = cross.clone().negate();
    const directions = [cross, opposite, toward];
    const point = findSeat(stone, p, directions, 8);
    if (!point) continue;
    const normal = p.clone().sub(point).normalize();
    const d = wallDistance(stone.surface, p, normal.clone().negate(), 1270);
    if (!d || d < 132) continue;
    const hero = s >= 7170 && s < 16800;
    const scale = Math.min(d / 186, hero ? 1.18 : 0.88);
    const center = p.clone().addScaledVector(normal, 32 * scale - d);
    const distance = s;
    anchors.push({
      distance,
      center: center.toArray(),
      normal: normal.toArray(),
      hero,
      scale,
      opening: s - (hero ? 860 : 700),
      opened: s - (hero ? 280 : 150),
    });
    if (hero)
      fixtures.push({
        position: center.toArray(),
        normal: normal.toArray(),
        distance,
        color: s > 11100 && s < 13600 ? 0xff9557 : 0x67dac9,
        intensity: 64000,
      });
  }
  return { anchors, fixtures, shaft };
}

export function mineralLayout(track) {
  let layout = layouts.get(track);
  if (!layout) {
    const stone = stoneBody(track);
    stone.surface = splitSurface(stone.body);
    layout = { ...stone, ...veins(track, stone) };
    layouts.set(track, layout);
  }
  return layout;
}

export function carrierAnchor(track, s, frame) {
  const layout = mineralLayout(track);
  const p = frame.position;
  const toward = new Vector3(-p.x, 0, -p.z).normalize();
  const side = axisY.clone().cross(groundDirection(frame));
  const directions = [
    frame.up.clone().negate(),
    ...[toward, side, side.clone().negate()].map((v) =>
      v.addScaledVector(frame.up, -0.85).normalize(),
    ),
  ];
  if (s < 11000 || s > 14200) {
    for (const axis of [toward, side, side.clone().negate()]) {
      directions.push(axis.clone().addScaledVector(axisY, -0.32).normalize());
    }
  }
  const anchor = findSeat(layout, p, directions, 64);
  if (anchor && layout.value(anchor) < 96) {
    // At a thin, oblique lip the near corner of the occupied cell can
    // remain outside the triangulated wall. Use its known solid centre.
    anchor.set(
      Math.round(anchor.x / spacing) * spacing,
      Math.round(anchor.y / rise) * rise,
      Math.round(anchor.z / spacing) * spacing,
    );
  }
  return anchor;
}

// A dual grid places one vertex at the mean of a cut cell's edge crossings.
// Adjacent chunks share each intersection, including both sides of every
// overhang. The signed dimensions are in metres, not occupancy bits.
function splitSurface(body) {
  const axes = [1, stride, width];
  const cells = new Uint32Array(body.length);
  const points = [],
    indices = [],
    colors = [];
  const corners = [
    0,
    1,
    stride,
    stride + 1,
    width,
    width + 1,
    width + stride,
    width + stride + 1,
  ];
  function vertex(index) {
    if (cells[index]) return cells[index] - 1;
    const i = (index % width) - radius,
      j = Math.floor(index / stride),
      k = (Math.floor(index / width) % width) - radius;
    let x = 0,
      y = 0,
      z = 0,
      n = 0;
    for (let a = 0; a < 3; a++)
      for (let b = 0; b < 8; b++) {
        if (b & (1 << a)) continue;
        const e = index + corners[b];
        const start = body[e],
          end = body[e + axes[a]];
        if (start > 0 === end > 0) continue;
        const t = start / (start - end);
        x += a === 0 ? t : b & 1;
        y += a === 1 ? t : (b >> 1) & 1;
        z += a === 2 ? t : (b >> 2) & 1;
        n++;
      }
    const at = points.length / 3;
    const px = (i + x / n) * spacing,
      py = origin + (j + y / n) * rise,
      pz = (k + z / n) * spacing;
    points.push(px, py, pz);
    let exposure = 0;
    for (const axis of axes)
      for (const sign of [-3, 3]) {
        const v = body[index + axis * sign];
        if (v < 0) exposure += Math.min(1, -v / 120);
      }
    const ao = MathUtils.clamp(0.39 + 0.17 * exposure, 0.4, 1);
    colors.push(ao, ao, ao);
    cells[index] = at + 1;
    return at;
  }
  function connect(i, u, v) {
    const a = vertex(i - u - v),
      b = vertex(i - v),
      c = vertex(i),
      d = vertex(i - u);
    if (body[i] > 0) indices.push(a, b, c, c, d, a);
    else indices.push(a, c, b, c, a, d);
  }
  for (let y = 1; y < layers - 1; y++)
    for (let k = 1; k < width - 1; k++) {
      const start = y * stride + k * width + 1;
      for (let i = start; i < start + width - 2; i++) {
        const inside = body[i] > 0;
        if (inside !== body[i + 1] > 0) connect(i, stride, width);
        if (inside !== body[i + stride] > 0) connect(i, width, 1);
        if (inside !== body[i + width] > 0) connect(i, 1, stride);
      }
    }
  return { points, colors, indices };
}
