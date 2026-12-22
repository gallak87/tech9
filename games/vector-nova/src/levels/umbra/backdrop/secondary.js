import * as T from 'three';
import { buildThreeTowers } from '../environment/towers.js';

// A faint second image of the return curves around the photon rim. Warp
// individual vertices of the real tower assembly into polar coordinates;
// never refract the driving surface, landing beacons or instruments.
export function secondaryImage(radius) {
  const positions = [],
    colors = [];
  const block = new T.BoxGeometry(1, 1, 1, 4, 2, 1);
  const palette = {
    cold: [0.31, 0.62, 1.35],
    warm: [1.95, 0.88, 0.23],
    stone: [0.19, 0.21, 0.27],
    iron: [0.018, 0.024, 0.033],
    brass: [0.57, 0.31, 0.11],
  };
  function emit(finish, center, size, rotation = [0, 0, 0]) {
    const transform = new T.Matrix4().compose(
      new T.Vector3(...center),
      new T.Quaternion().setFromEuler(new T.Euler(...rotation)),
      new T.Vector3(...size),
    );
    const v = new T.Vector3();
    for (const i of block.index.array) {
      v.fromBufferAttribute(block.attributes.position, i).applyMatrix4(
        transform,
      );
      const angle = 2.57 - v.x / 365;
      const r = radius * 2.12 + v.y * 0.7 + v.z * 0.18;
      positions.push(Math.cos(angle) * r, Math.sin(angle) * r, v.z);
      const edge = 1 - T.MathUtils.smoothstep(Math.abs(v.x), 200, 346);
      const normal = block.attributes.normal;
      const taper =
        edge *
        (0.7 +
          normal.getY(i) * 0.32 +
          normal.getZ(i) * 0.3 +
          normal.getX(i) * 0.13);
      colors.push(...palette[finish].map((c) => c * taper));
    }
  }
  buildThreeTowers(emit, true);
  for (let i = -17; i <= 17; i++) {
    emit('iron', [i * 19, -28, 75], [19.5, 13, 46]);
    emit('cold', [i * 19, -21, 98], [18.3, 2.1, 2]);
    emit('warm', [i * 19, -32, 98], [15, 1.4, 2]);
  }
  block.dispose();
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const material = new T.MeshBasicMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: true,
    forceSinglePass: true,
  });
  const image = new T.Mesh(geometry, material);
  image.name = 'Umbra / secondary image of the three towers';
  image.renderOrder = -976;
  return image;
}
