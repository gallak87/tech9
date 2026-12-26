import createVesperLevel from '../src/levels/vesper-forest/index.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCameraRig } from '../src/camera/index.js';
import { createLevel2Track as createTrack } from '../src/levels/orbital/track/model.js';
import { createVesperTrack } from '../src/levels/vesper-forest/track/model.js';
import { createGlasswakeTrack } from '../src/levels/glasswake/track/model.js';

const defaultChase = { chaseHeight: 3.5, chaseDistance: 10.5, lookAhead: 35 };
const backStation = (distance, speed) =>
  distance - defaultChase.chaseDistance - speed * 0.0175;

test('both driving lenses widen through draft speeds within their own FOV limits', () => {
  const track = createTrack();
  const camera = new THREE.PerspectiveCamera(64, 16 / 9);
  const rig = createCameraRig(camera);
  const subject = new THREE.Group();
  for (const [mode, base, peak] of [
    ['chase', 61, 68],
    ['cockpit', 66, 70],
  ]) {
    const lens = (kmh, reducedMotion = false) => {
      rig.reset();
      const state = {
        shipId: 'kestrel',
        distance: 100,
        lateral: 0,
        time: 0,
        speed: kmh / 3.6,
      };
      rig.update(track, state, 1 / 60, { mode, subject, reducedMotion });
      return camera.fov;
    };
    assert.equal(lens(0), base);
    let previous = base;
    for (const kmh of [400, 600, 800, 1000, 1200, 1300]) {
      const fov = lens(kmh);
      assert.ok(fov > previous, `${mode} at ${kmh} km/h`);
      previous = fov;
    }
    assert.equal(previous, peak);
    assert.equal(lens(1500), peak);
    assert.equal(lens(1300, true), base);
  }
});

test('countdown chase stays behind either grid lane through the Apex dolly and GO', () => {
  const track = createGlasswakeTrack();
  for (const lateral of [-4, 4]) {
    const state = { distance: -48, lateral, speed: 0 };
    const road = track.sample(state.distance);
    const centre = road.position
      .clone()
      .addScaledVector(road.right, lateral)
      .addScaledVector(road.up, 0.72);
    const cameras = [0, 1, 2].map(
      () => new THREE.PerspectiveCamera(64, 16 / 9, 0.2, 14000),
    );
    const rigs = cameras.map((camera) => createCameraRig(camera));
    const [normal, moving, reduced] = cameras;
    for (const gridReveal of [1, 1, 0.6, 0.15, 0]) {
      rigs[0].update(track, state, 1 / 60, { onGrid: true });
      rigs[1].update(track, state, 1 / 60, { onGrid: true, gridReveal });
      rigs[2].update(track, state, 1 / 60, {
        onGrid: true,
        gridReveal,
        reducedMotion: true,
      });
      for (const camera of cameras) {
        camera.updateMatrixWorld();
        const offset = camera.position.clone().sub(centre);
        assert.ok(offset.dot(road.tangent) < -8);
        assert.ok(Math.abs(offset.dot(road.right)) < 1e-8);
        assert.ok(Math.abs(centre.clone().project(camera).x) < 1e-8);
      }
      assert.equal(
        moving.position.distanceTo(normal.position) > 1,
        gridReveal > 0,
      );
      assert.ok(normal.position.distanceTo(reduced.position) < 1e-9);
    }
    assert.ok(moving.position.distanceTo(normal.position) < 1e-9);
    assert.ok(moving.quaternion.angleTo(normal.quaternion) < 1e-7);

    // Once the lights go out, ease into the usual racing offset.
    const driving = normal.clone();
    createCameraRig(driving).update(track, state, 1 / 60);
    const gap = moving.position.distanceTo(driving.position);
    assert.ok(gap > 0.1);
    rigs[1].update(track, state, 1 / 60);
    assert.ok(moving.position.distanceTo(normal.position) < gap / 4);
    for (let i = 0; i < 120; i++) rigs[1].update(track, state, 1 / 60);
    assert.ok(moving.position.distanceTo(driving.position) < 1e-8);
    assert.ok(moving.quaternion.angleTo(driving.quaternion) < 1e-7);
  }
});

