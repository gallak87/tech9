import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { framePoint } from '../../../track/frames.js';
import {
  createLevel2Track,
  buildOrbitalTrack,
  buildLevel2Blockout,
} from './index.js';
import { buildOrbitalSolids } from './solids.js';

const track = createLevel2Track();

test('the transfer is open across all production layers, blockout and collision', (t) => {
  const visual = buildOrbitalTrack(track);
  const blockout = buildLevel2Blockout(track);
  const physics = buildOrbitalSolids(track);
  const barePhysics = buildOrbitalSolids(track, { shape: true });
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  for (const group of [physics, barePhysics])
    for (const mesh of group.children) mesh.material = material;
  t.after(() => material.dispose());
  const shoulders = physics.children.filter((mesh) =>
    mesh.name.includes('induction bank'),
  );
  assert.ok(shoulders.length);
  for (const mesh of shoulders) {
    assert.equal(
      mesh.userData.kind,
      'rail',
      'grazing the bank should deflect the ship',
    );
    assert.ok(
      mesh.geometry.attributes.roadCoord,
      'rail hits need exact deck ownership',
    );
  }
  const ray = new THREE.Raycaster();
  for (const group of [visual, physics, blockout, barePhysics]) {
    t.after(() => group.userData.dispose());
    group.updateMatrixWorld(true);
    for (const { takeoff, landingStart } of track.jumps) {
      ray.far = 33;
      for (const s of [
        takeoff + 1,
        (takeoff + landingStart) / 2,
        landingStart - 1,
      ]) {
        const frame = track.sample(s);
        assert.equal(visual.userData.surfaceCoverage(s, 0), 0);
        for (const x of [
          -29, -27.5, -26.75, -19, -9.7, 0, 9.7, 19, 26.75, 27.5, 29,
        ]) {
          ray.set(framePoint(frame, x, 10), frame.up.clone().negate());
          const [hit] = ray.intersectObject(group, true);
          assert.ok(
            !hit,
            `${hit?.object.name} spans empty space at ${s}m / ${x}m`,
          );
        }
      }
      ray.far = 6;
      for (const [s, sign] of [
        [takeoff, 1],
        [landingStart, -1],
      ]) {
        const frame = track.sample(s);
        for (const x of [-7, 0, 7]) {
          ray.set(framePoint(frame, x, 2, -sign), frame.up.clone().negate());
          const deck = ray
            .intersectObject(group, true)
            .find(
              ({ object }) =>
                object.userData.roadSurface || object.userData.kind === 'deck',
            );
          assert.ok(
            deck && Math.abs(deck.distance - 2) < 0.005,
            'complete magnetic deck to each lip',
          );
          ray.set(
            framePoint(frame, x, -2.2, 4 * sign),
            frame.tangent.clone().multiplyScalar(-sign),
          );
          const [face] = ray.intersectObject(group, true);
          assert.ok(
            face && face.distance >= 3.99 && face.distance < 4.56,
            'closed transfer end',
          );
        }
      }
    }
  }
});

test('the moving lattice cannot cut through the runway lights or landing threshold', (t) => {
  const group = buildOrbitalTrack(track);
  t.after(() => group.userData.dispose());
  group.updateMatrixWorld(true);
  const road = group.children.find(({ userData }) => userData.roadSurface);
  const { roadCoord, latticeAvailable } = road.geometry.attributes;
  for (let i = 0; i < roadCoord.count; i++) {
    const s = roadCoord.getX(i);
    if (
      track.jumps.some(
        ({ takeoff, landingStart }) =>
          s >= takeoff - 96 && s <= landingStart + 96,
      )
    )
      assert.equal(latticeAvailable.getX(i), 0);
  }
  for (const { distance } of group.userData.practicalFixtures)
    assert.ok(!track.isGap(distance));
  const ray = new THREE.Raycaster();
  ray.far = 0.2;
  const markings = group.children.filter((m) =>
    m.name.startsWith('Transfer / launch and catch'),
  );
  assert.equal(markings.length, 3);
  for (const mesh of markings) {
    const { position, normal } = mesh.geometry.attributes;
    assert.ok(position.count > 0);
    for (let i = 0; i < position.count; i += 3) {
      const center = new THREE.Vector3();
      for (let j = 0; j < 3; j++)
        center.addScaledVector(
          new THREE.Vector3().fromBufferAttribute(position, i + j),
          1 / 3,
        );
      ray.set(
        center,
        new THREE.Vector3().fromBufferAttribute(normal, i).negate(),
      );
      const [deck] = ray.intersectObject(road);
      assert.ok(
        deck && Math.abs(deck.distance - 0.037) < 0.0005,
        'markings sit on the real panel triangles',
      );
    }
  }
});
