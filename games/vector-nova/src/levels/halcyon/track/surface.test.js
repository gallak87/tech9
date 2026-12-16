import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTrack } from './model.js';
import {
  createLanePaintGeometry,
  createViaductMarkings,
} from './lane-paint.js';
import { createSurfaceProjector } from '../../../pickups/surface-projector.js';
import { framePoint } from '../../../track/frames.js';
import { createSupportClearance } from './supports.js';
import { buildHalcyonSolids } from './viaduct.js';

function productionRoad(t) {
  const track = createTrack();
  const group = buildHalcyonSolids(track);
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  for (const mesh of group.children) mesh.material = material;
  group.updateMatrixWorld(true);
  const road = group.children.find((mesh) => mesh.userData.roadSurface);
  const markings = createViaductMarkings(track, road.geometry);
  t.after(() => {
    group.userData.dispose();
    material.dispose();
    for (const geometry of Object.values(markings)) geometry.dispose();
  });
  return { track, group, road, material, markings };
}

test('the Foundry crossing is open through every layer with solid girder ends', (t) => {
  const { track, group } = productionRoad(t);
  const { takeoff, landingStart } = track.jumps[0];
  const { zones, standard } = track.supportLayout;
  for (const { start, end } of zones)
    assert.ok(
      end <= takeoff || start >= landingStart,
      'suspension spines and their hangers end before the gap',
    );
  for (const { distance } of standard)
    assert.ok(
      distance + 2.8 <= takeoff || distance - 2.8 >= landingStart,
      'pier heads stay under the deck',
    );
  assert.ok(
    standard.some(
      ({ distance }) => distance < takeoff && distance >= takeoff - 36,
    ),
    'a grounded pier supports the launch lip',
  );
  const exit = standard.find(({ distance }) => distance > landingStart);
  assert.ok(
    exit &&
      exit.distance > landingStart + 120 &&
      exit.distance <= landingStart + 110 + 72,
    'first exit pier is beyond the roof and within one bay of its last bearing',
  );
  const clears = createSupportClearance(track);
  for (const top of exit.tops)
    assert.ok(
      clears(top.clone().setY(track.groundY + 1.3), top, 6),
      'exit pier leaves room for the lower road and its shoulders',
    );
  const ray = new THREE.Raycaster();
  ray.far = 50;
  for (const s of [
    takeoff + 1,
    (takeoff + landingStart) / 2,
    landingStart - 1,
  ]) {
    const f = track.sample(s);
    for (const x of [-17, -15, -14.75, -8, 0, 8, 14.75, 15, 17]) {
      ray.set(framePoint(f, x, 12), f.up.clone().negate());
      const hit = ray.intersectObject(group, true)[0];
      assert.ok(!hit, `${hit?.object.name} spans the jump at ${s}m / ${x}m`);
    }
  }
  for (const [s, sign] of [
    [takeoff, 1],
    [landingStart, -1],
  ]) {
    const f = track.sample(s);
    for (const x of [-7, 0, 7]) {
      ray.set(framePoint(f, x, 3, -sign), f.up.clone().negate());
      const deck = ray
        .intersectObject(group, true)
        .find((hit) => hit.object.userData.roadSurface);
      assert.ok(
        deck && Math.abs(deck.distance - 3) < 0.01,
        `missing road at ${s}m`,
      );
      ray.set(
        framePoint(f, x, -2.5, 4 * sign),
        f.tangent.clone().multiplyScalar(-sign),
      );
      const face = ray.intersectObject(group, true)[0];
      assert.equal(face?.object.userData.kind, 'structure');
      assert.ok(
        face.distance >= 3.99 && face.distance < 4.5,
        `unsealed girder at ${s}m`,
      );
    }
  }
});

