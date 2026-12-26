import { townBlock } from './town/blocks.js';
import { PIETRA, PORTICO } from './town/masonry.js';

// The hillside properties share a terraced street. Follow the local grade
// under each lot in steps and build the outer arcade down into the cut.
export function terraces(group, land, lots, material, plant) {
  const rows = new Map();
  for (const lot of lots) {
    const { x, y, z, width, depth, yaw, seed } = lot;
    const k = Math.floor(z / 710);
    if (!rows.has(k)) rows.set(k, townBlock());
    const b = rows.get(k);
    for (const side of [0, 1, -1, 2]) {
      const angle = yaw + (Math.PI / 2) * side;
      const half = (side % 2 ? depth : width) / 2;
      const radius = (side % 2 ? width : depth) / 2;
      const inset = side === 0 ? 7.9 : 5;
      const sx = Math.sin(angle),
        sz = Math.cos(angle);
      const cx = x + sx * (radius + inset * 0.5),
        cz = z + sz * (radius + inset * 0.5);
      const floor = land.heightAt(
        cx + sx * inset * 0.39,
        cz + sz * inset * 0.39,
      );
      const cap = y - (seed % 3 === 0 ? 6.5 : 9);
      if (floor > cap - 1.9 || floor < 0) continue;
      const w = 2 * half + inset;
      const base = Math.min(lot.bottom - 4, floor - 9);
      const h = cap - base;
      const bark = seed % 2 ? 0xd1bba1 : 0xc1ae92;
      b.place({ x: cx, y: base, z: cz, cs: sz, sn: sx });
      const arches = h > 16 && (side === 0 || h > 20);
      const lift = arches ? Math.min(h * 0.65, 12) : 0;
      b.box(0, 0, 0, w, h - lift, inset, bark, PIETRA);
      if (arches)
        b.box(
          0,
          h - lift,
          0,
          w,
          lift,
          inset,
          bark,
          PORTICO,
          1,
          Math.round(w / 7),
          1,
        );
      if (h > 23) {
        for (let a = -half; a <= half; a += 8.7)
          b.box(a, 0, inset * 0.5, 0.81, h - lift, 0.87, 0xb3a083, PIETRA);
        b.box(0, h - lift - 0.68, inset * 0.5, w, 0.73, 1.6, 0xefe6d8);
      }
      b.box(0, h, 0, w + 0.5, 0.67, inset + 0.62, 0xfaf0d6);
      b.box(0, h + 0.63, inset * 0.5 - 0.34, w, 1.25, 0.71, 0xdbbf9e);
      b.box(0, h + 1.88, inset * 0.5 - 0.34, w + 0.35, 0.33, 0.99, 0xfff5e2);
      for (let j = 0; j < 3; j++) {
        const a = (j - 1) * half * 0.76;
        plant(
          cx + sz * a + sx * inset * 0.51,
          cap + 1.5,
          cz - sx * a + sz * inset * 0.51,
          j,
          seed,
        );
      }
    }
  }
  for (const [k, row] of rows)
    group.add(row.mesh(material, 'Costa / stepped streets ' + k));
}
