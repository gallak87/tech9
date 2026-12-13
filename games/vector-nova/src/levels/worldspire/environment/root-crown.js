import { Matrix4, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  createColumnarRidge,
  finishVeinedObsidian,
} from '@worldkit/environment/landscape';

// The split in the Blender crown is 140 m beyond the gate station along
// the approach axis (cloudfall_roots.py). Bury each new fan in its apron.
// Across, depth, buried foot, summit, half width, half depth, tip drift.
const shoulders = [
  [-277, 45, -595, 249, 139, 109, 89],
  [-187, 35, -452, 336, 96, 86, 74],
  [-141, 0, -189, 215, 69, 73, 46],
  [120, 19, -411, 206, 88, 82, -37],
  [179, 44, -683, 229, 103, 112, -62],
  [241, 73, -786, 4, 118, 125, -44],
];
const geodes = [
  [-150, -38, -186, 183, 29, 39, 13],
  [-229, 0, -278, 194, 23, 28, 32],
  [-85, 3, -189, 92, 20, 28, 8],
  [143, -43, -320, 144, 27, 32, -26],
  [209, 14, -585, 49, 26, 35, -36],
];

export function rootCrownGeometry(track) {
  const gate = track.sample(track.finishDistance - 50);
  const axis = track.sample(track.jumps.at(-1).landingStart).tangent.clone();
  axis.y = 0;
  axis.normalize();
  const up = new Vector3(0, 1, 0);
  const side = new Vector3().crossVectors(up, axis);
  const origin = gate.position.clone().addScaledVector(axis, 140);
  return [shoulders, geodes].map((fan, index) => {
    const jade = index === 1;
    const parts = fan.map(([x, z, base, peak, width, depth, lean], i) => {
      const geometry = createColumnarRidge({
        seed: 413 + i * 37 + index * 601,
        columns: jade ? 5 : 13,
        crown: jade ? 0.62 : 0.53,
      });
      const y = up
        .clone()
        .multiplyScalar(peak - base)
        .addScaledVector(side, lean);
      const matrix = new Matrix4().makeBasis(
        side.clone().multiplyScalar(width),
        y,
        axis.clone().multiplyScalar(depth),
      );
      matrix.setPosition(
        origin
          .clone()
          .addScaledVector(side, x)
          .addScaledVector(up, base)
          .addScaledVector(axis, z),
      );
      return geometry.applyMatrix4(matrix);
    });
    const geometry = mergeGeometries(parts);
    for (const p of parts) p.dispose();
    return geometry;
  });
}

export function addRootCrown(root, track, grain, exposure) {
  rootCrownGeometry(track).forEach((geometry, i) => {
    const material = new MeshStandardMaterial({ vertexColors: true });
    finishVeinedObsidian(material, grain, exposure, { jade: i === 1 });
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = i ? 'Root Gate / jade hearts' : 'Root Gate / folded shoulders';
    root.add(mesh);
  });
}
