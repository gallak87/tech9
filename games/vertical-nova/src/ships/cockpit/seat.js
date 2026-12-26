import * as T from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { assembly } from './pilot-geometry.js';

export { dressYoke } from './yoke.js';

// Pebbled leather with the same grain in the diffuse and relief, 48 mm
// repeat. The seat's lit edge should stay soft beside a polished shell.
function leather(life) {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  let seed = 392;
  for (let i = 0; i < pixels.length; i += 4) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const l = 48 + 0.8 * (seed >>> 24);
    pixels.set([l, l, l, 255], i);
  }
  const map = life.own(new T.DataTexture(pixels, size, size));
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return life.own(
    new T.MeshStandardMaterial({
      color: 0x27282c,
      roughness: 0.66,
      map,
      bumpMap: map,
      bumpScale: 0.00034,
    }),
  );
}

// The seat curves forward around the ribs and recedes behind the helmet.
// All parts follow this same tool surface in the jacket's millimetres.
function seatDepth(x, y) {
  return (
    -145 +
    (115 - y) * 0.14 +
    0.00113 * x * x +
    0.000009 * Math.max(0, Math.abs(x) - 100) ** 3 -
    11 * T.MathUtils.smoothstep(Math.abs(x), 122, 184)
  );
}

function bucket() {
  const outline = new T.Shape();
  outline.moveTo(-201, -360);
  outline.lineTo(201, -360);
  outline.bezierCurveTo(226, -360, 207, -145, 252, -27);
  outline.bezierCurveTo(279, 66, 224, 85, 171, 156);
  outline.bezierCurveTo(138, 208, 135, 267, 101, 302);
  outline.bezierCurveTo(77, 326, -77, 326, -101, 302);
  outline.bezierCurveTo(-135, 267, -138, 208, -171, 156);
  outline.bezierCurveTo(-224, 85, -279, 66, -252, -27);
  outline.bezierCurveTo(-207, -145, -226, -360, -201, -360);
  for (const side of [-1, 1]) {
    const hole = new T.Path();
    hole.moveTo(106 * side, 62);
    hole.bezierCurveTo(63 * side, 72, 77 * side, 106, 87 * side, 154);
    hole.bezierCurveTo(99 * side, 202, 122 * side, 197, 145 * side, 167);
    hole.lineTo(183 * side, 108);
    hole.bezierCurveTo(208 * side, 66, 201 * side, 34, 166 * side, 46);
    hole.closePath();
    outline.holes.push(hole);
  }
  return outline;
}

export function fitSeat(body, life, trim) {
  const seat = new T.Group();
  seat.name = 'Seat';
  body.add(seat);
  const { add, tube, finish } = assembly(seat, life);
  const coat = (color, roughness, metalness) =>
    life.own(new T.MeshStandardMaterial({ color, roughness, metalness }));
  const frame = coat(0x272a30, 0.32, 0.59);
  const seal = coat(0x101115, 0.74, 0.11);
  const metal = coat(0x3c4149, 0.28, 0.86);
  const thread = coat(new T.Color(0x63626c).lerp(trim, 0.09), 0.75, 0);
  const upholstery = leather(life);

  // Subdivide before forming the blank so the front and stitched edge
  // follow the same curve, including the return through each belt opening.
  function pad(shape, bevel, depth, front, material) {
    const blank = new T.ExtrudeGeometry(shape, {
      curveSegments: 8,
      depth,
      bevelSegments: 5,
      bevelThickness: bevel,
      bevelSize: bevel,
    });
    blank.deleteAttribute('normal');
    blank.deleteAttribute('uv');
    const cut = new TessellateModifier(68, 8).modify(blank);
    blank.dispose();
    const g = mergeVertices(cut);
    cut.dispose();
    const { position } = g.attributes;
    const uv = [];
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i);
      const y = position.getY(i);
      const z = position.getZ(i) - bevel - depth + front;
      position.setZ(i, seatDepth(x, y) + z);
      uv.push((x + Math.tanh(x / 40) * z * 0.82) / 48, y / 48);
    }
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    add(g, material);
  }
  const outline = bucket();
  pad(outline, 16, 13, 0, upholstery);
  pad(outline, 12, 4, -38, frame);

  const cushion = new T.Shape();
  cushion.moveTo(0, 85);
  cushion.bezierCurveTo(57, 85, 51, 128, 57, 181);
  cushion.bezierCurveTo(62, 226, 105, 253, 73, 290);
  cushion.bezierCurveTo(53, 312, -53, 312, -73, 290);
  cushion.bezierCurveTo(-105, 253, -62, 226, -57, 181);
  cushion.bezierCurveTo(-51, 128, -57, 85, 0, 85);
  pad(cushion, 14, 8, 25, upholstery);

  // Roll the seam around the outside shoulder and across the crown.
  // Follow the actual 16 mm bevel so that the welt sits in the leather.
  const edge = new T.CurvePath();
  edge.curves = outline.curves.slice(1);
  function seam(t, d) {
    const { x, y } = edge.getPoint(t);
    const tangent = edge.getTangent(t);
    const px = x + d * tangent.y;
    const py = y - d * tangent.x;
    return [px, py, seatDepth(px, py) + Math.sqrt(256 - d * d) - 16];
  }
  tube(
    seal,
    Array.from({ length: 111 }, (_, i) => seam(i / 110, 7)),
    1.35,
  );
  const count = Math.ceil(edge.getLength() / 5.2);
  const stitches = [];
  const triangles = [];
  for (let i = 0; i < count; i++) {
    for (const t of [i / count, (i + 0.68) / count])
      for (const d of [3.2, 4.1]) {
        const [x, y, z] = seam(t, d);
        stitches.push(x, y, z + 1);
      }
    const a = i * 4;
    triangles.push(a, a + 1, a + 3, a, a + 3, a + 2);
  }
  const stitching = new T.BufferGeometry();
  stitching.setIndex(triangles);
  stitching.setAttribute('position', new T.Float32BufferAttribute(stitches, 3));
  stitching.computeVertexNormals();
  add(stitching, thread);

  // Match the fall across the shoulder to the harness in jacket.js.
  for (const side of [-1, 1]) {
    tube(
      metal,
      [
        [94, 73, -6],
        [94, 99, 3],
        [101, 106, 4],
        [125, 102, 5],
        [150, 96, 4],
        [156, 88, 3],
        [156, 57, -6],
      ].map(([x, y, z]) => [x * side, y, seatDepth(x, y) + z]),
      3.1,
    );
  }
  finish();
  return seat;
}
