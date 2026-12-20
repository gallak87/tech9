import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createForestUnderstory } from '@worldkit/environment/living-forest';
import { growBanks } from './ground-cover.js';
import { randomSource } from './terrain.js';

// The 16 m terrain grid carries broad ambient contact under each stand.
// These are colour coefficients only; collision, water and terrain stay put.
function shadeStand(terrain, x, z, radius) {
  const { position, color } = terrain.mesh.geometry.attributes;
  const { widthSegments, heightSegments, width, height } =
    terrain.mesh.geometry.parameters;
  const i = ((x - position.getX(0)) * widthSegments) / width;
  const j = ((z - position.getZ(0)) * heightSegments) / height;
  const dx = Math.ceil((radius * widthSegments) / width);
  const dz = Math.ceil((radius * heightSegments) / height);
  for (
    let a = Math.max(0, Math.floor(i) - dx);
    a <= Math.min(widthSegments, i + dx);
    a++
  )
    for (
      let b = Math.max(0, Math.floor(j) - dz);
      b <= Math.min(heightSegments, j + dz);
      b++
    ) {
      const index = b * (widthSegments + 1) + a;
      const distance = Math.hypot(
        position.getX(index) - x,
        position.getZ(index) - z,
      );
      if (distance >= radius) continue;
      const weight = 0.28 + 0.72 * T.MathUtils.smoothstep(distance, 0, radius);
      color.setXYZ(
        index,
        color.getX(index) * weight,
        color.getY(index) * weight,
        color.getZ(index) * weight,
      );
    }
}

// Orient each bed to the mean bank slope, then sink the whole instance until
// every foot enters the triangulated bank, including the two smaller flakes.
function seatOutcrop(rock, geometry, ground) {
  const { position, matrix, scale } = rock;
  const { x, z } = position;
  const d = 5 * scale;
  const normal = new T.Vector3(
    ground(x - d, z) - ground(x + d, z),
    2 * d,
    ground(x, z - d) - ground(x, z + d),
  ).normalize();
  const rotation = new T.Quaternion().setFromUnitVectors(
    new T.Vector3(0, 1, 0),
    normal,
  );
  position.y = ground(x, z) - scale * 0.72;
  matrix
    .premultiply(new T.Matrix4().makeRotationFromQuaternion(rotation))
    .setPosition(position);
  const vertices = geometry.attributes.position;
  const point = new T.Vector3();
  let drop = 0;
  for (let i = 0; i < vertices.count; i++) {
    if (vertices.getY(i) > geometry.boundingBox.min.y) continue;
    point.fromBufferAttribute(vertices, i).applyMatrix4(matrix);
    drop = Math.max(drop, point.y - ground(point.x, point.z) + 0.75);
  }
  position.y -= drop;
  matrix.setPosition(position);
}

