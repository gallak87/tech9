// A parcel's local +Z faces the raceway. Test both axes of both footprints
// before building. This keeps the road clear even across the stacked helix.
function overlaps(a, b) {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  const c = Math.abs(a.c * b.c + a.s * b.s),
    s = Math.abs(a.c * b.s - a.s * b.c);
  return (
    Math.abs(a.c * dx - a.s * dz) < a.w + c * b.w + s * b.d &&
    Math.abs(a.s * dx + a.c * dz) < a.d + c * b.d + s * b.w &&
    Math.abs(b.c * dx - b.s * dz) < b.w + c * a.w + s * a.d &&
    Math.abs(b.s * dx + b.c * dz) < b.d + c * a.d + s * a.w
  );
}

export function cityLots(track, random) {
  const m = track.landmarks,
    lots = [],
    districts = new Map();
  const key = (i, j) => i * 1000 + j;
  function reserve(x, z, w, d, c = 1, s = 0) {
    const parcel = { x, z, w, d, c, s };
    const i = Math.floor(x / 120),
      j = Math.floor(z / 120);
    for (let a = i - 1; a <= i + 1; a++)
      for (let b = j - 1; b <= j + 1; b++) {
        const k = key(a, b);
        if (!districts.has(k)) districts.set(k, []);
        districts.get(k).push(parcel);
      }
    return parcel;
  }
  const harbour = { x: -28, z: -1365, w: 368, d: 109, c: 1, s: 0 };
  // A clear cross street beneath the two opposing carriageways.
  const junction = { x: -800, z: 810, w: 208, d: 21, c: 1, s: 0 };
  function available(lot) {
    const dx = lot.x + 800,
      dz = lot.z - 515;
    const u = Math.max(0, Math.abs(lot.c * dx - lot.s * dz) - lot.w);
    const v = Math.max(0, Math.abs(lot.s * dx + lot.c * dz) - lot.d);
    if (
      u * u + v * v < 95 * 95 ||
      overlaps(lot, harbour) ||
      overlaps(lot, junction)
    )
      return false;
    const block = districts.get(
      key(Math.floor(lot.x / 120), Math.floor(lot.z / 120)),
    );
    return !block?.some((p) => overlaps(lot, p));
  }
  const market = (d) => d < 241 || d > track.length - 112;
  const arcade = (d) => d > m.arcade - 10 && d < m.train - 110;
  const railway = (d) => d > m.train - 87 && d < m.viaduct + 280;
  function axis({ tangent }) {
    const n = Math.hypot(tangent.x, tangent.z);
    return [tangent.x / n, tangent.z / n];
  }
  for (let d = 0; d < track.length; d += 8) {
    const road = track.sample(d);
    const [x, z] = axis(road);
    const buffer = market(d) ? 46 : arcade(d) ? 53 : 26;
    reserve(road.position.x, road.position.z, 6, buffer, x, -z);
    if (railway(d))
      reserve(road.position.x + 33 * z, road.position.z - 33 * x, 6, 15, x, -z);
    const ceiling = track.upper(d);
    if (ceiling) {
      const [cx, cz] = axis(ceiling);
      reserve(ceiling.position.x, ceiling.position.z, 6, 26, cx, -cz);
    }
  }
  for (const side of [-1, 1]) {
    for (let d = 4; d < track.length; d += 34 + random() * 12) {
      const road = track.sample(d),
        [tx, tz] = axis(road);
      const apartment = d > m.tower && d < m.junction;
      const high = d > m.spiral && d < m.hook;
      const wide = d > m.junction && d < m.return;
      const offset = market(d)
        ? 46
        : arcade(d)
          ? 56
          : railway(d) && side === 1
            ? 50
            : wide
              ? 49
              : 26;
      const size = random();
      const depth = 11 + random() * 9;
      const c = tx * side,
        s = -tz * side;
      const gap = offset + (apartment ? 2 : random() * 12) + (high ? 12 : 0);
      for (let t = 0; t < 3; t++) {
        const w = 13 + 6 * size - t * 2;
        const distance = gap + depth + t * 11;
        const x = road.position.x - distance * s,
          z = road.position.z - distance * c;
        // Include sign rods, balcony overhangs and full podium in the reservation.
        if (!available({ x, z, w, d: depth, c, s })) continue;
        const lot = reserve(x, z, w, depth, c, s);
        const eye = road.position.y,
          top = eye + (apartment ? 118 : 47) + random() * 132;
        lots.push({
          ...lot,
          eye,
          top:
            high && random() < 0.65 ? Math.max(32, eye - random() * 115) : top,
          apartment,
          sign: !wide,
          market: market(d),
          front: true,
        });
        break;
      }
    }
  }
  // Orthogonal blocks behind the curved shopfronts, separated by back lanes.
  for (let x = -1900; x < 1700; x += 60)
    for (let z = -2320; z < 3200; z += 64) {
      if (random() < 0.22) continue;
      const w = 13 + random() * 13,
        d = 14 + random() * 14;
      const lot = {
        x: x + random() * 5,
        z: z + random() * 4,
        w,
        d,
        c: 1,
        s: 0,
      };
      if (!available(lot)) continue;
      const near = x > -1060 && x < 840 && z > -1640 && z < 2380;
      const height = 42 + random() ** 1.9 * 247;
      lots.push({ ...lot, top: height + (random() < 0.052 ? 150 : 0), near });
    }
  // Keep the whole dragon, including its head, in sight from both approaches.
  return lots.filter(
    (lot) => Math.abs(lot.x + 800) > 112 || Math.abs(lot.z - 515) > 306,
  );
}

export function listBuildings(track) {
  let seed = 87263;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  return cityLots(track, random);
}
