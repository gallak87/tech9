// Street-facing forecourts and lower stepped streets share these survey
// bounds with foliage and collision. Local +Z points out through the doors.
const cache = new WeakMap();
const halfTurn = Math.PI / 2;
const { min, max, hypot, abs, cos, sin } = Math;
export function townLots(track, land) {
  if (cache.has(track)) return cache.get(track);
  const lots = [],
    road = [];
  const m = track.landmarks;
  for (let s = 0; s < track.length; s += 9) {
    const { position: p } = track.sample(s);
    const crossing = track.jumps.find(
      (j) => s > j.takeoff - 100 && s < j.landingStart + 140,
    );
    const roll = s >= m.capo && s < m.limone;
    // Keep the houses around the leap on the rim of the ravine.
    const setback = crossing?.optional ? 82 : 190;
    road.push({
      x: p.x,
      z: p.z,
      y: p.y,
      keep: crossing ? setback : roll ? 56 : track.width / 2 + 11,
    });
  }
  let state = 1798247;
  const rand = () =>
    (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;

  function reserve(kind, x, z, yaw, width, depth, stories) {
    const cs = cos(yaw),
      sn = sin(yaw);
    const a = width / 2,
      b = depth / 2;
    let gap = Infinity;
    const c = land.heightAt(x, z);
    if (c < 9) return;
    for (const p of road) {
      const u = x - p.x,
        v = z - p.z;
      if (abs(u) > 280 || abs(v) > 280) continue;
      const dx = max(abs(cs * u - sn * v) - a, 0),
        dz = max(abs(sn * u + cs * v) - b, 0);
      const dist = dx * dx + dz * dz;
      if (dist < p.keep * p.keep) return;
      gap = min(gap, dist);
    }
    for (const p of lots) {
      const u = x - p.x,
        v = z - p.z,
        aw = p.width / 2,
        bw = p.depth / 2;
      if (abs(u) > a + b + aw + bw + 2 || abs(v) > a + b + aw + bw + 2)
        continue;
      const dot = abs(p.cs * cs + p.sn * sn),
        cross = abs(p.cs * sn - p.sn * cs);
      if (
        abs(cs * u - sn * v) > a + dot * aw + cross * bw + 1 ||
        abs(sn * u + cs * v) > b + dot * bw + cross * aw + 1 ||
        abs(p.cs * u - p.sn * v) > aw + dot * a + cross * bw + 1 ||
        abs(p.sn * u + p.cs * v) > bw + dot * b + cross * a + 1
      )
        continue;
      return;
    }

    let bottom = c,
      top = c;
    for (const u of [-a, 0, a])
      for (const v of [-b, 0, b]) {
        const h = land.heightAt(x + cs * u + sn * v, z - sn * u + cs * v);
        bottom = min(bottom, h);
        top = max(top, h);
      }
    if (bottom < 2 || top - bottom > (kind === 'house' ? 34 : 44)) return;
    const y = top + 1.4;
    const height =
      kind === 'church' ? 58 : stories * 4.7 + (kind === 'hotel' ? 15 : 8);
    const lot = {
      kind,
      x,
      z,
      y,
      yaw,
      cs,
      sn,
      width,
      depth,
      height,
      bottom: bottom - 9,
      stories,
      near: gap < 148 * 148,
      seed: Math.floor(1e5 * rand()),
    };
    lots.push(lot);
    return lot;
  }

  function street(s, side, kind, width, depth, setback, stories) {
    const { position, tangent } = track.sample(s);
    const bearing = Math.atan2(tangent.x, tangent.z);
    const offset = side * (track.width * 0.5 + depth * 0.5 + setback);
    return reserve(
      kind,
      position.x + offset * cos(bearing),
      position.z - offset * sin(bearing),
      bearing - side * halfTurn,
      width,
      depth,
      stories,
    );
  }

  // Distinct silhouettes seen over the next bend. Most of the headland
  // and the vineyard remain open, with a town around their approach.
  for (const [s, side, setback] of [
    [250, 1, 90],
    [m.piazza - 26, 1, 48],
    [m.capo - 22, 1, 58],
    [m.limone + 525, -1, 38],
    [m.campanile + 76, -1, 21],
    [m.azur - 100, 1, 29],
  ]) {
    for (const n of [0, 26, -32, 52, -67]) {
      if (street(s + n, side, 'church', 39, 40, setback, 4)) break;
    }
  }
  for (const [s, side, setback] of [
    [124, 1, 17],
    [392, 1, 32],
    [m.piazza - 132, 1, 16],
    [m.piazza + 96, 1, 22],
    [m.piazza + 283, 1, 110],
    [m.capo + 86, 1, 45],
    [m.pines + 223, -1, 41],
    [m.limone + 234, -1, 29],
    [m.vineyard - 174, 1, 32],
    [m.campanile - 137, 1, 27],
    [m.corniche - 211, -1, 23],
    [m.coast + 345, 1, 18],
    [track.length - 209, 1, 17],
  ]) {
    for (const n of [0, 24, -36, 72]) {
      if (street(s + n, side, 'hotel', 58, 33, setback, 5)) break;
    }
  }

  // Smaller lots follow the changing heading of the racing line. Leave
  // a few openings on long facades to see the second street and the sea.
  for (const [start, end, both] of [
    [-324, 423, false],
    [m.regatta + 235, m.piazza + 361, false],
    [m.capo - 112, m.capo + 162, false],
    [m.pines + 61, m.spire - 182, false],
    [m.limone + 104, m.vineyard - 68, true],
    [m.campanile - 284, m.campanile + 320, true],
    [m.coast + 170, m.kink + 190, true],
    [m.azur - 249, m.azur + 186, true],
  ]) {
    for (const side of both ? [1, -1] : [1]) {
      for (let s = start; s < end; s += 23 + rand() * 11) {
        if (rand() < 0.12) continue;
        street(
          s,
          side,
          'house',
          19 + rand() * 12,
          19 + rand() * 7,
          13 + rand() * 17,
          3 + Math.floor(rand() * 4),
        );
      }
    }
  }

  // Bands of cliff houses contour the marina and spiral back into the
  // high villages. Patches of exposed rock divide the coastal settlements.
  for (const [lo, hi, extent] of [
    [-491, 469, 188],
    [548, 906, 146],
    [1043, 1992, 236],
    [2124, 2390, 162],
    [2610, 2885, 148],
    [3260, 4116, 231],
  ]) {
    for (let row = 26; row < extent; row += 36) {
      for (let z = lo; z < hi; z += 24 + rand() * 11) {
        const dx = land.shore(z + 25) - land.shore(z - 25);
        const yaw =
          -halfTurn + Math.atan2(dx, 50) * 0.92 + (rand() - 0.5) * 0.32;
        const x =
          land.shore(z) + row * hypot(1, min(1.3, dx / 50)) + rand() * 11;
        reserve(
          'house',
          x,
          z,
          yaw,
          17 + rand() * 12,
          16 + rand() * 10,
          2 + Math.floor(4 * rand()),
        );
      }
    }
  }
  for (const [x, z, rx, rz] of [
    [281, 203, 171, 174],
    [484, 1054, 209, 221],
    [672, 2223, 210, 227],
    [74, 1463, 183, 281],
    [66, 3610, 176, 212],
    [346, -347, 244, 173],
    [71, 767, 122, 111],
  ]) {
    for (let i = 0; i < 134; i++) {
      const angle = i * 2.4,
        d = Math.sqrt(rand());
      const sx = x + rx * d * sin(angle),
        sz = z + rz * d * cos(angle);
      reserve(
        'house',
        sx,
        sz,
        -halfTurn + (rand() - 0.5) * 0.82,
        17 + rand() * 11,
        17 + rand() * 10,
        2 + Math.floor(4 * rand()),
      );
    }
  }
  cache.set(track, lots);
  return lots;
}