test('repeated feedback does not drift the chase rig and clears cleanly', () => {
  const track = createTrack();
  const cameras = [0, 1].map(
    () => new THREE.PerspectiveCamera(64, 16 / 9, 0.2, 14000),
  );
  const rigs = cameras.map((camera) => createCameraRig(camera));
  const state = { distance: 100, lateral: 0, speed: 112 };
  const feedback = {
    fov: 0,
    position: [0.05, 0.04, 0.08],
    rotation: [0.008, 0, 0.012],
  };
  for (let i = 0; i < 180; i++) {
    rigs[0].update(track, state, 1 / 60);
    rigs[1].update(track, state, 1 / 60, { feedback });
    assert.ok(cameras[0].position.distanceTo(cameras[1].position) < 0.11);
    state.distance += state.speed / 60;
  }
  rigs.forEach((rig) => rig.update(track, state, 1 / 60));
  assert.ok(cameras[0].position.distanceTo(cameras[1].position) < 1e-9);
  assert.ok(cameras[0].quaternion.angleTo(cameras[1].quaternion) < 1e-7);
  rigs[1].update(track, state, 1 / 60, { feedback, reducedMotion: true });
  rigs[0].update(track, state, 1 / 60, { reducedMotion: true });
  assert.ok(cameras[0].position.distanceTo(cameras[1].position) < 1e-9);
});

test('chase transport retains the authored following distance at racing speed', () => {
  const track = createTrack();
  const camera = new THREE.PerspectiveCamera(64, 16 / 9, 0.2, 14000);
  const rig = createCameraRig(camera);
  const state = { distance: 100, lateral: 0, speed: 112 };
  for (let i = 0; i < 300; i++) {
    rig.update(track, state, 1 / 60, {});
    const gap = camera.position.distanceTo(
      track.sample(state.distance).position,
    );
    assert.ok(gap < 19, `Unintended camera lag: ${gap}m`);
    state.distance += state.speed / 60;
  }
});

test('chase keeps driving-side clearance through banks, tunnels, inversion and plunge', () => {
  const orbital = createTrack();
  const vesper = createVesperTrack();
  const glasswake = createGlasswakeTrack();
  const [dip, crown] = vesper.inversions;
  const camera = new THREE.PerspectiveCamera(64, 16 / 9, 0.2, 14000);
  const rig = createCameraRig(camera);
  for (const [track, distance] of [
    [orbital, orbital.scenarios.bank.distance],
    [glasswake, glasswake.scenarios['grid-showcase'].distance],
    [glasswake, glasswake.scenarios['crown-showcase'].distance],
    [vesper, (dip.start + dip.end) / 2],
    [vesper, crown.start],
    [vesper, (crown.start + crown.end) / 2],
    [orbital, orbital.scenarios['dive-showcase'].distance],
    [orbital, orbital.scenarios['catch-showcase'].distance],
  ]) {
    rig.reset();
    const state = { distance, lateral: 0, speed: 100 };
    for (let i = 0; i < 120; i++) {
      rig.update(track, state, 1 / 60, {});
      const frame = track.sample(backStation(state.distance, state.speed));
      const height = camera.position.clone().sub(frame.position).dot(frame.up);
      assert.ok(
        height > 2.5 && height < 8,
        `${track.id} at ${distance} clearance ${height}m`,
      );
      assert.ok(Math.abs(camera.up.length() - 1) < 1e-9);
      state.distance += state.speed / 60;
    }
  }
});

