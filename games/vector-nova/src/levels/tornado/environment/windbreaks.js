import * as T from 'three';
import { railwayZ } from './farms.js';

// Shelter belts mark plot boundaries and protect the small farmsteads.
// A windward trunk with an irregular, split crown. All lobes share one
// faceted mesh and pick up a darker ochre along the underside.
export function createWindbreaks({ land, plots }) {
  let seed = 45382;
  const random = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const group = new T.Group();
  group.name = 'Tornado Alley / cottonwood windbreaks';
  const crowns = [],
    trunks = [],
    m = new T.Matrix4(),
    axis = new T.Vector3(0, 1, 0);
  const tint = new T.Color();
  function plant(x, z, h) {
    if (
      land.roadDistance(x, z) < 49 ||
      Math.abs(railwayZ(x) - z) < 21 ||
      Math.hypot(x - 1050, z - 520) < 232
    )
      return;
    const y = land.heightAt(x, z);
    const turn = random() * Math.PI * 2;
    trunks.push([
      m
        .makeScale(0.042 * h, 0.8 * h, 0.042 * h)
        .setPosition(x, y + 0.265 * h, z)
        .clone(),
      0x5c4437,
    ]);
    tint.setHSL(
      0.19 + random() * 0.062,
      0.36 + random() * 0.29,
      0.09 + random() * 0.085,
    );
    for (let n = 0; n < 4; n++) {
      const a = turn + n * 2.094,
        r = n === 3 ? 0 : h * 0.176;
      const size = h * (0.18 + random() * 0.112);
      const p = new T.Vector3(
        x + Math.cos(a) * r - h * 0.092,
        y + h * (n === 3 ? 0.87 : 0.565 + random() * 0.13),
        z + Math.sin(a) * r,
      );
      const q = new T.Quaternion().setFromAxisAngle(axis, a);
      crowns.push([
        m
          .compose(
            p,
            q,
            new T.Vector3(size * 1.22, size * (0.96 + random() * 0.5), size),
          )
          .clone(),
        tint.clone().multiplyScalar(0.7 + 0.5 * random()),
      ]);
    }
  }
  for (let strip = 0; strip < 121; strip++) {
    const x = random() * 4640 - 480,
      z = random() * 3230 - 485;
    const row = Math.round(z / 267);
    const length = 3 + random() * 11;
    for (let i = 0; i < length; i++) {
      const u = x + i * 11 + random() * 5;
      plant(u, row * 267 - u * 0.095 + random() * 12 - 6, 6 + random() * 15);
    }
  }
  for (const { x, z, r } of plots) {
    if (r < 14 || r > 42 || random() < 0.4) continue;
    const sign = random() < 0.5 ? 1 : -1;
    for (let i = 0; i < 4; i++)
      plant(
        x - 22 + i * 10,
        z + sign * (r + random() * 9 + 5),
        9 + random() * 11,
      );
  }
  function instances(geometry, list) {
    const m = new T.MeshStandardMaterial({
      vertexColors: !!geometry.attributes.color,
      roughness: 0.91,
    });
    const batch = new T.InstancedMesh(geometry, m, list.length);
    list.forEach(([matrix, color], i) => {
      batch.setMatrixAt(i, matrix);
      batch.setColorAt(i, color.isColor ? color : new T.Color(color));
    });
    batch.receiveShadow = batch.castShadow = true;
    group.add(batch);
  }
  const geo = new T.IcosahedronGeometry(1, 1),
    pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const noise = Math.sin(x * 126 + y * 72 + z * 58);
    const radius = 1 + noise * 0.19;
    pos.setXYZ(i, x * radius - y * 0.3, y * radius, z * radius);
    const l = 0.8 + y * 0.42 + noise * 0.15;
    colors.set([l, l, l], 3 * i);
  }
  geo.setAttribute('color', new T.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  instances(geo, crowns);
  instances(new T.CylinderGeometry(0.42, 1, 1, 5, 1, true), trunks);
  return {
    group,
    dispose() {
      for (const o of group.children) {
        o.dispose();
        o.geometry.dispose();
        o.material.dispose();
      }
      group.clear();
    },
  };
}
