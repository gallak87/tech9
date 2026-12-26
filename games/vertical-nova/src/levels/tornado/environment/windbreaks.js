import * as T from 'three';
import { railwayZ } from './farms.js';

// Shelter belts mark plot boundaries and protect the small farmsteads.
// A windward trunk with an irregular, split crown. All lobes share one
// branched mesh and pick up a darker ochre along the underside.
export function createWindbreaks({ land, plots }) {
  let seed = 45382;
  const random = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const group = new T.Group(),
    roots = [];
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
      Math.hypot(x - 1480, z - 752) < 255
    )
      return;
    const y = land.heightAt(x, z);
    roots.push({ x, z, r: h * 0.43 });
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
  plots.push(...roots);
  // Project only the visible stands. Crown lobes split into branching
  // sprays in the near field, and merge into a dark canopy at distance.
  function crown(detail) {
    const geo = new T.IcosahedronGeometry(1, detail),
      p = geo.attributes.position;
    const colors = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      const f = Math.sin(x * 22 + z * 73 + y * 56);
      const r = 1 + 0.17 * f;
      p.setXYZ(i, x * r - y * 0.22, y * r, z * r);
      const l = 0.61 + 0.46 * y + 0.23 * f;
      colors.push(l * 1.09, l, l * 0.89);
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }
  function instances(geometry, count) {
    const mat = new T.MeshStandardMaterial({
      vertexColors: !!geometry.attributes.color,
      roughness: 0.94,
      envMapIntensity: 0.5,
    });
    const batch = new T.InstancedMesh(geometry, mat, count);
    batch.frustumCulled = false;
    batch.receiveShadow = batch.castShadow = true;
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
    batch.count = 0;
    group.add(batch);
    return batch;
  }
  const trunk = instances(
    new T.CylinderGeometry(0.42, 1, 1, 5, 1, true),
    trunks.length,
  );
  const near = instances(crown(2), crowns.length),
    far = instances(crown(0), crowns.length);
  const foliage = instances(crown(0), crowns.length * 8);
  const offsets = [];
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4,
      h = -0.7 + i * 0.2,
      r = Math.sqrt(1 - h * h) * 0.92;
    offsets.push(
      new T.Matrix4()
        .makeScale(0.38, 0.44, 0.43)
        .setPosition(r * Math.cos(a), h, Math.sin(a) * r),
    );
  }
  const stemColor = new T.Color(0x49322a),
    tintLeaf = new T.Color();
  const frustum = new T.Frustum(),
    sphere = new T.Sphere(),
    vp = new T.Matrix4();
  function put(batch, m, c) {
    const i = batch.count++;
    batch.setMatrixAt(i, m);
    batch.setColorAt(i, c);
  }
  return {
    group,
    update({ camera, quality }) {
      if (!camera) return;
      for (const b of group.children) b.count = 0;
      frustum.setFromProjectionMatrix(
        vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      );
      const close = (quality === 'low' ? 325 : 510) ** 2;
      sphere.radius = 28;
      for (let i = 0; i < trunks.length; i++) {
        const matrix = trunks[i][0];
        sphere.center.setFromMatrixPosition(matrix);
        const d = sphere.center.distanceToSquared(camera.position);
        if (d > 2500 ** 2 || !frustum.intersectsSphere(sphere)) continue;
        put(trunk, matrix, stemColor);
        for (let k = 0; k < 4; k++) {
          const [pose, c] = crowns[i * 4 + k];
          put(d < close ? near : far, pose, c);
          if (d < close)
            for (const off of offsets) {
              tintLeaf.copy(c).multiplyScalar(1.21 + off.elements[13] * 0.68);
              put(foliage, m.multiplyMatrices(pose, off), tintLeaf);
            }
        }
      }
      for (const b of group.children) {
        if (!b.count) continue;
        for (const a of [b.instanceMatrix, b.instanceColor]) {
          a.clearUpdateRanges();
          a.addUpdateRange(0, b.count * a.itemSize);
          a.needsUpdate = true;
        }
      }
    },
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
