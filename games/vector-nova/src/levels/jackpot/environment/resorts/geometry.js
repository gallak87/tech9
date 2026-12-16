import * as T from 'three';
import { BRASS, NEON, PLASTER, ROOM, ROOF, SKYLINE } from './facade.js';

// One opaque batch per district. Each hotel works in its own coordinate
// system, with its main entrance facing +Z. Only facade vertices are duplicated
// at the eaves so the stone, roof and glazing can use distinct finishes.
export function createBlock() {
  const position = [],
    normal = [],
    uv = [],
    finish = [],
    indices = [];
  let ox, oz, cs, sn;
  function lot(x, z, angle) {
    ox = x;
    oz = z;
    cs = Math.cos(angle);
    sn = Math.sin(angle);
  }

  function vertex(x, y, z, nx, ny, nz, u, v, paint, kind) {
    position.push(ox + x * cs + z * sn, y, oz + z * cs - x * sn);
    normal.push(nx * cs + nz * sn, ny, nz * cs - nx * sn);
    uv.push(u, v);
    finish.push(paint.r, paint.g, paint.b, kind);
  }

  // A rounded plan eased back at the centre for the concave hotel wings.
  function plan(x, z, width, depth, radius, bow, resolution) {
    const w = width / 2;
    const d = depth / 2;
    const r = Math.min(w, d, radius);
    const points = [];
    function add(u, v) {
      points.push([x + u, z + v + bow * ((u * u) / (w * w))]);
    }
    if (r <= 0) {
      add(-w, d);
      add(w, d);
      add(w, -d);
      add(-w, -d);
    } else {
      const steps = Math.abs(bow) > 0.1 ? 7 : 1;
      for (let side = 0; side < 4; side++) {
        const a = side < 2 ? 1 : -1;
        const b = side % 3 ? -1 : 1;
        if (side % 2 === 0)
          for (let i = 1; i < steps; i++)
            add(a * (w - r) * ((2 * i) / steps - 1), b * d);
        for (let i = 0; i <= resolution; i++) {
          const theta = ((side + i / resolution) * Math.PI) / 2;
          add(
            a * (w - r) + r * Math.sin(theta),
            b * (d - r) + r * Math.cos(theta),
          );
        }
      }
    }
    return points;
  }

  function cap(points, x, y, z, paint, up = 1) {
    const offset = position.length / 3;
    vertex(x, y, z, 0, up, 0, 0, 0, paint, ROOF);
    for (const [px, pz] of points)
      vertex(px, y, pz, 0, up, 0, px - x, pz - z, paint, ROOF);
    for (let i = 0; i < points.length; i++) {
      const a = offset + 1 + i;
      const b = offset + 1 + ((i + 1) % points.length);
      if (up === 1) indices.push(offset, a, b);
      else indices.push(offset, b, a);
    }
  }

  function wall(points, y, h, paint, kind) {
    const tiled = kind === ROOM || kind === SKYLINE || kind === PLASTER;
    const topV = tiled ? h : 1;
    // Continue the room and lamp spacing around each rounded corner.
    let u = 0;
    for (let i = 0; i < points.length; i++) {
      const [x, z] = points[i];
      const [bx, bz] = points[(i + 1) % points.length];
      const dx = bx - x,
        dz = bz - z;
      const w = Math.hypot(dx, dz);
      if (w < 0.0001) continue;
      const nx = -dz / w,
        nz = dx / w;
      const base = position.length / 3;
      vertex(x, y, z, nx, 0, nz, u, 0, paint, kind);
      vertex(bx, y, bz, nx, 0, nz, u + w, 0, paint, kind);
      vertex(bx, y + h, bz, nx, 0, nz, u + w, topV, paint, kind);
      vertex(x, y + h, z, nx, 0, nz, u, topV, paint, kind);
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      u += w;
    }
  }

  function tier(
    x,
    z,
    w,
    d,
    r,
    y,
    h,
    paint,
    kind = PLASTER,
    bow = 0,
    steps = 2,
    roof = paint,
  ) {
    const corners = plan(x, z, w, d, r, bow, steps);
    wall(corners, y, h, paint, kind);
    cap(corners, x, y + h, z + bow * 0.45, roof);
  }
  function cornice(
    x,
    z,
    w,
    d,
    r,
    y,
    h,
    paint,
    kind = BRASS,
    bow = 0,
    steps = 2,
  ) {
    const corners = plan(x, z, w, d, r, bow, steps);
    wall(corners, y, h, paint, kind);
    cap(corners, x, y + h, z + bow * 0.45, roofPaint);
    cap(corners, x, y, z + bow * 0.45, soffitPaint, -1);
  }

  // Flush-grazing profiles do not light through opaque walls. A sign is
  // rooted in the front skin or fastened to uprights behind its rim.
  function line(ax, ay, bx, by, z, width, paint, kind = NEON) {
    const dx = bx - ax,
      dy = by - ay,
      len = Math.hypot(dx, dy);
    if (len < 0.001) return;
    const rx = (-dy * width * 0.5) / len,
      ry = (dx * width * 0.5) / len;
    const a = position.length / 3;
    vertex(ax - rx, ay - ry, z, 0, 0, 1, 0, 0, paint, kind);
    vertex(bx - rx, by - ry, z, 0, 0, 1, len, 0, paint, kind);
    vertex(bx + rx, by + ry, z, 0, 0, 1, len, 1, paint, kind);
    vertex(ax + rx, ay + ry, z, 0, 0, 1, 0, 1, paint, kind);
    indices.push(a, a + 1, a + 2, a, a + 2, a + 3);
  }
  function facet(a, b, c, paint, kind = BRASS) {
    const ab = new T.Vector3().subVectors(b, a);
    const ac = new T.Vector3().subVectors(c, a);
    const normal = ab.cross(ac).normalize();
    const start = position.length / 3;
    for (const p of [a, b, c])
      vertex(
        p.x,
        p.y,
        p.z,
        normal.x,
        normal.y,
        normal.z,
        p === b ? 1 : 0,
        p === c ? 1 : 0,
        paint,
        kind,
      );
    indices.push(start, start + 1, start + 2);
  }

  function mesh(material, name) {
    const geometry = new T.BufferGeometry();
    for (const [id, values, stride] of [
      ['position', position, 3],
      ['normal', normal, 3],
      ['uv', uv, 2],
      ['finish', finish, 4],
    ])
      geometry.setAttribute(id, new T.Float32BufferAttribute(values, stride));
    geometry.setIndex(indices);
    const object = new T.Mesh(geometry, material);
    object.name = name;
    object.matrixAutoUpdate = false;
    return object;
  }
  return { lot, tier, cornice, line, facet, mesh };
}

const roofPaint = new T.Color('#705966');
const soffitPaint = new T.Color('#573143');
