import * as T from 'three';

const stone = 0,
  flats = 1,
  office = 2,
  neon = 3,
  shop = 4,
  screen = 5,
  cooling = 6,
  skyline = 7;

// Keep the close balconies in smaller spatial batches than the silhouettes.
// All façades share an opaque draw, including animated screens and tubes.
export function buildBlocks(group, lots, material, random) {
  const cells = new Map();
  const geometry = new T.BoxGeometry();
  const batches = [];
  for (const lot of lots) {
    const { x: ox, z: oz, c, s, top, front, eye, apartment, market } = lot;
    const w = lot.w * 2 - 0.9,
      d = lot.d * 2 - (front ? 11 : 0.9);
    const inset = front ? -5 : 0;
    const face = inset + d / 2;
    const seed = random() * 100;
    const color = Math.floor(random() * 6);
    function box(
      x,
      y,
      z,
      width,
      height,
      depth,
      finish = stone,
      hue = color,
      detail = false,
    ) {
      const size = detail ? 225 : 745;
      const key = [size, Math.floor(ox / size), Math.floor(oz / size)].join(
        '/',
      );
      if (!cells.has(key)) cells.set(key, { detail, boxes: [] });
      const tx = ox + c * x + s * z,
        tz = oz - s * x + c * z;
      cells
        .get(key)
        .boxes.push({
          matrix: new T.Matrix4().set(
            c * width,
            0,
            s * depth,
            tx,
            0,
            height,
            0,
            y,
            -s * width,
            0,
            c * depth,
            tz,
            0,
            0,
            0,
            1,
          ),
          finish,
          hue,
          seed,
        });
    }
    if (!front) {
      box(0, top * 0.5, 0, w, top, d, skyline);
      if (lot.near || top > 246) {
        const crown = Math.min(26, top * 0.12);
        box(0, top + crown / 2, 0, w * 0.69, crown, d * 0.68, office);
        box(0, top + 0.21, 0, w + 0.25, 0.6, d + 0.25, neon, color);
        if (top > 202) {
          box(-w * 0.31, top + crown + 10, 0, 0.8, 21, 0.8);
          box(-w * 0.31, top + crown + 21, 0, 1.45, 1.4, 1.45, neon, 0);
          if (lot.near) box(w * 0.49, top * 0.5, d * 0.49, 1, top, 1, neon);
        }
      }
      continue;
    }
    const residential = apartment || random() < 0.52;
    const base = Math.min(top * 0.6, 9 + random() * 11);
    const wingWidth = w * (0.17 + random() * 0.1);
    const frontDepth = 1.3 + random() * 1.5;
    const shaftTop = top + 4 + random() * 14;
    // Shop podium, with a projecting lintel and recessed curtain wall.
    box(0, base * 0.5, inset, w, base, d + 0.8, office);
    box(0, base - 1, face + 0.56, w, 2, 1.26);
    box(0, base - 1.66, face + 1.21, w, 0.2, 0.26, neon);
    const finish = residential ? flats : office;
    box(0, (base + top) * 0.5, inset, w - 0.5, top - base, d, finish);
    for (const side of [-1, 1]) {
      const px = side * (w / 2 - wingWidth * 0.5 - 0.31);
      const cap = top - (side > 0 ? random() * 23 : 0);
      box(
        px,
        (base + cap) * 0.5,
        face + frontDepth * 0.42,
        wingWidth,
        cap - base,
        frontDepth,
        finish,
      );
      box(
        px,
        cap,
        face + frontDepth * 0.5,
        wingWidth + 0.27,
        0.74,
        frontDepth + 0.4,
      );
      box(
        px - side * wingWidth * 0.42,
        (base + cap) / 2,
        face + frontDepth * 0.93,
        0.58,
        cap - base,
        0.46,
      );
      if (!residential)
        box(
          px + side * wingWidth * 0.42,
          (base + cap) / 2,
          face + frontDepth * 0.91,
          0.36,
          cap - base,
          0.42,
          neon,
        );
    }
    // Rooftop lift core, screened plant, lightning conductor and aviation beacon.
    box(0, top + 0.5, inset, w, 1.2, d + 0.21);
    box(
      -w * 0.1,
      (top + shaftTop) / 2,
      inset,
      w * 0.44,
      shaftTop - top,
      d * 0.66,
      cooling,
    );
    box(w * 0.31, top + 2, inset, w * 0.23, 3.8, d * 0.47, cooling);
    box(-w * 0.18, shaftTop + 5, inset, 0.34, 11, 0.34);
    box(-w * 0.18, shaftTop + 10.6, inset, 0.69, 0.81, 0.69, neon, 0);
    const ad = lot.sign && !residential && top > eye + 25 && random() < 0.69;
    if (ad) {
      // A single continuous display wraps both corners of the tower.
      const h = 20 + random() * 21,
        mid = eye + Math.min(22, top - eye - h * 0.55);
      const z = inset + frontDepth * 0.5;
      box(0, mid, z, w + 0.1, h, d + frontDepth + 1.0, screen);
      for (const t of [-1, 1])
        box(0, mid + t * h * 0.5, z, w + 0.4, 0.62, d + frontDepth + 1.3);
    } else if (residential) {
      const span = w - 2 * wingWidth - 1;
      for (let i = 0, y = base + 1.3; y < top - 2; y += 3.55, i++) {
        if (Math.abs(y - eye) > 84 && Math.abs(y - eye - 44) > 48) continue;
        const terrace = (i + color) % 8 === 0;
        const wing = (i + color) % 2 ? -1 : 1;
        box(0, y, face + 0.82, span, 0.34, 2.28, stone, color, true);
        box(0, y + 0.55, face + 1.84, span, 0.87, 0.25, 8, color, true);
        box(
          0,
          y + 1,
          face + 1.85,
          span,
          0.081,
          0.33,
          terrace ? neon : stone,
          color,
          true,
        );
        if (i % 3 === 0)
          box(
            span * 0.32 * wing,
            y + 0.84,
            face + 0.8,
            1.46,
            1.24,
            1.34,
            cooling,
            color,
            true,
          );
        if (terrace)
          box(
            -span * 0.25 * wing,
            y + 2.78,
            face + 0.46,
            span * 0.45,
            0.67,
            1.71,
            stone,
            color,
            true,
          );
        if (apartment && i % 3 !== 0)
          box(
            wing * span * 0.34,
            y + 1.74,
            face + 0.82,
            0.26,
            3.48,
            1.83,
            stone,
            color,
            true,
          );
      }
    }
    if (
      lot.sign &&
      !ad &&
      top > eye + 8 &&
      (market || random() < (apartment ? 0.31 : 0.83))
    ) {
      const sw = 4.7 + random() * 3.54,
        sh = sw * 3;
      const sx = (random() < 0.5 ? -1 : 1) * (w * 0.5 - 2);
      const sy = Math.min(
        top - 0.5 - sh * 0.5,
        Math.max(sh * 0.5 + 1, eye + random() * 22 - 2),
      );
      const sz = face + 10.23 - sw * 0.5;
      const label = Math.floor(random() * (market ? 8 : 16));
      for (const t of [-1, 1]) {
        box(sx, sy + t * sh * 0.34, face + 5, 0.51, 0.41, 10.32);
        box(sx, sy + t * sh * 0.48, sz, 1.36, 0.38, sw + 0.38);
      }
      box(sx, sy, sz, 1.17, sh, sw, shop, label);
      box(sx, sy, sz + sw / 2, 0.39, sh * 0.85, 0.16, neon, label % 6);
    }
  }
  for (const { detail, boxes } of cells.values()) {
    const mesh = new T.InstancedMesh(geometry, material, boxes.length);
    mesh.name = detail
      ? 'Narrows / tenement balconies'
      : 'Narrows / shopfronts and skyline';
    const color = new T.Color();
    boxes.forEach(({ matrix, finish, hue, seed }, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color.setRGB(finish, hue, seed));
    });
    mesh.computeBoundingSphere();
    batches.push({ mesh, limit: detail ? 285 : 1300 });
    group.add(mesh);
  }
  return batches;
}
