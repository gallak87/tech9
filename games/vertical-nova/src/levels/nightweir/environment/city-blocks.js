import * as T from 'three';

// The ward fronts are aligned to independent, level streets. Reject a whole
// parcel near a neighbouring reversal or an occupied flight path.
function districts({ route, ground, basins, works, railCut }) {
  const occupied = [];
  const exclusion = [...works, ...route];
  let seed = 922;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (const [row, stride, length, depth] of [
    [0, 3, 76, 56],
    [1, 4, 101, 68],
    [2, 5, 123, 86],
    [3, 6, 153, 95],
    [4, 7, 178, 100],
    [5, 8, 202, 115],
  ])
    for (const side of [-1, 1]) {
      for (let i = (row * 2) % stride; i < route.length; i += stride) {
        const p = route[i];
        const harbor = p.s > 16550;
        const stations = p.s > 4900 && p.s < 8000;
        const radius = Math.hypot(length, depth) / 2;
        const offset =
          [8, 95, 206, 363, 558, 807][row] +
          p.radius +
          depth / 2 +
          random() * (row === 0 ? 14 : 30);
        const x = p.x + p.dz * side * offset,
          z = p.z - p.dx * side * offset;
        if (railCut(x, z) < radius) continue;
        if (row === 0 && !stations && random() < 0.19) continue;
        if (row >= 3 && random() < 0.24) continue;
        if (harbor && row === 0 && p.s < 19800) continue;
        const cos = -p.dx * side,
          sin = p.dz * side;
        // Lot dimensions live in the unbanked street frame.
        if (
          exclusion.some((q) => {
            const u = (q.x - x) * cos - (q.z - z) * sin;
            const v = (q.x - x) * sin + (q.z - z) * cos;
            return (
              Math.max(0, Math.abs(u) - length / 2) ** 2 +
                Math.max(0, Math.abs(v) - depth / 2) ** 2 <
              q.radius ** 2
            );
          })
        )
          continue;
        if (
          occupied.some((q) => {
            const dx = x - q.x,
              dz = z - q.z;
            if (dx * dx + dz * dz > (radius + q.radius) ** 2) return false;
            const c = Math.abs(cos * q.cos + sin * q.sin),
              s = Math.abs(cos * q.sin - sin * q.cos);
            return (
              2 * Math.abs(dx * cos - dz * sin) <
                length + q.length * c + q.depth * s &&
              2 * Math.abs(dx * sin + dz * cos) <
                depth + q.depth * c + q.length * s &&
              2 * Math.abs(dx * q.cos - dz * q.sin) <
                q.length + length * c + depth * s &&
              2 * Math.abs(dx * q.sin + dz * q.cos) <
                q.depth + depth * c + length * s
            );
          })
        )
          continue;
        const basin = basins.find((b) => z >= b.start && z < b.end);
        const water = basin?.y ?? 0;
        const levels = [];
        for (let u = -1; u <= 1; u++)
          for (let v = -1; v <= 1; v++)
            levels.push(
              ground(
                x + (u * length * cos) / 2 + (v * depth * sin) / 2,
                z - (u * length * sin) / 2 + (v * depth * cos) / 2,
              ),
            );
        const bottom = Math.min(...levels) - 34;
        const top = Math.max(...levels);
        const base = Math.max(
          water + 10,
          levels[4] + 1,
          p.y + (row === 0 ? -53 : row === 1 ? -22 : -74) + random() * 27,
        );
        const quay = harbor && p.s >= 17400;
        const y =
          quay && row <= 1
            ? water + 11 + random() * 5
            : row >= 2
              ? Math.max(water + 12, Math.round((levels[4] + 15) / 32) * 32)
              : base;
        if (y - top > 240 && y - water > 260 && row > 0) continue;
        occupied.push({
          x,
          y,
          z,
          cos,
          sin,
          row,
          length,
          depth,
          radius,
          bottom,
          quay,
          stations,
          seed: random(),
          distance: p.s,
        });
      }
    }
  // Facing back up the gorge, the old port is one stepped neighbourhood.
  // Each bench has a continuous walk above a row of occupied market bays.
  // Place it after the seeded wards so a quay change cannot re-roll the city.
  const blocks = occupied.filter((lot) => {
    // Leave the seaward cliff above the lighthouse wild. Warehouses
    // occupy the two level streets under it, below the upper rock face.
    if (lot.quay && lot.x > 1100 && lot.z > 17100 && lot.row >= 2) return false;
    return lot.x < 729 || lot.x > 1730 || lot.z < 14315 || lot.z > 15810;
  });
  for (let tier = 0; tier < 14; tier++) {
    const cos = -Math.sqrt(1 - 0.22 ** 2),
      sin = 0.22;
    const length = 146,
      depth = 77;
    const y = 25 + tier * 42;
    const first = [1, 1, 1, 0, 0, 1, 1, 0, 0, 1, 2, 1, 2, 3][tier];
    const last = [5, 6, 6, 5, 6, 6, 5, 5, 6, 5, 4, 6, 5, 4][tier];
    for (let j = first; j < last; j++) {
      // Cut a climbing stair street through the western side, with
      // clearings between neighbourhoods and a broken upper cornice.
      const stairs =
        (j === 2 && tier >= 3 && tier <= 7) ||
        (j === 3 && tier >= 8 && tier <= 10);
      const offset = (j + 0.5 + 0.19 * Math.sin(tier * 1.7)) * length;
      const x = 815 - cos * offset;
      const z = 15538 + sin * offset - tier * 84;
      blocks.push({
        x,
        z,
        y,
        cos,
        sin,
        length,
        depth,
        row: 2,
        radius: Math.hypot(length, depth) / 2,
        bottom: Math.min(y - 85, ground(x, z) - 55),
        frontage: true,
        stairs,
        seed: stairs ? tier / 12 : random(),
        stations: false,
        quay: false,
      });
    }
  }
  return blocks;
}

