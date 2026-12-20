// A tile may skip every second, fourth or eighth interval. Test the
// physical span because the outer rows of the ocean are already coarser.
function stride(axis, first, count, spacing) {
  let step = 1;
  while (count % (2 * step) === 0) {
    const next = 2 * step;
    let size = 0;
    for (let j = first; j < first + count; j += next)
      size = Math.max(size, axis[j + next] - axis[j]);
    if (size > spacing) break;
    step = next;
  }
  return step;
}

function cellSize(distance, low) {
  if (distance < (low ? 147 : 162)) return 0;
  if (distance < 420) return low ? 25 : 19;
  if (distance < 810) return low ? 49 : 33;
  return 60;
}

// Keep the original samples near the road. Neighbours share boundary
// indices even where one tile samples more of a crest.
export function tessellateSwell(
  track,
  center,
  xs,
  zs,
  resolution,
  indices,
  low,
) {
  const columns = xs.length;
  const used = new Uint8Array(columns * zs.length);
  const course = [];
  for (let s = 0; s < track.length; s += 62) {
    const p = track.sample(s).position;
    course.push([p.x - center.x, p.z - center.z]);
  }
  const cells = [];
  for (let j = 0; j < zs.length - 1; j += 8)
    for (let i = 0; i < columns - 1; i += 8) {
      const nx = Math.min(8, columns - i - 1);
      const nz = Math.min(8, zs.length - j - 1);
      const x = (xs[i] + xs[i + nx]) * 0.5;
      const z = (zs[j] + zs[j + nz]) * 0.5;
      let nearest = Infinity;
      for (const [a, b] of course)
        nearest = Math.min(nearest, (x - a) ** 2 + (z - b) ** 2);
      const spacing = cellSize(Math.sqrt(nearest), low);
      const dx = stride(xs, i, nx, spacing);
      const dz = stride(zs, j, nz, spacing);
      const row = dz * columns;
      for (let v = j; v < j + nz; v += dz)
        for (let u = i; u < i + nx; u += dx) {
          const k = v * columns + u;
          cells.push(k, dx, row);
          const span = Math.max(xs[u + dx] - xs[u], zs[v + dz] - zs[v]);
          for (const id of [k, k + dx, k + row, k + row + dx]) {
            used[id] = 1;
            resolution[3 * id] = Math.max(resolution[3 * id], span);
          }
        }
    }

  // Split both legs of each right triangle at every neighbouring sample.
  // Start on the vertical leg, then join the last sample to the horizontal
  // leg. This preserves winding and avoids gaps between unequal tiles.
  function triangle(origin, row, width, direction) {
    const pivot = origin + width;
    let prev = origin + row;
    const step = direction * columns;
    for (let v = prev - step; v !== origin; v -= step) {
      if (!used[v]) continue;
      indices.push(v, prev, pivot);
      prev = v;
    }
    let start = origin;
    for (let v = origin + direction; v !== pivot; v += direction) {
      if (!used[v]) continue;
      indices.push(start, prev, v);
      start = v;
    }
    indices.push(start, prev, pivot);
  }
  for (let i = 0; i < cells.length; i += 3) {
    const k = cells[i],
      dx = cells[i + 1],
      row = cells[i + 2];
    triangle(k, row, dx, 1);
    triangle(k + row + dx, -row, -dx, -1);
  }
}
