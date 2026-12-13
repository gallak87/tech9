import * as T from 'three';

// Radial section in mouth radii, with depth measured forward from the aft
// plane. Separate faces keep the turned lands flat and the bevels cylindrical.
// Close the two cut ends of each shoe so oblique views see actual thickness.
export function driveRing(radius, section, count = 1, duty = 1, phase = 0) {
  const vertices = [],
    normals = [],
    uv = [],
    indices = [];
  const pitch = (Math.PI * 2) / count;
  const steps = Math.max(3, Math.ceil(72 / count));
  // Notched sections can be concave. Triangulate once in profile space
  // and reverse only the closing end of each shoe.
  const cap =
    duty < 1
      ? T.ShapeUtils.triangulateShape(
          section.map(([r, d]) => new T.Vector2(r, d)),
          [],
        )
      : [];
  function vertex(angle, [r, d], radial, along, tangent = 0) {
    const c = Math.cos(angle),
      s = Math.sin(angle);
    vertices.push(c * r * radius, s * r * radius, d * radius);
    normals.push(c * radial - s * tangent, s * radial + c * tangent, along);
    uv.push(angle * radius, (d + r) * radius);
    return vertices.length / 3 - 1;
  }
  // Section runs from the inner lip outwards on the rear face.
  for (let k = 0; k < count; k++) {
    const start = phase + (k - 0.5 * duty) * pitch;
    const end = start + pitch * duty;
    for (let i = 0; i < section.length; i++) {
      const a = section[i],
        b = section[(i + 1) % section.length];
      const dr = b[0] - a[0],
        dz = b[1] - a[1],
        l = Math.hypot(dr, dz);
      for (let j = 0; j <= steps; j++) {
        const u = T.MathUtils.lerp(start, end, j / steps);
        const n = vertex(u, a, dz / l, -dr / l);
        vertex(u, b, dz / l, -dr / l);
        if (j) indices.push(n - 2, n, n - 1, n, n + 1, n - 1);
      }
    }
    if (duty < 1)
      for (const sign of [-1, 1]) {
        const base = vertices.length / 3;
        for (const p of section)
          vertex(sign === 1 ? end : start, p, 0, 0, sign);
        for (const [a, b, c] of cap) {
          indices.push(
            base + a,
            base + (sign === 1 ? c : b),
            base + (sign === 1 ? b : c),
          );
        }
      }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  return g;
}
