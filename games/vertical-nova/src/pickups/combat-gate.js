import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Keep the footprint in road coordinates so the glyph follows banked decks.
// Three lit bars on each shoulder echo the three charges in the HUD.
export function arcMarkings(device) {
  const half = device.width / 2;
  const length = device.length / 2;
  const shapes = [
    [
      [-0.48, 0.1],
      [0.02, 0.1],
      [0.48, 0.78],
      [-0.1, 0.78],
    ],
    [
      [-0.6, -0.1],
      [0.37, -0.1],
      [0.6, 0.1],
      [-0.48, 0.1],
    ],
    [
      [-0.45, -0.8],
      [0.37, -0.1],
      [-0.02, -0.1],
    ],
  ];
  for (const side of [-1, 1]) {
    for (const s of [-0.34, 0, 0.34]) {
      shapes.push([
        [0.69 * side, s - 0.1],
        [0.82 * side, s - 0.02],
        [0.82 * side, s + 0.15],
        [0.69 * side, s + 0.07],
      ]);
    }
  }
  return shapes.map((shape) =>
    shape.map(([x, z]) => [
      device.lateral + x * half,
      device.distance + z * length,
    ]),
  );
}

// Open throat, with the capacitor stacks entirely outside the pickup width.
export function buildCombatPosts(
  group,
  track,
  device,
  projector,
  height,
  dark,
  white,
  signal,
) {
  const parts = new Map([
    [dark, []],
    [white, []],
    [signal, []],
  ]);
  for (const side of [-1, 1]) {
    const x = device.lateral + side * (device.width / 2 + 0.46);
    const frame =
      projector.frame?.(device.distance, x) ?? track.sample(device.distance);
    const foot = projector
      .sample(device.distance, x)
      .clone()
      .addScaledVector(frame.up, height);
    function panel(material, w, h, d, dx, y, z, angle = 0) {
      const g = new T.BoxGeometry(w, h, d);
      g.rotateZ(-side * angle);
      g.translate(dx * side, y, z);
      g.applyQuaternion(frame.quaternion);
      g.translate(foot.x, foot.y, foot.z);
      parts.get(material).push(g);
    }
    panel(dark, 0.86, 0.36, 1.72, 0, 0.18, 0);
    if (device.type === 'repulsor') {
      // A pair of opposed pressure drivers, with ceramic jaws wrapped
      // around the rose conductor at the ring's equator.
      panel(dark, 0.53, 2.37, 0.94, 0.06, 1.37, 0, 0.09);
      panel(white, 0.14, 1.81, 0.98, 0.3, 1.29, 0, 0.09);
      panel(signal, 0.12, 1.48, 0.1, -0.09, 1.21, -0.48, 0.09);
      panel(dark, 0.86, 0.79, 1.22, 0.04, 2.28, 0);
      for (const up of [-1, 1]) {
        panel(white, 0.79, 0.12, 1.26, 0.04, 2.28 + up * 0.31, 0, up * 0.17);
        panel(signal, 0.77, 0.1, 1.3, -0.055, 2.28 + up * 0.085, 0);
      }
    } else if (device.type === 'ion') {
      // Three swept fins feed the three independent plasma strands.
      for (let i = 0; i < 3; i++) {
        const y = 0.6 + i * 0.85;
        panel(dark, 0.52, 1.19, 1.04, 0.1, y, 0, 0.33);
        panel(white, 0.09, 0.84, 1.08, 0.32, y + 0.09, 0, 0.33);
        panel(signal, 0.14, 0.79, 1.08, -0.12, y + 0.09, 0, 0.33);
        panel(signal, 0.45, 0.12, 1.14, 0.12, y + 0.35, 0, 0.33);
      }
    } else {
      panel(dark, 0.66, 2.58, 1.04, 0.23, 1.47, 0, 0.19);
      panel(white, 0.12, 2.54, 1.1, 0.58, 1.43, 0, 0.19);
      panel(white, 0.62, 0.25, 1.13, 0.48, 2.78, 0, 0.19);
      panel(signal, 0.105, 2.18, 0.18, -0.11, 1.57, -0.43, 0.19);
      for (let i = 0; i < 3; i++) {
        const y = 0.75 + i * 0.68;
        panel(signal, 0.48, 0.31, 0.12, 0.1 + i * 0.13, y, -0.54, 0.19);
        panel(white, 0.5, 0.075, 0.14, 0.06 + i * 0.13, y - 0.23, -0.54, 0.19);
      }
    }
  }
  for (const [material, geometry] of parts) {
    group.add(new T.Mesh(mergeGeometries(geometry), material));
    for (const g of geometry) g.dispose();
  }
}
