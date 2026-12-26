import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { crossingFrame } from './crossing-frame.js';
import { indexedTriangles } from '../../../physics/collision-world.js';
import { finishZephyrMaterial } from './materials.js';

function pierGeometry(track, index) {
  const first = index === 0;
  const { point, yaw } = crossingFrame(track, index);
  const stones = [],
    metal = [];
  const block = new T.BoxGeometry();
  const rotation = new T.Quaternion().setFromAxisAngle(
    new T.Vector3(0, 1, 0),
    yaw,
  );
  const box = (x, y, z, w, h, d, parts = stones) => {
    parts.push(
      block
        .clone()
        .applyMatrix4(
          new T.Matrix4().compose(
            point(x, y, z),
            rotation,
            new T.Vector3(w, h, d),
          ),
        ),
    );
  };
  const jump = track.jumps[index];
  const start = jump.gap;
  const floor = jump.landingY - jump.takeoffY;
  // The carved collar behind the broken rose is a real, open annulus.
  // Broken tracery and the stained glass sit outboard of its inner edge.
  if (first) {
    for (const [r, w, depth, z, parts] of [
      [43, 2.2, 5, 131, metal],
      [44, 3, 3.4, 134, stones],
      [46, 2, 6, 132, metal],
    ]) {
      const g = new T.TorusGeometry(r, w / 2, 8, 80);
      g.scale(1, 1, depth / w)
        .rotateY(yaw)
        .translate(...point(0, -8, z));
      parts.push(g);
    }
    for (const side of [-1, 1]) {
      box(side * 88, -92, 142, 45, 87, 65);
      box(side * 88, -59, 142, 49, 6, 68, metal);
      box(side * 88, -133, 142, 55, 10, 76);
    }
  }
  // The undercroft extends across the hollow below each receiving deck.
  // A ship that misses lands against masonry, never on an invisible extension.
  const bays = first ? 7 : 8;
  const pitch = first ? 72 : 84;
  const width = first ? 54 : 68;
  box(
    0,
    floor - 46,
    start + (pitch * bays) / 2,
    2 * width + 23,
    14,
    pitch * bays,
  );
  for (const side of [-1, 1]) {
    const x = width * side;
    box(x, floor - 35, start + (pitch * bays) / 2, 26, 18, pitch * bays);
    for (let i = 0; i < bays; i++) {
      const z = start + pitch * (i + 0.5);
      box(x, floor - 7, z, 15, 47, 19);
      box(x, floor + 16, z, 19, 5, 23);
      box(x, floor + 19, z, 21, 1.4, 25, metal);
      box(x, floor - 24, z, 22, 6, 25);
      for (const shift of [-6, 6])
        box(x - side * 7, floor - 2, z + shift, 4, 41, 4);
    }
  }
  block.dispose();
  return [stones, metal].map((parts) => {
    const geometry = mergeGeometries(parts);
    parts.forEach((g) => g.dispose());
    return geometry;
  });
}

export function zephyrSceneryTriangles(track) {
  const faces = [];
  for (const i of [0, 1]) {
    for (const geometry of pierGeometry(track, i)) {
      const id = i === 0 ? 'broken-rose' : 'choir-undercroft';
      faces.push(
        ...indexedTriangles(
          geometry.attributes.position.array,
          geometry.index.array,
          { id, kind: 'structure' },
        ),
      );
      geometry.dispose();
    }
  }
  return faces;
}

export function createArrivalMasonry(track, stoneTexture) {
  const group = new T.Group();
  group.name = 'Zephyr / rose archivolt and receiving undercrofts';
  const stone = new T.MeshStandardMaterial({
    name: 'Zephyr / arrival limestone',
    color: '#ada290',
    roughness: 0.83,
  });
  const bronze = new T.MeshStandardMaterial({
    name: 'Zephyr / arrival bronze',
    color: '#b29260',
    metalness: 0.64,
    roughness: 0.38,
  });
  finishZephyrMaterial(stone, { stoneTexture });
  finishZephyrMaterial(bronze);
  for (const index of [0, 1]) {
    const geometries = pierGeometry(track, index);
    for (const i of [0, 1]) {
      const mesh = new T.Mesh(geometries[i], i === 0 ? stone : bronze);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  return group;
}
