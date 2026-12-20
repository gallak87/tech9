import * as T from 'three';
import { hydraulics } from './hydraulics.js';

// Work in plan. Neither districts nor the relief inherit the ship's banking.
// Leave the waterway and flight approaches open all the way down each spill.
const step = 40;
const clamp = T.MathUtils.clamp;
const smooth = T.MathUtils.smoothstep;
function routeSamples(track) {
  const points = [];
  for (let s = 0; s < track.length + 30; s += 30) {
    const { position, tangent } = track.sample(Math.min(track.length, s));
    const flight = track.jumps.find(
      (j) => j.hero && s >= j.takeoff - 240 && s < j.landingEnd - 360,
    );
    const radius =
      s < 350
        ? 250
        : s > 19260 && s < 19740
          ? 490
          : s >= 19740 && s < 20850
            ? 305
            : s >= 12600 && s < 13400
              ? 150
              : flight
                ? flight === track.jumps.at(-1)
                  ? 540
                  : 272
                : s > 7950 && s < 10100
                  ? 145
                  : 62;
    const forward = tangent.clone().setY(0).normalize();
    points.push({ ...position, radius, s, dx: forward.x, dz: forward.z });
  }
  return points;
}

const layouts = new WeakMap();
export function gorge(track) {
  if (layouts.has(track)) return layouts.get(track);
  const route = routeSamples(track);
  const { basins, frames, dams } = hydraulics(track);
  const works = frames.map(({ kind, matrix }) => {
    const { x, z } = new T.Vector3().setFromMatrixPosition(matrix);
    return { x, z, radius: kind === 'power' ? 90 : kind === 'spill' ? 62 : 44 };
  });
  for (const dam of dams)
    for (const side of [-1, 1])
      works.push({ x: dam.x + side * 128, z: dam.z + 13, radius: 68 });
  const rail = route[Math.round(5250 / 30)];
  const railCut = (x, z) =>
    Math.max(
      Math.abs((x - rail.x) * rail.dx + (z - rail.z) * rail.dz) - 85,
      Math.abs((x - rail.x) * rail.dz - (z - rail.z) * rail.dx) - 620,
    );
  const bounds = new T.Box3().setFromPoints(route);
  const x0 = bounds.min.x - 2250;
  const z0 = bounds.min.z - 2400;
  const nx = Math.ceil((bounds.max.x + 2250 - x0) / step);
  const nz = Math.ceil((bounds.max.z + 1650 - z0) / step);
  const heights = new Float32Array((nx + 1) * (nz + 1));
  const distances = new Float32Array(heights.length);
  const clearance = new Float32Array(heights.length);
  const index = (i, j) => i + (nx + 1) * j;

  // A continuous valley surface. Carve it against the whole descent instead
  // of using one height per Z, which would bury the lower switchbacks.
  for (let j = 0; j <= nz; j++) {
    const z = z0 + j * step;
    const basin = basins.find((b) => z >= b.start && z < b.end);
    for (let i = 0; i <= nx; i++) {
      const x = x0 + i * step;
      let distance2 = Infinity,
        nearest;
      for (const p of route) {
        const dz = z - p.z;
        if (dz * dz >= distance2) continue;
        const dx = x - p.x;
        const d = dz * dz + dx * dx;
        if (d < distance2) {
          nearest = p;
          distance2 = d;
        }
      }
      const d = Math.sqrt(distance2);
      const { sin, cos } = Math;
      const ridge =
        sin(z * 0.0031 + cos(x * 0.0041)) * cos(x * 0.0055 + z * 0.003);
      const crag = sin(x * 0.019 + cos(z * 0.023)) * cos(z * 0.014 - x * 0.023);
      const fault = cos(x * 0.079 + z * 0.034) * sin(z * 0.057);
      const width = nearest.radius + 72 + 40 * ridge;
      const bank = Math.max(0, d - width);
      let y =
        nearest.y -
        130 +
        Math.min(bank, 1220) * (0.73 + 0.185 * ridge) +
        smooth(bank, 0, 1100) * (145 * ridge + 54 * crag) +
        smooth(bank, 0, 200) * (36 * crag + 25 * fault);
      if (z > 17000) y = T.MathUtils.lerp(y, -110, smooth(z, 17000, 18500));
      // Fold the outcrops into shelves, then allow damp dark seams to
      // interrupt the cut faces. Keep a channel under the elevated highway.
      y -= 14 * sin(y * 0.059) + 9 * fault;
      if (basin) {
        const shore = Math.min(x - basin.left, basin.right - x);
        const trough = nearest.radius + 45 + 28 * crag + 13 * ridge;
        if (shore > 0) {
          const depth =
            smooth(shore, 0, 80) * (1 - smooth(d, trough, trough + 125));
          y = Math.min(y, T.MathUtils.lerp(y, basin.y - 60, depth));
        }
        // Bury exposed ends and edges in rock, never leave a cut water mesh.
        const rim = Math.min(shore, z - basin.start, basin.end - z);
        if (rim >= -step && rim < step && nearest.y > basin.y + 125)
          y = Math.max(y, basin.y + 30 + 14 * crag);
      }
      if (railCut(x, z) < step) y = Math.min(y, rail.y - 115);
      if (d < 110) y = Math.min(y, nearest.y - 88);
      const k = index(i, j);
      heights[k] = y;
      distances[k] = d;
      clearance[k] = Math.min(d - nearest.radius, railCut(x, z));
    }
  }
  // Average distant skyline ridges over adjacent cuts. Preserve steep local
  // banks, impoundment levels, and the protected road envelope below.
  const scratch = new Float32Array(heights.length);
  for (let pass = 0; pass < 9; pass++) {
    scratch.set(heights);
    for (let j = 1; j < nz; j++)
      for (let i = 1; i < nx; i++) {
        const k = index(i, j);
        const weight = smooth(distances[k], 180, pass < 3 ? 420 : 940);
        if (weight === 0) continue;
        const average =
          (scratch[k - nx - 1] +
            scratch[k + nx + 1] +
            scratch[k + 1] +
            scratch[k - 1]) *
          0.25;
        heights[k] += weight * 0.76 * (average - scratch[k]);
      }
  }
  // Subparallel cuts in the gorge bed preserve an irregular silhouette,
  // with broad steps where the softer seams have weathered back.
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const k = index(i, j);
      const d = distances[k],
        x = x0 + i * step,
        z = z0 + j * step;
      const blend = smooth(d, 240, 540) * (1 - smooth(z, 17000, 18100));
      const strata =
        heights[k] +
        0.12 * x +
        0.07 * z +
        47 * Math.sin(x * 0.011 + Math.cos(z * 0.013)) +
        28 * Math.sin(z * 0.02);
      const ledge =
        35 * Math.sin(strata * 0.027) + 8 * Math.sin(strata * 0.054);
      const split =
        15 *
        Math.sin(x * 0.062 + Math.cos(z * 0.051)) *
        Math.cos(z * 0.064 + x * 0.023);
      heights[k] += blend * (split - ledge);
      // The port streets face the harbor on a shallow diagonal. Grade only the
      // right bank behind the freight piers, keeping the dam and quay intact.
      const quay =
        (1 - smooth(Math.abs(x - 750), 110, 276)) * smooth(z, 15200, 15500);
      heights[k] = Math.min(
        heights[k],
        T.MathUtils.lerp(heights[k], -15 + split * 0.5, quay),
      );
      const cut =
        smooth(x, 708, 845) *
        (1 - smooth(x, 1620, 1830)) *
        smooth(z, 14290, 14490) *
        (1 - smooth(z, 15620, 15865));
      if (cut > 0) {
        const bench = 15538 + (x - 815) * 0.2255 - z;
        heights[k] = T.MathUtils.lerp(
          heights[k],
          bench * 0.5 - 12 + split * 0.6,
          cut,
        );
      }
    }
  // Match the triangulation in terrainMeshes at retaining-wall corners.
  function ground(x, z) {
    const u = clamp((x - x0) / step, 0, nx - 0.001);
    const v = clamp((z - z0) / step, 0, nz - 0.001);
    const i = Math.floor(u),
      j = Math.floor(v);
    const a = u - i,
      b = v - j;
    const lt = heights[index(i, j)],
      rb = heights[index(i + 1, j + 1)];
    return a > b
      ? lt * (1 - a) + rb * b + heights[index(i + 1, j)] * (a - b)
      : lt * (1 - b) + rb * a + heights[index(i, j + 1)] * (b - a);
  }
  // Build out stone banks beneath the inhabited bluffs first. Then cut the
  // streets into them so a higher bank never buries its downhill neighbour.
  function terrace(lot, fill = false) {
    const radius = lot.radius + (fill ? 160 : step * 3.0);
    for (
      let i = Math.max(0, Math.floor((lot.x - radius - x0) / step));
      i <= Math.min(nx, (lot.x + radius - x0) / step);
      i++
    ) {
      for (
        let j = Math.max(0, Math.floor((lot.z - radius - z0) / step));
        j <= Math.min(nz, (lot.z + radius - z0) / step);
        j++
      ) {
        const dx = x0 + i * step - lot.x,
          dz = z0 + j * step - lot.z;
        const u = Math.abs(dx * lot.cos - dz * lot.sin) - lot.length / 2;
        const v = Math.abs(dx * lot.sin + dz * lot.cos) - lot.depth / 2;
        const k = index(i, j);
        if (fill) {
          if (clearance[k] < 18 || lot.frontage) continue;
          const r = Math.hypot(Math.max(u, 0), Math.max(v, 0));
          const bank = lot.y - 20 - 12 * lot.seed - r * 1.08;
          if (bank <= heights[k] || r > 146) continue;
          const x = x0 + i * step,
            z = z0 + j * step;
          if (
            works.some(
              (p) => (x - p.x) ** 2 + (z - p.z) ** 2 < (p.radius + 36) ** 2,
            )
          )
            continue;
          const weight =
            smooth(clearance[k], 18, 87) * (1 - smooth(r, 46, 146));
          heights[k] = Math.max(
            heights[k],
            T.MathUtils.lerp(heights[k], bank, weight),
          );
          continue;
        }
        // Cut below the lowest occupied gallery, including the four
        // samples that interpolate each exposed corner. Fan the rock
        // away from the front, leaving the quay and the riverbed intact.
        const street = dx * lot.sin + dz * lot.cos < 0;
        const border = Math.max(u, v);
        const lip = street ? step * 2.04 : step * Math.SQRT2;
        if (border > lip + 36) continue;
        const drop = lot.frontage
          ? 6
          : street
            ? lot.quay && lot.row < 2
              ? 14
              : 72
            : 13;
        const cut = lot.y - drop + Math.max(0, border - lip) * 1.2;
        heights[k] = Math.min(heights[k], cut);
        lot.bottom = Math.min(lot.bottom, heights[k] - 8);
      }
    }
  }
  const layout = {
    nx,
    nz,
    x0,
    z0,
    heights,
    index,
    distances,
    ground,
    route,
    basins,
    works,
    railCut,
    terrace,
  };
  layouts.set(track, layout);
  return layout;
}