export async function addUnderstory({
  ledges,
  stands,
  rocks,
  group,
  kit,
  terrain,
  routeClearance,
  foliageClearance,
  lifetime,
}) {
  const random = randomSource(19038);
  const floor = createForestUnderstory({ seed: 9743 });
  const assemblies = stands
    .flat()
    .map((tree) => ({
      tree,
      distance: terrain.route.reduce(
        (d, p) =>
          Math.min(
            d,
            (p.x - tree.position.x) ** 2 + (p.z - tree.position.z) ** 2,
          ),
        Infinity,
      ),
    }))
    .filter(({ distance }) => distance < 475 ** 2)
    .sort((a, b) => a.distance - b.distance);
  const roots = [];
  const fronds = lifetime.own(floor.createFronds());
  const growth = [];
  const hues = [];
  // Share the 60k triangle allowance between actual accepted buttresses
  // and bank foliage. Taller stands can need more geometry at the roots.
  let maxFronds = 1020;
  function patch(x, z, size) {
    if (growth.length >= maxFronds) return;
    const ground = terrain.surfaceHeight(x, z);
    if (ground < terrain.river.level + 1) return;
    const matrix = new T.Matrix4().makeRotationY(random() * Math.PI * 2);
    matrix.scale(new T.Vector3(size, size * (0.67 + random() * 0.58), size));
    matrix.setPosition(x, ground - 0.46 * size, z);
    if (foliageClearance.intersectsGeometry(fronds, matrix)) return;
    growth.push(matrix);
    hues.push(
      new T.Color().setRGB(
        0.64 + 0.56 * random(),
        0.82 + 0.39 * random(),
        0.52 + 0.38 * random(),
      ),
    );
  }
  // Keep a ring of lower vegetation in the shade, leaving open spaces between
  // tree families and omitting roots too near a neighbouring section of track.
  try {
    for (const { tree } of assemblies.slice(0, 155)) {
      const { x, z } = tree.position;
      const geometry = floor.createButtress(tree, terrain.surfaceHeight);
      if (routeClearance.intersectsGeometry(geometry)) geometry.dispose();
      else roots.push(geometry);
      shadeStand(terrain, x, z, tree.height * 0.224);
      const count = 2 + Math.floor(random() * 4);
      const heading = random() * Math.PI * 2;
      for (let i = 0; i < count; i++) {
        const a = heading + i * 0.79 + random() * 0.36;
        const span = tree.height * (0.135 + 0.085 * random());
        patch(
          x + Math.cos(a) * span,
          z + Math.sin(a) * span,
          1.25 + random() * 1.25,
        );
      }
    }
    if (roots.length) {
      const wood = lifetime.own(mergeGeometries(roots));
      maxFronds = Math.min(
        maxFronds,
        Math.floor((60000 * 3 - wood.index.count) / fronds.index.count),
      );
      const mesh = new T.Mesh(wood, kit.materials.wood);
      mesh.name = 'Living Forest / scalloped grove buttresses';
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  } finally {
    roots.forEach((root) => root.dispose());
  }
  // Deliberately irregular islands on each bank, including the long view down
  // from Rootfall. Use the retained triangle plane for every fan.
  for (let i = 2; i < terrain.route.length; i += 3) {
    const center = terrain.route[i],
      before = terrain.route[i - 1];
    const a =
      Math.atan2(center.z - before.z, center.x - before.x) + Math.PI * 0.5;
    const offset = (random() < 0.5 ? -1 : 1) * (24 + random() * 114);
    const x = center.x + Math.cos(a) * offset;
    const z = center.z + Math.sin(a) * offset;
    if (x > 610 && x < 1180 && z > 65 && z < 315) continue;
    const count = 2 + Math.floor(random() * 5);
    for (let j = 0; j < count; j++) {
      const angle = random() * Math.PI * 2,
        radius = random() * 32;
      patch(
        x + Math.cos(angle) * radius,
        z + Math.sin(angle) * radius,
        0.87 + random() * 1.11,
      );
    }
  }
  for (const [variant, bank] of rocks.entries()) {
    const { geometry } = kit.rockParts[variant];
    for (let i = bank.length - 1; i >= 0; i--) {
      const rock = bank[i];
      seatOutcrop(rock, geometry, terrain.surfaceHeight);
      if (routeClearance.intersectsGeometry(geometry, rock.matrix)) {
        bank.splice(i, 1);
        continue;
      }
      const { x, z } = rock.position;
      const span = rock.scale * 8.8;
      shadeStand(terrain, x, z, span * 1.3);
      const heading = random() * Math.PI * 2;
      for (let j = 0; j < 2; j++) {
        const a = heading + j * 0.72;
        patch(
          x + Math.cos(a) * span,
          z + Math.sin(a) * span,
          1.35 + random() * 1.12,
        );
      }
    }
  }
  const foliage = lifetime.own(
    new T.InstancedMesh(fronds, kit.materials.leaf, growth.length),
  );
  foliage.name = 'Living Forest / curled bank fronds';
  foliage.receiveShadow = true;
  growth.forEach((matrix, i) => {
    foliage.setMatrixAt(i, matrix);
    foliage.setColorAt(i, hues[i]);
  });
  foliage.computeBoundingSphere();
  group.add(foliage);
  return growBanks({ group, terrain, ledges, foliageClearance, lifetime });
}