test('expansion seals and runway markings follow the split road with positive clearance', (t) => {
  const { road, markings } = productionRoad(t);
  const ray = new THREE.Raycaster();
  const centre = new THREE.Vector3();
  const vertex = new THREE.Vector3();
  const up = new THREE.Vector3();
  for (const [name, geometry] of Object.entries(markings)) {
    const { position, normal } = geometry.attributes;
    const lift = name === 'seals' ? 0.008 : 0.022;
    assert.ok(
      position.count > (name === 'seals' ? 1500 : 60),
      `missing ${name}`,
    );
    for (let index = 0; index < position.count; index += 3) {
      centre.set(0, 0, 0);
      for (let corner = 0; corner < 3; corner += 1) {
        vertex.fromBufferAttribute(position, index + corner);
        assert.ok(vertex.toArray().every(Number.isFinite));
        centre.addScaledVector(vertex, 1 / 3);
      }
      up.fromBufferAttribute(normal, index).normalize();
      ray.set(centre.clone().addScaledVector(up, 0.1), up.clone().negate());
      ray.far = 0.2;
      const hit = ray.intersectObject(road, false)[0];
      assert.ok(hit, `${name} triangle ${index / 3} has no road underneath`);
      const clearance = hit.distance - 0.1;
      assert.ok(
        Math.abs(clearance - lift) < 0.0005,
        `${name} triangle ${index / 3} has ${clearance}m clearance`,
      );
    }
  }
});

test('all grid lane dashes follow the exact asphalt triangles through the opening climb and banks', (t) => {
  const { track, road, material, markings } = productionRoad(t);
  const paint = createLanePaintGeometry(track, road.geometry);
  const positions = paint.getAttribute('position');
  const normals = paint.getAttribute('normal');
  const ray = new THREE.Raycaster();
  const point = new THREE.Vector3();
  const up = new THREE.Vector3();
  const vertex = new THREE.Vector3();
  let area = 0;
  road.updateMatrixWorld(true);
  try {
    assert.ok(
      positions.count > 40 * 6,
      'paint splits at road triangle boundaries',
    );
    for (let index = 0; index < positions.count; index += 3) {
      const triangle = new THREE.Triangle(
        new THREE.Vector3().fromBufferAttribute(positions, index),
        new THREE.Vector3().fromBufferAttribute(positions, index + 1),
        new THREE.Vector3().fromBufferAttribute(positions, index + 2),
      );
      area += triangle.getArea();
      up.fromBufferAttribute(normals, index).normalize();
      // Centroids and points near all corners catch both buried paint and
      // patches that bridge a road triangle boundary instead of following it.
      const centre = triangle.getMidpoint(new THREE.Vector3());
      for (let corner = 0; corner < 3; corner++) {
        vertex.fromBufferAttribute(positions, index + corner);
        point.copy(centre).lerp(vertex, 0.98);
        ray.set(point.clone().addScaledVector(up, 0.1), up.clone().negate());
        ray.far = 0.2;
        const hit = ray.intersectObject(road, false)[0];
        assert.ok(hit, `paint triangle ${index / 3} has no asphalt underneath`);
        const clearance = hit.distance - 0.1;
        assert.ok(
          clearance > 0.0115 && clearance < 0.0125,
          `paint triangle ${index / 3} clips/floats above asphalt: ${clearance}m`,
        );
      }
    }
    assert.ok(
      area > 29 && area < 31,
      'all forty original 0.12×6.2m dashes remain',
    );
    const sealMesh = new THREE.Mesh(markings.seals, material);
    const paintMesh = new THREE.Mesh(paint, material);
    const projector = createSurfaceProjector(track, [road]);
    sealMesh.updateMatrixWorld(true);
    paintMesh.updateMatrixWorld(true);
    let crossings = 0;
    try {
      for (let distance = 36; distance < 420; distance += 36) {
        const nearestDash = 12 + Math.round((distance - 12) / 21) * 21;
        if (Math.abs(nearestDash - distance) > 3.1) continue;
        for (const lateral of [-4.7, 4.7]) {
          const position = projector.sample(distance, lateral);
          const normal = track.sample(distance).up;
          ray.set(
            position.addScaledVector(normal, 0.1),
            normal.clone().negate(),
          );
          const paintHit = ray.intersectObject(paintMesh, false)[0];
          const sealHit = ray.intersectObject(sealMesh, false)[0];
          assert.ok(
            paintHit && sealHit,
            `missing paint/seal crossing at ${distance}m`,
          );
          assert.ok(
            sealHit.distance - paintHit.distance > 0.003,
            `paint and expansion seal are coplanar at ${distance}m`,
          );
          crossings++;
        }
      }
      assert.equal(crossings, 10, 'exercise every paint/seal overlap');
    } finally {
      projector.dispose();
    }
  } finally {
    paint.dispose();
  }
});