// Join the ends of consecutive escarpment streets where their grade and
// bearing agree. Each link stays on its own bank and outside the spillways.
function streetLinks({ lots, route, works, railCut, ground }) {
  function end(lot, dir) {
    const along = (dir * lot.length) / 2,
      back = 4 - lot.depth / 2;
    return {
      x: lot.x + along * lot.cos + back * lot.sin,
      z: lot.z - along * lot.sin + back * lot.cos,
      y: lot.y + 0.19,
    };
  }
  for (let i = 0; i < lots.length - 1; i++) {
    const a = lots[i],
      b = lots[i + 1];
    if (
      a.row === 0 ||
      a.frontage ||
      b.frontage ||
      a.row !== b.row ||
      a.cos * b.cos + a.sin * b.sin < 0.77 ||
      b.distance <= a.distance ||
      b.distance - a.distance > a.length + 198
    )
      continue;
    const dir = Math.sign((b.x - a.x) * a.cos - (b.z - a.z) * a.sin);
    const p = end(a, dir),
      q = end(b, -dir);
    const dx = q.x - p.x,
      dz = q.z - p.z;
    const length = Math.hypot(dx, dz);
    if (
      length < 6 ||
      length > 205 ||
      Math.abs(q.y - p.y) > 0.88 * length ||
      (dx * a.cos - dz * a.sin) * dir < length * 0.6
    )
      continue;
    const x = (p.x + q.x) / 2,
      z = (p.z + q.z) / 2;
    if (
      railCut(x, z) < length / 2 ||
      works.some((w) => Math.hypot(w.x - x, w.z - z) < w.radius + length / 2) ||
      route.some(
        (w) => (w.x - x) ** 2 + (w.z - z) ** 2 < (w.radius + length / 2) ** 2,
      )
    )
      continue;
    a.link = { p, q, length, foot: ground(x, z) - 10 };
  }
}

const palette = [
  '#a39b8e',
  '#697c81',
  '#8d907d',
  '#b6a795',
  '#68777d',
  '#986950',
  '#887871',
];
const iron = '#263940',
  verdigris = '#3d6b69',
  stone = '#788185',
  coping = '#465158';
const brick = '#ac7a61',
  red = '#a84124',
  lamp = '#ffc579';

