import * as T from 'three';
import {
  createAshPlume,
  finishVolcanicKit,
  volcanicRandom,
} from '@worldkit/environment/volcanic';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// A jet starts below the pool. Each parabolic strand narrows and fractures
// towards the top. Side jets lean outwards to keep the receiver in view.
export function createFountains(rockTexture, time, crown = false) {
  const random = volcanicRandom(crown ? 279 : 739);
  const parts = [];
  for (let i = 0; i < (crown ? 38 : 24); i++) {
    const t = i * 2.4;
    const side = i % 2 === 0 ? -1 : 1;
    const h = crown ? 108 + random() * 324 : 126 + random() * 83;
    const spread = crown ? 40 + random() * 86 : 12 + random() * 25;
    const points = [];
    const w = crown ? 3 + random() * 11 : 2 + random() * 3;
    const extent = 0.59 + random() * 0.42;
    const origin = 25 + random() * 8;
    for (let j = 0; j <= 10; j++) {
      const age = (j / 10) * extent;
      const along = (crown ? 12 : 5) + spread * age;
      const arc = (2 * age - age * age) * h;
      points.push(
        new T.Vector3(
          Math.cos(t) * along * (crown ? 1 : 0.5) + random() * w * 0.29,
          arc - 4,
          crown
            ? Math.sin(t) * along + random() * w
            : side * (origin + spread * age * age),
        ),
      );
    }
    const path = new T.CatmullRomCurve3(points);
    const tube = new T.TubeGeometry(path, 18, w, 6, false);
    const p = tube.attributes.position;
    const v = new T.Vector3();
    for (let j = 0; j < p.count; j++) {
      const step = Math.floor(j / 7);
      const center = path.getPointAt(step / 18);
      v.fromBufferAttribute(p, j)
        .sub(center)
        .multiplyScalar((1 - step / 18.15) * (0.88 + random() * 0.45))
        .add(center);
      p.setXYZ(j, v.x, v.y, v.z);
    }
    tube.computeVertexNormals();
    parts.push(tube);
  }
  const jets = new T.Mesh(
    mergeGeometries(parts),
    new T.MeshStandardMaterial({
      name: 'Lava / pale narrow jets',
      roughness: 0.63,
    }),
  );
  for (const part of parts) part.dispose();
  finishVolcanicKit(jets, time, rockTexture);
  jets.name = crown
    ? 'Cindercoil / pressure column'
    : 'Cindercoil / vent sheaves';
  return jets;
}

export function createAshColumn(time) {
  const { geometry, material } = createAshPlume({ time, heated: true });
  const count = 36;
  const puffs = new T.InstancedMesh(geometry, material, count);
  const age = new T.InstancedBufferAttribute(new Float32Array(count), 1);
  geometry.setAttribute('plumeAge', age);
  material.color.set('#433943');
  material.opacity = 0.79;
  const pose = new T.Object3D();
  for (let i = 0; i < count; i++) {
    const a = i * 2.4,
      t = (i % 12) / 12;
    const radius = 40 + 130 * t;
    pose.position.set(
      radius * Math.cos(a) + t * t * 125,
      100 + t * 514,
      radius * Math.sin(a),
    );
    pose.scale.set(radius * 1.2, radius * 1.18, radius);
    pose.rotation.set(a * 0.23, a, a * 0.55);
    pose.updateMatrix();
    puffs.setMatrixAt(i, pose.matrix);
    age.setX(i, 0.15 + 0.79 * t);
  }
  puffs.name = 'Cindercoil / expanding volcanic ash';
  puffs.userData.aoExclude = true;
  return puffs;
}
