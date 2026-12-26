import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { OBB } from 'three/addons/math/OBB.js';
import { framePoint } from '../../../track/frames.js';
import { createLevel2Track } from '../track/model.js';
import { createOrbitalCollisionWorld } from '../collision.js';
import { createRouteClearance } from '../../../environment/placement.js';
import { createOrbitalEnvironment } from './index.js';
import { createParts } from './geometry.js';
import { inductionRings } from './rings.js';
import { createGantryParts, RECEIVER_INSET } from './gantries.js';

test('both transfer collars and induction rings clear the flight path, racing line and lower crossing', () => {
  const track = createLevel2Track();
  const parts = createGantryParts(track);
  const rings = inductionRings(track);
  const bounds = [...parts.entries, ...rings.entries].map(
    ({ geometry, matrix }) =>
      new OBB().fromBox3(geometry.boundingBox).applyMatrix4(matrix),
  );
  const lane = new OBB(
    new THREE.Vector3(),
    new THREE.Vector3(track.width / 2, 9, 2),
  );
  const matrix = new THREE.Matrix4();

  for (let s = 0; s < track.length; s += 3) {
    const f = track.sample(s);
    lane.center.copy(f.position).addScaledVector(f.up, 9);
    lane.rotation.setFromMatrix4(
      matrix.makeRotationFromQuaternion(f.quaternion),
    );
    assert.ok(
      !bounds.some((b) => b.intersectsOBB(lane)),
      'collar over lane at ' + s,
    );
  }
  for (const { id: jumpId, takeoff, landingStart } of track.jumps)
    for (const [s, id] of [
      [takeoff - 18, 'launch'],
      [landingStart + RECEIVER_INSET, 'catch'],
    ]) {
      const f = track.sample(s);
      for (const side of [-1, 1]) {
        const mount = f.position
          .clone()
          .addScaledVector(f.right, side * (track.width / 2 + 3))
          .addScaledVector(f.up, -0.8);
        assert.ok(
          bounds.some(
            (b, i) =>
              parts.entries[i]?.collar === jumpId + '-' + id &&
              b.containsPoint(mount),
          ),
        );
      }
    }
  parts.dispose();
  rings.dispose();
});

test('both receivers have solid masts, inward-facing rails and clear air over the deck', (t) => {
  const track = createLevel2Track();
  const world = createOrbitalCollisionWorld({ track, shape: false });
  t.after(() => world.dispose());
  const half = track.width / 2;
  const sky = new THREE.Box3(
    new THREE.Vector3(-half, 0, -20),
    new THREE.Vector3(half, 100, 20),
  );
  for (const { id, landingStart } of track.jumps) {
    const f = track.sample(landingStart + RECEIVER_INSET);
    const inverse = f.quaternion.clone().invert();
    const tips = [0, 0];
    for (const triangle of world.triangles) {
      if (triangle.id !== 'gantry-' + id + '-catch') continue;
      const points = triangle.points.map((p) =>
        new THREE.Vector3(...p).sub(f.position).applyQuaternion(inverse),
      );
      assert.equal(
        sky.intersectsTriangle(new THREE.Triangle(...points)),
        false,
      );
      for (const { x, y } of points) {
        const side = x < 0 ? 0 : 1;
        tips[side] = Math.max(tips[side], y);
      }
    }
    for (const y of tips)
      assert.ok(Math.abs(y - 96) < 0.01, id + ' mast at ' + y);
    const hull = (x, y, z) => ({
      position: framePoint(f, x, y, z),
      quaternion: f.quaternion,
    });
    for (const side of [-1, 1]) {
      const x = side * (half + 20);
      const mast = world.sweepHull(hull(x, 44, -25), hull(x, 44, 15));
      assert.equal(mast?.shape.id, 'gantry-' + id + '-catch');
      assert.equal(mast.shape.kind, 'structure');
      const rail = world.sweepHull(
        hull(side * (half - 6), 1.2, 15),
        hull(side * (half + 4), 1.2, 15),
      );
      assert.equal(rail?.shape.kind, 'rail');
      assert.equal(rail.shape.roadBoundary, true);
      assert.ok(rail.normal.dot(f.right) * side < -0.99);
    }
  }
});

