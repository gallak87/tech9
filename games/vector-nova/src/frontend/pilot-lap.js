import * as T from 'three';
import { assembly, contour, surface } from '../ships/cockpit/pilot-geometry.js';

// The portrait ends at the hem. Continue the suit in jacket millimetres,
// from the compressed hips over the bent knees and down under the dash.
export function fitLap(body, cloth, scale, life) {
  const { add, finish } = assembly(body, life);
  const { sin, cos, PI } = Math;
  const charcoal = new T.Color(0x373842);
  const binding = new T.Color(0x161820);
  const piping = new T.Color(0x94929a);
  function panel(cols, rows, sample) {
    const colors = [];
    const g = surface(cols, rows, (u, v) => {
      const [x, y, z, color, shade] = sample(u, v);
      colors.push(color.r * shade, color.g * shade, color.b * shade);
      return [x, y, z];
    });
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, (uv.getX(i) * cols) / 3, (uv.getY(i) * rows) / 3);
    add(g, cloth);
  }
  // Forward station, height, half breadth, thickness, distance from centre.
  const leg = [
    [6, -316, 94, 90, 75],
    [104, -293, 98, 107, 75],
    [162, -281, 96, 112, 78],
    [231, -248, 91, 106, 86],
    [327, -201, 85, 98, 94],
    [392, -167, 80, 92, 99],
    [448, -143, 76, 86, 108],
    [490, -129, 73, 81, 113],
    [532, -137, 69, 73, 114],
    [561, -170, 63, 78, 114],
    [602, -221, 52, 66, 112],
    [677, -333, 45, 51, 107],
  ];
  for (const side of [-1, 1]) {
    panel(48, 66, (u, v) => {
      const [z, y, w, h, center] = contour(leg, v * (leg.length - 1));
      const a = (u - 0.5) * 2 * PI;
      const seam = Math.round((0.5 - u) * 48 * side);
      const edge = seam === 6 || seam === -5;
      const rib = z > 340 && z < 432 ? 2.3 * cos(0.33 * z) : 0;
      const crease = 1.4 * sin(z / 12 + 3 * sin(a)) + sin(z / 5 + 2 * a);
      const roll = (edge ? -2 : 0) + crease + rib;
      const color =
        seam === 7
          ? piping
          : edge || seam < -5 || seam > 8
            ? binding
            : charcoal;
      const shade = (0.52 + 0.06 * roll) * (0.56 + 0.44 * cos(a));
      return [
        side * center - (w + roll) * sin(a),
        y + (h + roll) * cos(a),
        z,
        color,
        shade,
      ];
    });
  }
  // Padded seat base beneath both legs. The suit runs into the seat
  // at the hips and disappears under the instrument cluster at the knee.
  const width = 205 / scale;
  panel(24, 18, (u, v) => [
    2 * width * (0.5 - u),
    -331 + 73 * v,
    815 * v - 100,
    binding,
    0.35,
  ]);
  for (const side of [-1, 1]) {
    panel(24, 12, (u, v) => [
      side * (width - 9 * sin(v * PI)),
      -332 + v * 312,
      (side > 0 ? u : 1 - u) * 815 - 100,
      binding,
      0.12 + 0.65 * v ** 4,
    ]);
  }
  panel(18, 12, (u, v) => [
    2 * width * (0.5 - u),
    -310 + v * 255,
    703 - v * 75,
    binding,
    0.44,
  ]);
  // The shoulder and waist straps converge at the rotary release.
  for (const side of [-1, 1]) {
    panel(12, 18, (u, v) => {
      const d = (0.5 - u) * side * 46;
      return [
        side * 167 * v,
        -131 - 25 * v - 63 * v ** 4 + d,
        182 - 92 * v ** 3 + d * 0.25,
        binding,
        1.4 - 0.85 * (2 * u - 1) ** 8,
      ];
    });
    panel(10, 12, (u, v) => [
      38 * (u - 0.5) + side * (10 + 86 * v),
      -136 + 66 * v,
      178 - 74 * v ** 1.8 - side * 14 * (u - 0.5),
      charcoal,
      0.78 - 0.42 * (2 * u - 1) ** 8,
    ]);
  }
  const metal = (color) =>
    life.own(
      new T.MeshStandardMaterial({
        color,
        metalness: 0.62,
        roughness: 0.34,
      }),
    );
  const frame = metal(0x22232a);
  const steel = metal(0x909399);
  for (const [radius, depth, offset, material] of [
    [37, 18, -9, frame],
    [32, 5, 2, steel],
    [29, 5, 5, frame],
    [17, 6, 9, steel],
  ]) {
    const part = new T.CylinderGeometry(radius, radius, depth, 32);
    part.translate(0, offset, 0).rotateX(0.93).translate(0, -130, 188);
    add(part, material);
  }
  const release = new T.BoxGeometry(49, 6, 11);
  release.translate(0, 16, 0).rotateX(0.93).translate(0, -130, 188);
  add(release, metal(0xab1f18));
  finish();
}