// Use the exact same faces for all accessible rock. Keep remote mountain
// silhouettes out of the physical mesh. Split the valley for frustum culling.
export function terrainMeshes(layout, solids, emit) {
  const { nx, nz, x0, z0, heights, index, distances } = layout;
  const tile = 45;
  for (let j = 0; j < nz; j += tile) {
    for (let i = 0; i < nx; i += tile) {
      const w = Math.min(nx - i, tile),
        h = Math.min(nz - j, tile);
      const positions = [],
        triangles = [];
      for (let b = 0; b <= h; b++) {
        for (let a = 0; a <= w; a++) {
          const k = index(i + a, j + b);
          positions.push(x0 + (i + a) * step, heights[k], z0 + (j + b) * step);
          if (b === h || a === w || (solids && distances[k] > 310)) continue;
          const n = a + b * (w + 1);
          triangles.push(n, n + w + 1, n + w + 2, n, n + w + 2, n + 1);
        }
      }
      if (!triangles.length) continue;
      const geometry = new T.BufferGeometry();
      geometry.setAttribute(
        'position',
        new T.Float32BufferAttribute(positions, 3),
      );
      geometry.setIndex(triangles);
      if (!solids) geometry.computeVertexNormals();
      emit('Ravine / ' + i + '-' + j, geometry);
    }
  }
}
