import * as T from 'three';

// Append the aperture to the unlit paint batch. Its triangles come last so
// the draw range can drop them while leaving the road symbol intact.
export function appendLowGate(geometry, device, basis, stroke) {
  const w = device.width / 2;
  const positions = [],
    normals = [],
    coords = [];
  const point = new T.Vector3();
  const normal = new T.Vector3(0, 0, -1).transformDirection(basis);
  function path(points, width = 0.075) {
    for (let i = 1; i < points.length; i++) {
      const corners = stroke(points[i - 1], points[i], width);
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const [x, y] = corners[k];
        point.set(x, y, 0).applyMatrix4(basis);
        positions.push(point.x, point.y, point.z);
        normals.push(normal.x, normal.y, normal.z);
        coords.push(device.lateral + x, device.distance);
      }
    }
  }
  if (device.type === 'aegis') {
    path(
      [
        [-w, 0.16],
        [-w, 2.85],
        [-w * 0.68, 4],
        [0, 4.4],
        [w * 0.68, 4],
        [w, 2.85],
        [w, 0.16],
      ],
      0.14,
    );
    const radius = 0.65;
    for (let row = -1; row <= 1; row++) {
      const step = Math.sqrt(3) * radius;
      for (let x = row ? 0.5 * step : 0; x < w - step / 2; x += step)
        for (const cx of x ? [x, -x] : [0])
          path(
            Array.from({ length: 7 }, (_, i) => [
              cx + radius * Math.sin((i * Math.PI) / 3),
              2.05 + row * 1.5 * radius + radius * Math.cos((i * Math.PI) / 3),
            ]),
            0.049,
          );
    }
  } else {
    for (const side of [-1, 1])
      path(
        [
          [side * w, 0.16],
          [side * w, 2.8],
        ],
        0.16,
      );
    if (device.type === 'repulsor') {
      for (const r of [0.48, 1.53, 1.79])
        path(
          Array.from({ length: 25 }, (_, i) => [
            r * Math.cos((i * Math.PI) / 12),
            2.24 + r * Math.sin((i * Math.PI) / 12),
          ]),
        );
      for (const side of [-1, 1])
        path([
          [side * w, 2.24],
          [side * 1.79, 2.24],
        ]);
    } else if (device.type === 'arc') {
      for (const side of [-1, 1])
        path(
          [
            [-w, 1.8],
            [-w * 0.42, 1.8 + side * 0.65],
            [-w * 0.52, 1.8 + side * 0.23],
            [w * 0.12, 1.8 + side * 0.67],
            [w * 0.03, 1.8 + side * 0.11],
            [w * 0.62, 1.8 + side * 0.54],
            [w, 1.8],
          ],
          0.12,
        );
    } else {
      for (let k = 0; k < 3; k++)
        path(
          Array.from({ length: 21 }, (_, i) => [
            (i / 10 - 1) * w,
            1.82 + 0.78 * Math.sin(i * 0.54 + 2.094 * k),
          ]),
          0.095,
        );
    }
  }
  for (const [key, extra] of Object.entries({
    position: positions,
    normal: normals,
    roadCoord: coords,
  })) {
    const { array, itemSize } = geometry.getAttribute(key);
    const combined = new Float32Array(array.length + extra.length);
    combined.set(array);
    combined.set(extra, array.length);
    geometry.setAttribute(key, new T.BufferAttribute(combined, itemSize));
  }
  geometry.computeBoundingSphere();
}
