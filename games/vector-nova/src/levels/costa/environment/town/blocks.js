import * as T from 'three';
import { COPPI, PIETRA } from './masonry.js';

// A block of lots shares one draw. Each authoring frame has its façade at +Z,
// with zero height at the sun deck. Bake flat normals for sharp masonry edges.
const pigments = new Map();
function pigment(hex) {
  if (!pigments.has(hex)) pigments.set(hex, new T.Color(hex));
  return pigments.get(hex);
}

export function townBlock() {
  const positions = [],
    normals = [],
    colors = [],
    coords = [],
    indices = [];
  let ox, oy, oz, cs, sn;
  function place(lot) {
    ox = lot.x;
    oy = lot.y;
    oz = lot.z;
    cs = lot.cs;
    sn = lot.sn;
  }
  const ab = new T.Vector3(),
    ac = new T.Vector3();
  function face(a, b, c, d, paint, finish = 0, columns = 1, stories = 1, uv) {
    ab.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    ac.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    ab.cross(ac).normalize();
    const nx = Math.round((cs * ab.x + sn * ab.z) * 127);
    const ny = Math.round(ab.y * 127);
    const nz = Math.round((cs * ab.z - sn * ab.x) * 127);
    const p = pigment(paint),
      r = Math.round(p.r * 255),
      g = Math.round(p.g * 255),
      l = Math.round(p.b * 255);
    function vertex([x, y, z], i, u, v) {
      positions.push(ox + cs * x + sn * z, oy + y, oz + cs * z - sn * x);
      normals.push(nx, ny, nz);
      colors.push(r, g, l);
      if (uv) coords.push(uv[2 * i], uv[2 * i + 1], finish);
      else coords.push(u, v, finish);
    }
    const start = positions.length / 3;
    vertex(a, 0, 0, 0);
    vertex(b, 1, columns, 0);
    vertex(c, 2, columns, stories);
    indices.push(start, start + 1, start + 2);
    if (d) {
      vertex(d, 3, 0, stories);
      indices.push(start, start + 2, start + 3);
    }
  }

  function box(
    x,
    y,
    z,
    width,
    h,
    depth,
    paint,
    finish = 0,
    stories = 1,
    cols = 1,
    sideCols = 1,
    cap = true,
    underside = false,
  ) {
    const a = x - width * 0.5,
      b = x + width * 0.5,
      back = z - depth * 0.5,
      front = z + depth * 0.5,
      H = y + h;
    const stone = finish === PIETRA;
    if (stone) {
      cols = width;
      sideCols = depth;
      stories = h;
    }
    face(
      [a, y, front],
      [b, y, front],
      [b, H, front],
      [a, H, front],
      paint,
      finish,
      cols,
      stories,
    );
    face(
      [b, y, back],
      [a, y, back],
      [a, H, back],
      [b, H, back],
      paint,
      finish,
      cols,
      stories,
    );
    face(
      [b, y, front],
      [b, y, back],
      [b, H, back],
      [b, H, front],
      paint,
      finish,
      sideCols,
      stories,
    );
    face(
      [a, y, back],
      [a, y, front],
      [a, H, front],
      [a, H, back],
      paint,
      finish,
      sideCols,
      stories,
    );
    if (cap)
      face(
        [a, H, front],
        [b, H, front],
        [b, H, back],
        [a, H, back],
        paint,
        stone ? PIETRA : 0,
        width,
        depth,
      );
    if (underside)
      face([a, y, back], [b, y, back], [b, y, front], [a, y, front], paint);
  }

  // Four hipped planes with the ridge following the longer axis. Texture
  // coordinates measure from the gutter, so clay pans face down-slope.
  function roof(x, y, z, w, d, h, tile) {
    const hw = w * 0.5,
      hd = d * 0.5;
    const rw = Math.max(0, (w - d) * 0.5),
      rd = Math.max(0, (d - w) * 0.5);
    for (let i = 0; i < 4; i++) {
      const s = i < 2 ? 1 : -1;
      const u = i % 2 ? hd : hw;
      const v = i % 2 ? hw : hd;
      const ridge = i % 2 ? rd : rw;
      const rise = Math.hypot(Math.min(hw, hd), h);
      const point = (a, b, t) => [
        x + s * (i % 2 ? b : a),
        y + t,
        z + s * (i % 2 ? -a : b),
      ];
      face(
        point(-u, v, 0),
        point(u, v, 0),
        point(ridge, v - u + ridge, h),
        ridge ? point(-ridge, 0, h) : null,
        tile,
        COPPI,
        1,
        1,
        [-u, 0, u, 0, ridge, rise, -ridge, rise],
      );
    }
  }

  // Lathed campanile, fluted drum, dome or clipped foliage profile.
  function turn(x, y, z, rings, facets, paint, finish = 0) {
    const vertex = (angle, [r, h]) => [
      x + r * Math.sin(angle),
      y + h,
      z + r * Math.cos(angle),
    ];
    for (let i = 0; i < facets; i++) {
      const a = (i * 2 * Math.PI) / facets,
        b = ((i + 1) * 2 * Math.PI) / facets;
      for (let k = 1; k < rings.length; k++) {
        const l = rings[k - 1],
          u = rings[k];
        const v = l[1] / rings.at(-1)[1],
          t = u[1] / rings.at(-1)[1];
        face(
          vertex(a, l),
          vertex(b, l),
          vertex(b, u),
          u[0] === 0 ? null : vertex(a, u),
          paint,
          finish,
          1,
          1,
          [
            i / facets,
            v,
            (i + 1) / facets,
            v,
            (i + 1) / facets,
            t,
            i / facets,
            t,
          ],
        );
      }
    }
  }
  function mesh(material, name) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new T.Int8BufferAttribute(normals, 3, true));
    geo.setAttribute('town', new T.Float32BufferAttribute(coords, 3));
    geo.setAttribute('color', new T.Uint8BufferAttribute(colors, 3, true));
    geo.setIndex(indices);
    const block = new T.Mesh(geo, material);
    block.name = name;
    block.matrixAutoUpdate = false;
    block.castShadow = block.receiveShadow = true;
    return block;
  }
  return { place, box, face, roof, turn, mesh };
}