// A single indexed, colour-batched mesh per ward. Window spacing and
// rain treatment use physical metre coordinates on each facade.
function builder(solids) {
  const positions = [],
    uvs = [],
    panels = [],
    colors = [],
    indices = [];
  const tint = new T.Color();
  let lot, seed;
  function face(a, b, c, d, w, h, mode, color) {
    const n = positions.length / 3;
    for (const [x, y, z] of [a, b, c, d]) {
      positions.push(
        lot.x + x * lot.cos + z * lot.sin,
        lot.y + y,
        lot.z - x * lot.sin + z * lot.cos,
      );
    }
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
    if (solids) return;
    tint.set(color);
    uvs.push(0, 0, w, 0, w, h, 0, h);
    for (let i = 0; i < 4; i++) {
      colors.push(tint.r, tint.g, tint.b);
      panels.push(mode, seed, w, h);
    }
  }
  function box(x, y, z, w, h, d, col, mode = 0) {
    // Architectural trim and painted light strips are not additional barriers.
    if (h <= 0 || (solids && (mode === 4 || Math.min(w, h, d) < 1.25))) return;
    const l = x - w / 2,
      r = x + w / 2,
      f = z - d / 2,
      b = z + d / 2,
      t = y + h;
    face([r, y, f], [l, y, f], [l, t, f], [r, t, f], w, h, mode, col);
    face([l, y, b], [r, y, b], [r, t, b], [l, t, b], w, h, mode, col);
    face([r, y, b], [r, y, f], [r, t, f], [r, t, b], d, h, mode, col);
    face([l, y, f], [l, y, b], [l, t, b], [l, t, f], d, h, mode, col);
    face(
      [l, t, b],
      [r, t, b],
      [r, t, f],
      [l, t, f],
      w,
      d,
      mode === 4 ? 4 : col === coping ? 0 : 5,
      col,
    );
    // Foundations, walls resting on the street and fittings sunk in the
    // parapet have no exposed underside. Keep the collision hulls closed.
    if (
      solids ||
      (y !== 0 && y !== lot.bottom - lot.y && (h < 5 || mode === 4))
    ) {
      face([l, y, f], [r, y, f], [r, y, b], [l, y, b], w, d, 5, col);
    }
  }

  function roof(x, y, z, w, d) {
    const l = x - w / 2,
      r = x + w / 2,
      f = z - d / 2,
      b = z + d / 2,
      t = y + Math.min(6, d * 0.2);
    face([l, t, z], [r, t, z], [r, y, f], [l, y, f], w, d / 2, 2, '#59686f');
    face([r, t, z], [l, t, z], [l, y, b], [r, y, b], w, d / 2, 2, '#59686f');
    for (const dir of [-1, 1]) {
      const X = x + (dir * w) / 2;
      const n = positions.length / 3;
      face(
        [X, y, z + (dir * d) / 2],
        [X, y, z - (dir * d) / 2],
        [X, t, z],
        [X, t, z],
        d,
        t - y,
        5,
        iron,
      );
      // The gable has three corners.
      indices.length -= 3;
      positions.length = (n + 3) * 3;
      if (!solids) {
        colors.length = (n + 3) * 3;
        uvs.length = (n + 3) * 2;
        panels.length = (n + 3) * 4;
      }
    }
  }

  // One raised street deck, continuous across the gap between surveyed
  // ends. Keep the light rails parallel to its grade even on the steep runs.
  function viaduct({ p, q, length, foot }) {
    const previous = lot;
    lot = {
      x: (p.x + q.x) / 2,
      y: (p.y + q.y) / 2,
      z: (p.z + q.z) / 2,
      cos: (q.x - p.x) / length,
      sin: (p.z - q.z) / length,
    };
    const l = -length / 2,
      r = -l,
      rise = (q.y - p.y) / 2;
    function deck(z, d, level, height, col) {
      const f = z - d / 2,
        b = z + d / 2,
        y = level - rise,
        t = level + rise;
      face([l, y, b], [r, t, b], [r, t, f], [l, y, f], length, d, 0, col);
      face(
        [r, t - height, f],
        [l, y - height, f],
        [l, y, f],
        [r, t, f],
        length,
        height,
        0,
        col,
      );
      face(
        [l, y - height, b],
        [r, t - height, b],
        [r, t, b],
        [l, y, b],
        length,
        height,
        0,
        col,
      );
      if (d > 2)
        face(
          [l, y - height, f],
          [r, t - height, f],
          [r, t - height, b],
          [l, y - height, b],
          length,
          d,
          5,
          iron,
        );
    }
    deck(0, 10, 0, 3.4, coping);
    deck(4.5, 1, 1.6, 1.6, brick);
    deck(-4.5, 1, 1.6, 1.6, brick);
    if (length > 46) {
      const base = Math.min(foot - lot.y, -6);
      box(0, base, 0, 9, -base - 1, 8, stone);
      box(0, -7, 0, 14, 4.7, 9, iron, 6);
      box(0, 0, 4.4, 1.1, 6, 1.2, iron, 5);
      box(0, 6, 4.4, 4, 1.6, 3, lamp, 4);
    }
    lot = previous;
  }

  function build(site) {
    lot = site;
    const {
      length: w,
      depth: d,
      bottom,
      y,
      row,
      quay,
      stations,
      frontage,
    } = site;
    const close = row === 0,
      middle = row < 3;
    const f = -d / 2,
      b = d / 2;
    let state = Math.floor(site.seed * 4294967295);
    function random() {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    }
    seed = site.seed;
    // The lower storeys follow the ravine right down to the waterline.
    // Back walls are partly cut into the hillside. Deep abutments, occupied
    // galleries and open retaining arches break up tall exposed returns.
    const bed = Math.min(-6, bottom - y);
    if (site.link) viaduct(site.link);
    if (site.stairs) {
      // Each 42 m rise is split across seven landings. A switchback
      // crosses the open stair court between the two market alleys.
      const dir = Math.round(site.seed * 12) % 2 ? -1 : 1;
      for (let i = 0; i <= 7; i++) {
        const rise = -42 + 6 * i,
          z = f + 5 + i * 10;
        const x = dir * (i - 3.5) * 11;
        box(0, bed, z, w - 0.5, rise - bed - 1, 10, stone, 0);
        box(0, rise - 1, z, w, 1, 10, coping);
        box(x, rise, z, 24, 0.28, 9, iron, 0);
        for (const side of [-1, 1]) {
          box(x + side * 14, rise, z, 2.6, 2, 9.5, brick);
          box(x + side * 14, rise + 2, z, 2, 1, 3.4, lamp, 4);
        }
        if (i < 7) {
          for (let j = 0; j < 6; j++) {
            box(
              x + (dir * j * 11) / 6,
              rise + j,
              z + (j * 10) / 6,
              12,
              1.05,
              2.1,
              stone,
              0,
            );
          }
        }
        if (i === 1 || i === 5) {
          const side = i === 1 ? dir : -dir;
          box(side * 44, rise, z, 45, 19, 17, brick, 1);
          box(side * 44, rise + 18.5, z, 48, 1.3, 19, iron, 5);
          roof(side * 44, rise + 19.8, z, 47, 18);
        }
      }
      return;
    }
    box(0, bed, 2, w - 2, -bed - (middle ? 1 : 0), d - 4, coping);
    if (!frontage && !close && bed < -28) {
      // Key hillside foundations into a wider stepped toe. Exposed ends
      // support the cantilevers even when the neighbouring lot sits lower.
      const toe = Math.min(-16, bed * 0.27);
      box(0, bed, 0, w + 3, toe - bed, d + 4, '#3d4c53');
      box(0, bed, 0, w + 13, (toe - bed) * 0.6, d + 13, '#47565d');
      for (const side of [-1, 1]) {
        box(side * (w * 0.5 - 3), bed, f + 2, 9, -bed - 2, 14, stone);
        box(side * (w * 0.5 - 3), -7, f - 5, 11, 2, 3, iron);
      }
    }
    if (!frontage && row >= 2 && bed < -130) {
      // Occupy the next shelf down, then return the lower wall in
      // three unequal bays that run all the way into the stone.
      box(0, -63, f + 4, w - 10, 29, 16, brick, site.quay ? 0 : 6);
      box(0, -66, f + 3, w - 6, 3.1, 19, iron);
      for (let i = -1; i <= 1; i++) {
        const x = i * w * 0.31;
        const step = i === 0 ? 12 : 7;
        box(x, bed, f + 1, step, -bed - 24, 19, stone);
        box(x, bed, f - 3, step + 6, -bed - 60, 18, stone);
      }
    }
    if (!middle) {
      box(0, -9, f + 3, w - 2, 9, 6, iron, 6);
      box(0, -11, f + 1, w, 1.6, 6, stone);
    }
    if (middle) {
      box(0, -1, 0, w, 1, d, coping);
      const returnHeight = Math.min(frontage ? 38 : 47, -bed - 3);
      if (returnHeight > 12 && !quay) {
        box(
          0,
          -returnHeight - 1,
          f + 3,
          w - 7,
          returnHeight - 1,
          5,
          stone,
          frontage || row === 1 ? 1 : 6,
        );
        box(0, -returnHeight - 3, f + 1.2, w - 1, 2, 5, iron, 5);
      }
      const count = close ? 5 : 3;
      for (let i = 0; i <= count; i++) {
        const x = (w - 8) * (i / count - 0.5);
        box(x, bed, f + 2, 5, -bed - 1, 7, stone);
        if (close) box(x, -3, f - 1.9, 1.9, 0.55, 0.9, lamp, 4);
      }
    }
    if (!close && !frontage) {
      // Sheltered tram gallery above the retaining courses. Open between
      // junctions to give each street a continuous, dark pedestrian edge.
      box(0, -9, f + 1, w - 4, 8, 8, verdigris, 3);
      box(0, -0.71, f + 2, w, 0.86, 13, coping);
      box(0, 0.15, f - 2, w, 1.5, 1.75, brick);
      for (let i = -1; i <= 1; i++) {
        const x = i * w * 0.36;
        // At this distance only the valley side and top of the diffuser
        // need to be modelled.
        const z = f - 2;
        face(
          [x + 0.6, 1, z],
          [x - 0.6, 1, z],
          [x - 0.6, 6, z],
          [x + 0.6, 6, z],
          1.2,
          5,
          5,
          iron,
        );
        face(
          [x + 1.5, 5.5, z - 1],
          [x - 1.5, 5.5, z - 1],
          [x - 1.5, 7, z - 1],
          [x + 1.5, 7, z - 1],
          3,
          1.5,
          4,
          lamp,
        );
        face(
          [x - 1.5, 7, z + 1],
          [x + 1.5, 7, z + 1],
          [x + 1.5, 7, z - 1],
          [x - 1.5, 7, z - 1],
          3,
          2,
          4,
          lamp,
        );
      }
      if (!middle || site.seed > 0.48) {
        box(0, -31, f + 2, w - 12, 20, 8, stone, 6);
        box(0, -33, f + 0.5, w - 8, 2.3, 12, iron);
      }
    }
    if (frontage) {
      // Sheltered shops, a continuous rain canopy and pools of lamplight
      // follow the outer retaining wall beyond the last working quay.
      box(0, -14, f + 1, w - 5, 11, 6, verdigris, 3);
      box(0, -4, f - 1, w, 1.6, 9, iron, 5);
      box(0, 0.01, f + 6, w, 0.25, 11, iron, 5);
      box(0, 0.25, f + 1, w, 1.5, 1.5, stone);
      for (let i = 0; i < 5; i++) {
        const x = w * ((i + 0.5) / 5 - 0.5);
        box(x, 0.26, f + 1, 1.1, 6, 1.1, iron, 5);
        box(x, 5.6, f + 0.5, 2.9, 1.3, 2.3, lamp, 4);
        box(x, -5.8, f - 5, 6, 1.9, 1.35, lamp, 4);
      }
    }
    const count = row === 0 ? 2 : 3;
    const pitch = w / count;
    for (let k = 0; k < count; k++) {
      seed = random();
      const x = -w / 2 + pitch * (k + 0.5);
      const width =
        pitch -
        2 -
        random() * 3 -
        (row > 0 && k === 1 && site.seed > 0.55 ? 0.28 * pitch : 0);
      const depth = d * (0.42 + random() * 0.23);
      const z = b - depth / 2 - 3 - random() * 4;
      const floor = close ? 4.1 : middle ? 4.4 : 4.6;
      const floors = frontage
        ? 4 + Math.floor(random() * 6) + (k === 1 && site.seed > 0.67 ? 8 : 0)
        : quay
          ? 3 + Math.floor(random() * 4)
          : 4 +
            Math.floor(random() * 7) +
            (random() > 0.78 ? (middle ? 6 : 11) : 0);
      const h =
        floor *
        (frontage
          ? Math.round(floors * (0.55 + site.seed * 0.56))
          : row >= 2 && k === 0 && seed > 0.45
            ? Math.ceil(floors * 0.53)
            : floors);
      const hue = palette[Math.floor(random() * palette.length)];
      const base = close ? 8 : 0;
      const top = base + h;
      const front = z - depth / 2;
      const zinc = random() < 0.53 || quay;
      if (close) {
        box(x, 0, z, width - 2, 8, depth - 1, stations ? brick : iron, 3);
        box(x, 7.1, z - 1.2, width + 0.6, 0.9, depth + 3, iron, 5);
        box(x, 7.1, front - 2.8, width - 0.3, 0.34, 0.65, lamp, 4);
        for (let j = -1; j <= 1; j++)
          box(x + j * (width / 2 - 1.4), 0, front - 1.9, 1.8, 7.1, 1.8, stone);
      }
      // Heavy eaves and a staggered returning wing lead the eye up the terraces.
      if (!middle && k === 1)
        box(x, 0, front - 4, width * 0.66, h * 0.81, 9, stone, 1);
      box(x, base, z, width, h, depth, hue, quay ? 6 : 1);
      if (!middle && zinc) roof(x, top, z, width + 0.6, depth + 0.6);
      if (middle) {
        box(x, top - 0.9, z, width + 1.5, 0.98, depth + 1.5, iron, 5);
        if (zinc) roof(x, top, z, width + 1.4, depth + 1.4);
        if (frontage) {
          box(x, 0, front - 2, width - 3, 7, 6, iron, 3);
          box(
            x,
            7,
            front - 3,
            width - 1,
            1.3,
            8,
            seed > 0.6 ? red : verdigris,
            5,
          );
          if (k === 1) {
            box(x + width * 0.26, 0, front, 6.4, top + 3, 6, brick, 3);
            box(x + width * 0.26, top + 3, front, 7.5, 1, 7.5, iron, 5);
          }
        }
        if (row === 2) continue;
        const stair = x + (random() > 0.5 ? -1 : 1) * (width / 2 - 3.2);
        box(
          stair,
          base,
          front,
          5.5,
          h + 1,
          3.6,
          seed > 0.55 ? verdigris : brick,
          6,
        );
        const vent = x + (random() - 0.5) * width * 0.45;
        box(vent, top, z, 3.4, 8, 3.4, brick);
        box(vent, top + 8, z, 4, 0.65, 4, iron, 5);
        if (close) {
          box(stair, top + 1, front, 6, 0.65, 4, iron, 5);
          box(
            stair,
            base + 1,
            front - 2,
            1.15,
            h,
            0.7,
            seed > 0.35 ? red : verdigris,
            5,
          );
          for (let j = 2; j < floors - 1; j += 3) {
            const yy = base + j * floor;
            box(x, yy, front - 1.2, width + 0.65, 0.56, 3.1, stone);
            box(x, yy + 1.5, front - 2.5, width + 0.65, 0.24, 0.35, iron, 5);
            for (const off of [-0.43, 0, 0.43])
              box(
                x + off * width,
                yy + 0.5,
                front - 2.5,
                0.23,
                1,
                0.28,
                iron,
                5,
              );
          }
        }
      }
    }
    if (close) {
      // Low street parapet, rain shelter, lamp standards and staggered
      // fences. Keep the shop arcades at pedestrian scale below the flats.
      box(0, 0, f + 1, w - 1, 1.3, 1.5, stone);
      box(0, 1.3, f + 1, w - 0.8, 0.18, 1.8, iron, 5);
      box(0, 0.02, f + 7, w - 1, 0.08, 8, '#35454b', 5);
      for (const x of [-0.38 * w, 0, 0.38 * w]) {
        box(x, 0.1, f + 2.2, 0.43, 6.7, 0.43, iron, 5);
        box(x, 6.8, f + 2.65, 1.2, 0.38, 2.1, iron, 5);
        box(x, 6.44, f + 2.85, 0.99, 0.45, 1.7, lamp, 4);
      }
      if (stations || quay) {
        box(-10, 0, f + 13, 16, 3.8, 5.1, verdigris, 3);
        box(-10, 3.8, f + 13, 17, 0.4, 6.9, red, 5);
      }
    }
  }
  return {
    build,
    geometry() {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
      g.setIndex(indices);
      if (!solids) {
        g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
        g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
        g.setAttribute('facade', new T.Float32BufferAttribute(panels, 4));
        g.computeVertexNormals();
      }
      return g;
    },
  };
}

export function blockMeshes(layout, solids, emit) {
  if (!layout.lots) {
    layout.lots = districts(layout);
    for (const lot of layout.lots) layout.terrace(lot, true);
    for (const lot of layout.lots) layout.terrace(lot);
    // Neighbouring excavations can lower the foot of a shared abutment.
    for (const lot of layout.lots) layout.terrace(lot);
    streetLinks(layout);
  }
  const lots = layout.lots;
  const districtsByZ = new Map();
  for (const lot of lots) {
    if (solids && lot.row >= 1) continue;
    const id = Math.floor(lot.z / 1050);
    if (!districtsByZ.has(id)) districtsByZ.set(id, []);
    districtsByZ.get(id).push(lot);
  }
  for (const [id, sites] of districtsByZ) {
    const block = builder(solids);
    for (const site of sites) block.build(site);
    emit('Occupied terraces / ' + id, block.geometry());
  }
}
