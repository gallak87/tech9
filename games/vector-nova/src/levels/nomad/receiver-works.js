import {
  bindConvoyPart,
  bindConvoyHull,
} from '@worldkit/environment/industrial';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { indexedTriangles } from '../../physics/collision-world.js';

// Keep the silhouette above the launch horizon. The derricks are cantilevered
// off the downhill side, leaving the diagonal approach and the whole roof open.
const works = [
  [2, 'Twin bucket elevators', 330, 350],
  [3, 'Brine separators', 310, 355],
  [6, 'Counterweight sheave', 450, 345],
  [10, 'Dispatch bridge', 548, 320],
];
const ivory = 0xd1c8b1,
  zinc = 0x889294,
  blue = 0x293e4c,
  black = 0x162934,
  rust = 0xca5123,
  orange = 0xf48736,
  windows = 0x558999;
export const RECEIVER_VERSION = 'derricks-1';

// Positions are in physical metres relative to the stern, in the carrier
// frame. Only the attachment station takes the hull's longitudinal stretch.
function build(index, h) {
  const parts = [];
  function add(geometry, color) {
    const c = new T.Color(color);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
    geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
    parts.push(geometry);
  }
  function box(x, y, z, w, height, d, c, roll = 0) {
    add(new T.BoxGeometry(w, height, d).rotateZ(roll).translate(x, y, z), c);
  }
  function rod(a, b, r, c, segments = 8) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b);
    const axis = end.clone().sub(start);
    add(
      new T.CylinderGeometry(r, r, axis.length(), segments)
        .applyQuaternion(
          new T.Quaternion().setFromUnitVectors(
            new T.Vector3(0, 1, 0),
            axis.normalize(),
          ),
        )
        .translate(...start.lerp(end, 0.5).toArray()),
      c,
    );
  }
  // Wide foot tied back into the longitudinal armor belt. Outboard access
  // decks, pin bearings and a pair of split legs carry the upper installation.
  box(142, 92, 0, 154, 11, 156, blue);
  box(155, 99, 0, 131, 5, 147, ivory);
  for (const z of [-62, 62]) {
    rod([55, 36, z], [196, 88, z], 10, zinc);
    rod([60, 67, z], [138, 89, z], 6, rust);
    box(80, 64, z, 27, 62, 19, blue);
    box(92, 70, z, 5, 37, 21, orange);
    for (const x of [116, 198]) {
      box(x, 109, z, 37, 24, 29, black);
      const top = x < 150 ? 141 : 181;
      rod([x, 115, z], [top, h - 35, z * 0.52], 10, ivory);
      rod([x + 4, 119, z - 4], [top + 5, h - 35, z * 0.52 - 4], 5, blue);
    }
  }
  const tiers = Math.ceil((h - 156) / 73);
  for (let i = 0; i <= tiers; i++) {
    const t = i / tiers,
      y = 130 + t * (h - 165),
      w = 108 - 37 * t,
      d = 144 - 64 * t;
    box(159, y, 0, w, 7, d, blue);
    box(159, y + 5, 0, w + 3, 3, d + 2, i % 2 ? rust : ivory);
    if (i < tiers) {
      const step = (h - 165) / tiers;
      for (const sign of [-1, 1]) {
        rod(
          [159 - sign * (w / 2 - 13), y, sign * (d / 2 - 10)],
          [159 + sign * (w / 2 - 18), y + step, sign * (d / 2 - 15)],
          4.4,
          zinc,
        );
      }
    }
  }
  if (index === 2) {
    for (const [x, z, alt] of [
      [139, -45, h + 68],
      [201, 30, h + 12],
    ]) {
      box(x, alt / 2 + 50, z, 43, alt - 100, 45, blue);
      box(x, alt / 2 + 56, z - 24, 28, alt - 124, 7, rust);
      for (let y = 135; y < alt - 22; y += 26)
        box(x, y, z - 30, 35, 11, 15, ivory);
      rod([x - 27, alt, z], [x + 27, alt, z], 28, orange, 16);
      rod([x - 29, alt, z], [x + 29, alt, z], 15, black, 12);
      box(x, alt + 32, z, 59, 12, 53, ivory);
    }
  } else if (index === 3) {
    for (const [x, z, alt] of [
      [153, -48, h + 65],
      [211, 10, h + 1],
      [146, 59, h - 65],
    ]) {
      rod([x, 115, z], [x, alt, z], 33, ivory, 16);
      for (let y = 150; y < alt - 40; y += 50)
        rod([x, y, z], [x, y + 6, z], 36, blue, 16);
      rod([x, alt - 40, z], [x, alt, z], 35, rust, 16);
      rod([x, alt, z], [x, alt + 12, z], 31, black, 16);
      rod([x, alt + 10, z], [x, alt + 26, z], 24, zinc, 12);
      rod([x, alt + 18, z], [x, alt + 35, z], 16, blue, 12);
      rod([x + 23, 105, z - 25], [x + 23, alt - 24, z - 25], 5, orange);
    }
  } else if (index === 6) {
    const y = h + 38;
    for (const z of [-45, 40]) {
      rod([113, h - 50, z], [174, y, z], 12, rust);
      rod([205, h - 60, z], [174, y, z], 11, ivory);
    }
    for (const [radius, thick, c] of [
      [91, 10, rust],
      [80, 7, blue],
      [66, 4, ivory],
    ]) {
      add(new T.TorusGeometry(radius, thick, 8, 40).translate(174, y, -8), c);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      rod(
        [174, y, -8],
        [174 + 85 * Math.cos(a), y + 85 * Math.sin(a), -8],
        4,
        zinc,
      );
    }
    rod([174, y, -64], [174, y, 56], 28, blue, 18);
    rod([174, y, -70], [174, y, -60], 22, orange, 18);
    for (const z of [-12, 0]) rod([264, y, z], [239, 142, z], 2.7, black);
    box(234, 143, 0, 40, 84, 64, rust);
  } else {
    // Overhanging, terraced control room. Recessed strips of blue glass
    // run the width of its three galleries, behind pale structural ribs.
    box(166, h / 2 + 45, 0, 43, h - 96, 63, black);
    for (let i = 0; i < 3; i++) {
      const y = h - 90 + i * 44,
        w = 142 + i * 29,
        x = 176 + i * 10;
      box(x, y, 0, w, 23, 102, rust);
      box(x, y + 14, 0, w + 9, 9, 112, ivory);
      box(x, y + 28, 0, w - 8, 20, 90, black);
      box(x, y + 28, -45, w - 18, 13, 3, windows);
      for (let k = -4; k <= 4; k++)
        box(x + (k * (w - 17)) / 9, y + 28, -47, 2, 19, 6, zinc, 0.25);
      box(x, y + 40, 0, w + 17, 6, 116, orange);
    }
    for (const x of [130, 202, 253]) {
      const top = h + (x === 202 ? 142 : 86);
      rod([x, h + 38, 0], [x, top, 0], 5, blue);
      for (let y = h + 63; y < top; y += 26) box(x, y, 0, 32, 4, 9, ivory);
      box(x, top, 0, 8, 13, 8, orange);
    }
  }
  const result = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return result;
}
function pose(carrier, offset) {
  return new T.Matrix4().makeTranslation(0, 0, offset - 380 * carrier.scale.z);
}
export function fitReceiverWorks(track, roots, geometries, materials, finish) {
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.59,
    metalness: 0.27,
  });
  if (finish) {
    bindConvoyPart(material, finish, 'shell');
    bindConvoyHull(material, 'armour');
  }
  materials.add(material);
  for (const [i, name, h, offset] of works) {
    const c = track.carriers[i],
      g = build(i, h);
    g.setAttribute('industrialCoord', g.attributes.position.clone());
    geometries.add(g);
    g.applyMatrix4(
      new T.Matrix4()
        .makeScale(1 / c.scale.x, 1 / c.scale.y, 1 / c.scale.z)
        .multiply(pose(c, offset)),
    );
    const mesh = new T.Mesh(g, material);
    mesh.name = 'Nomad / ' + name;
    mesh.userData.motionGroup = c.id;
    mesh.receiveShadow = true;
    roots.get(c.id).add(mesh);
  }
}
export function receiverTriangles(track) {
  const out = [];
  for (const [i, name, h, offset] of works) {
    const c = track.carriers[i],
      g = build(i, h);
    const matrix = new T.Matrix4()
      .makeRotationFromQuaternion(c.quaternion)
      .setPosition(c.origin)
      .multiply(pose(c, offset));
    out.push(
      ...indexedTriangles(
        g.attributes.position.array,
        g.index.array,
        { id: c.id + '/' + name, kind: 'structure', motionGroup: c.id },
        matrix,
      ),
    );
    g.dispose();
  }
  return out;
}