test('beveled unit shells match the authored unit dimensions so facade detail stays outside', () => {
  const parts = createParts();
  parts.add('panel', 'ceramic', [0, 0, 0]);
  const size = parts.entries[0].geometry.boundingBox.getSize(
    new THREE.Vector3(),
  );
  for (const axis of ['x', 'y', 'z'])
    assert.ok(Math.abs(size[axis] - 1) < 1e-6, axis);
  parts.dispose();
});

test('every complete orbital assembly clears the rolled road, ship, and camera for the full circuit', () => {
  const track = createLevel2Track();
  const environment = createOrbitalEnvironment(track);
  const report = environment.userData.clearanceReport;
  const clearance = createRouteClearance(track);
  assert.ok(report.sampleCount >= 560);
  assert.equal(report.placements.length, 13);
  let checked = 0;
  for (const site of report.placements) {
    for (const [min, max] of site.bounds) {
      assert.equal(
        clearance.clears(
          (min[0] + max[0]) / 2,
          (min[2] + max[2]) / 2,
          max[0] - min[0],
          max[2] - min[2],
          max[1],
          0,
          min[1],
        ),
        true,
        `${site.name} part ${checked} meets driving envelope`,
      );
      checked += 1;
    }
  }
  assert.ok(
    checked > 2000,
    'clearance covers construction details as well as major hulls',
  );
  const { primitiveCount, attachedParts } = environment.userData.metrics;
  assert.equal(checked + attachedParts, primitiveCount);
  environment.userData.dispose();
});

test('orbital scenery stays within source budget and detail visibility preserves major silhouettes', () => {
  const track = createLevel2Track();
  const environment = createOrbitalEnvironment(track);
  const { meshCount, triangleCount } = environment.userData.metrics;
  assert.ok(meshCount <= 200, `${meshCount} draw batches`);
  assert.ok(triangleCount < 550000, `${triangleCount} source triangles`);
  environment.userData.update(new THREE.Vector3(5000, 5000, 5000), 0);
  let structures = 0,
    hiddenDetails = 0;
  environment.traverse((node) => {
    if (!node.isMesh) return;
    assert.ok(node.geometry.attributes.position.array.every(Number.isFinite));
    if (node.name.endsWith(':structure')) {
      assert.equal(node.visible, true);
      structures += 1;
    } else if (!node.visible) hiddenDetails += 1;
  });
  assert.ok(structures > 50);
  assert.ok(hiddenDetails > 10);
  const borrowedProbe = new THREE.Texture();
  let borrowedDisposals = 0;
  borrowedProbe.addEventListener('dispose', () => {
    borrowedDisposals += 1;
  });
  environment.userData.setReflection(borrowedProbe);
  const geometries = new Set(),
    materials = new Set();
  const textures = new Set();
  let disposedGeometries = 0,
    disposedMaterials = 0;
  let disposedTextures = 0;
  environment.traverse((node) => {
    if (!node.isMesh) return;
    geometries.add(node.geometry);
    materials.add(node.material);
  });
  for (const geometry of geometries)
    geometry.addEventListener('dispose', () => {
      disposedGeometries += 1;
    });
  for (const material of materials) {
    assert.equal(material.envMap, borrowedProbe);
    for (const value of Object.values(material))
      if (value?.isTexture && value !== borrowedProbe) textures.add(value);
    material.addEventListener('dispose', () => {
      disposedMaterials += 1;
    });
  }
  assert.equal(textures.size, environment.userData.metrics.textures);
  for (const texture of textures)
    texture.addEventListener('dispose', () => {
      disposedTextures += 1;
    });
  environment.userData.dispose();
  environment.userData.dispose();
  assert.equal(disposedGeometries, geometries.size);
  assert.equal(disposedMaterials, materials.size);
  assert.equal(disposedTextures, textures.size);
  assert.equal(
    borrowedDisposals,
    0,
    'renderer retains ownership of the shared scene reflection',
  );
  borrowedProbe.dispose();
  assert.equal(borrowedDisposals, 1);
});