test('camera remains continuous through vertical tangents and fully inverted track', () => {
  // A vertical loop exposes the world-up singularity without relying on the
  // current course's chosen maximum grade or on a particular frame algorithm.
  const radius = 120;
  const loop = {
    sample(distance) {
      const angle = distance / radius;
      const tangent = new THREE.Vector3(0, Math.sin(angle), Math.cos(angle));
      const right = new THREE.Vector3(1, 0, 0);
      const up = new THREE.Vector3().crossVectors(tangent, right);
      return {
        position: new THREE.Vector3(
          0,
          radius * (1 - Math.cos(angle)),
          radius * Math.sin(angle),
        ),
        right,
        up,
        tangent,
        quaternion: new THREE.Quaternion().setFromRotationMatrix(
          new THREE.Matrix4().makeBasis(right, up, tangent),
        ),
      };
    },
  };
  const camera = new THREE.PerspectiveCamera(64, 16 / 9, 0.2, 14000);
  const rig = createCameraRig(camera);
  let previous;
  for (
    let distance = 0;
    distance < Math.PI * radius * 2;
    distance += 157 / 60
  ) {
    rig.update(loop, { distance, lateral: 0, speed: 157 }, 1 / 60, {});
    assert.ok(
      [...camera.position, ...camera.quaternion, ...camera.up].every(
        Number.isFinite,
      ),
    );
    if (previous)
      assert.ok(
        camera.quaternion.angleTo(previous) < 0.06,
        'Camera must not flip at vertical or inverted orientations',
      );
    const back = loop.sample(backStation(distance, 157));
    assert.ok(
      camera.position.clone().sub(back.position).dot(back.up) > 2.9,
      'Camera stays on the driving side of the deck',
    );
    assert.ok(
      camera.up.dot(loop.sample(distance).up) > 0.8,
      'Camera retains the road-relative horizon',
    );
    previous = camera.quaternion.clone();
  }
});

test('level camera height and preview remain local through a banked crest', () => {
  const track = createTrack();
  const ordinary = new THREE.PerspectiveCamera(64, 16 / 9, 0.2, 14000);
  const explicit = new THREE.PerspectiveCamera(64, 16 / 9, 0.2, 14000);
  const raised = new THREE.PerspectiveCamera(64, 16 / 9, 0.2, 14000);
  const rigs = [
    createCameraRig(ordinary),
    createCameraRig(explicit, defaultChase),
    createCameraRig(raised, {
      chaseHeight: defaultChase.chaseHeight + 1.5,
      lookAhead: 47,
    }),
  ];
  const state = { ...track.scenarios.bank, speed: 100, lateral: 0 };
  for (let i = 0; i < 120; i++) {
    rigs.forEach((r) => r.update(track, state, 1 / 60));
    assert.deepEqual(ordinary.position.toArray(), explicit.position.toArray());
    assert.deepEqual(
      ordinary.quaternion.toArray(),
      explicit.quaternion.toArray(),
    );
    const back = track.sample(backStation(state.distance, state.speed));
    assert.ok(
      raised.position.clone().sub(ordinary.position).dot(back.up) > 1.3,
    );
    assert.ok(raised.up.dot(back.up) > 0.8);
    state.distance += state.speed / 60;
  }
});

test('Vesper retains the crown preview and Rootfall sightline on the second lap', () => {
  const level = createVesperLevel();
  const track = level.createTrack();
  const observe = (distance) => {
    const camera = new THREE.PerspectiveCamera(64, 16 / 9, 0.2, 14000);
    const bounds = new THREE.Box3(
      new THREE.Vector3(-2, -0.7, -3),
      new THREE.Vector3(2, 1, 3),
    );
    const rig = createCameraRig(camera, level.camera, bounds);
    rig.update(track, { distance, lateral: 0, speed: 174 }, 1 / 60);
    return camera;
  };
  for (const station of [1700, 2065, 4010, 4100, 5475, 6250, 6600]) {
    const a = observe(station),
      b = observe(station + track.length);
    assert.ok(a.position.distanceTo(b.position) < 1e-6);
    assert.ok(a.quaternion.angleTo(b.quaternion) < 1e-6);
  }
});
