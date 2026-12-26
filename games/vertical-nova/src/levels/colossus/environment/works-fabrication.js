import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { beveledBoxGeometry } from '@worldkit/environment/industrial';

export const v = (...xyz) => new T.Vector3(...xyz);
export const tau = Math.PI * 2;

// Each moving assembly borrows the works finishes. Bake in its own frame so
// the rolled plate, joints and lathing stay registered throughout the cycle.
export function fabricate(materials, label, recipe) {
  const batches = new Map();
  function add(kind, g, at = [0, 0, 0], rotation) {
    if (kind === 'machined')
      g.setAttribute('industrialCoord', g.attributes.position.clone());
    if (rotation) g.applyQuaternion(rotation);
    g.translate(...at);
    const flat = g.index ? g.toNonIndexed() : g;
    if (flat !== g) g.dispose();
    if (!batches.has(kind)) batches.set(kind, []);
    batches.get(kind).push(flat);
  }
  function box(kind, size, at, bevel = 0, turn = 0) {
    const g = bevel
      ? beveledBoxGeometry(...size, bevel)
      : new T.BoxGeometry(...size);
    add(kind, g.rotateZ(turn), at);
  }
  function beam(kind, a, b, width, depth = width) {
    const start = v(...a),
      end = v(...b),
      delta = end.clone().sub(start);
    add(
      kind,
      new T.BoxGeometry(width, delta.length(), depth),
      start.lerp(end, 0.5).toArray(),
      new T.Quaternion().setFromUnitVectors(v(0, 1, 0), delta.normalize()),
    );
  }
  function pin(kind, radius, length, at, axis = 'z', n = 16) {
    const q =
      axis === 'y'
        ? null
        : new T.Quaternion().setFromAxisAngle(
            axis === 'x' ? v(0, 0, 1) : v(1, 0, 0),
            Math.PI / 2,
          );
    add(kind, new T.CylinderGeometry(radius, radius, length, n), at, q);
  }
  function ring(kind, inner, outer, depth, z = 0, n = 64) {
    const profile = [
      [inner, -depth / 2],
      [outer, -depth / 2],
      [outer, depth / 2],
      [inner, depth / 2],
      [inner, -depth / 2],
    ];
    const g = new T.LatheGeometry(
      profile.map(([r, h]) => new T.Vector2(r, h)),
      n,
    );
    add(kind, g.rotateX(Math.PI / 2), [0, 0, z]);
  }
  function plate(kind, outline, depth, at, turn = 0) {
    const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)));
    const g = new T.ExtrudeGeometry(shape, { bevelEnabled: false, depth });
    add(kind, g.translate(0, 0, -depth / 2).rotateZ(turn), at);
  }
  recipe({ add, box, beam, pin, ring, plate });
  const root = new T.Group();
  root.name = 'Colossus / ' + label;
  for (const [kind, parts] of batches) {
    const mesh = new T.Mesh(mergeGeometries(parts), materials[kind]);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = root.name + ' / ' + kind;
    root.add(mesh);
    for (const part of parts) part.dispose();
  }
  return root;
}

// Copies of a wheel segment rotate together. One draw per material, with
// local bounding spheres for the copies rotating through the sun frustum.
export function repeat(parent, prototype, transforms) {
  for (const mesh of prototype.children) {
    const copies = new T.InstancedMesh(
      mesh.geometry,
      mesh.material,
      transforms.length,
    );
    copies.name = mesh.name;
    copies.castShadow = copies.receiveShadow = true;
    transforms.forEach((m, i) => copies.setMatrixAt(i, m));
    copies.computeBoundingSphere();
    parent.add(copies);
  }
}
