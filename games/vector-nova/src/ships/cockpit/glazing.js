import * as T from 'three';
import { designAspect, slope } from './construction.js';

// Only the periphery catches a reflection. Cut out the sight line so the
// centre of the road stays clear even on circuits with very bright skies.
export function windscreen(lifetime) {
  const geometry = lifetime.own(new T.PlaneGeometry(2, 2, 32, 16));
  const { position } = geometry.attributes;
  const colors = [];
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i);
    const r = x * x + 0.62 * y * y;
    const d = 1.09 - 0.203 * r - 0.114 * y;
    const opacity = T.MathUtils.smoothstep(r, 0.28, 1.2);
    position.setXYZ(
      i,
      x * designAspect * 1.12 * d * slope,
      y * 1.13 * d * slope,
      -d,
    );
    colors.push(0.77, 0.89, 1, opacity * 0.155);
  }
  const indices = [];
  for (let j = 0; j < geometry.index.count; j += 3) {
    const tri = geometry.index.array.subarray(j, j + 3);
    if (tri.some((i) => colors[4 * i + 3] > 0)) indices.push(...tri);
  }
  geometry.setIndex(indices);
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 4));
  geometry.computeVertexNormals();
  const material = lifetime.own(
    new T.MeshStandardMaterial({
      color: 0xb3cce6,
      metalness: 0.98,
      roughness: 0.105,
      envMapIntensity: 1.45,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
    }),
  );
  const glass = new T.Mesh(geometry, material);
  glass.name = 'Laminated canopy';
  return glass;
}
