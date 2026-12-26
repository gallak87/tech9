import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { createCameraRig } from './index.js';
import { createChaseView, jumpOffset, lipClearance } from './chase-profile.js';

const flat = {
  length: 1000,
  jumps: [{ takeoff: 500, landingStart: 700 }],
  sample: (distance) => ({
    position: new T.Vector3(0, 0, distance),
    quaternion: new T.Quaternion(),
    right: new T.Vector3(1, 0, 0),
    up: new T.Vector3(0, 1, 0),
    tangent: new T.Vector3(0, 0, 1),
  }),
};
const close = (value, expected) =>
  assert.ok(Math.abs(value - expected) < 1e-8, value + ' vs ' + expected);

test('speed, grid and finish pull back 70% as far without changing the road pose', () => {
  const eye = (options) => {
    const camera = new T.PerspectiveCamera(61, 16 / 9);
    createCameraRig(camera).update(
      flat,
      { distance: 0, speed: 200, lateral: 0 },
      1 / 60,
      options,
    );
    return camera.position;
  };
  const ordinary = eye();
  close(ordinary.z, -10.5 - 0.7 * 5);
  close(ordinary.y, 3.5);
  const grid = eye({ onGrid: true, gridReveal: 1 }).sub(ordinary);
  close(grid.z, -0.7 * 15);
  close(grid.y, 0.7 * 9);
  close(grid.x, 0);
  const finish = eye({ finish: 1 }).sub(ordinary);
  close(finish.z, -0.7 * 3);
  close(finish.y, 0.7 * 1.2);
  assert.deepEqual(
    eye({ gridReveal: 1, finish: 1, reducedMotion: true }),
    ordinary,
  );
});

test('jump targets halve the excursion, preserving ramp, look-ahead, lap and optional lane return', () => {
  const { road } = createChaseView({
    chaseDistance: 12,
    chaseHeight: 4,
    lookAhead: 50,
    jumpPreview: {
      distance: 300,
      ramp: 200,
      back: () => 32,
      height: 24,
      lookAhead: 100,
      repeatEachLap: true,
      easeToLanding: true,
      aim: 0,
    },
  });
  for (const [station, blend] of [
    [200, 0],
    [300, 0.5],
    [400, 1],
    [500, 1],
    [600, 0.5],
    [700, 0],
  ]) {
    const distance = station + flat.length;
    const view = road(flat, { distance }, 2, 0);
    close(view.station, distance - 12 - 2 - blend * 10);
    close(view.height, 4 + blend * 10);
    close(view.ahead, 50 + blend * 50);
    close(view.aim, 0);
  }
});

test('a clearance floor sees the actual eye station and never increases rear travel', () => {
  const slope = {
    ...flat,
    sample(d) {
      const frame = flat.sample(d);
      if (d >= 700) frame.position.y = -100;
      return frame;
    },
  };
  const { road } = createChaseView({
    chaseHeight: 4,
    chaseDistance: 12,
    jumpPreview: {
      distance: 200,
      back: 28,
      height: 20,
      minHeight: lipClearance,
    },
  });
  const view = road(slope, { distance: 500 }, 4, 0);
  close(view.station, 476);
  close(view.height, 15);
  close(view.aim, 0.2);
});

test('a fresh flight pose halves positive travel, leaving inward dollies intact', () => {
  const { flight } = createChaseView({ chaseHeight: 4, chaseDistance: 12 });
  const eye = flight(flat, { distance: 0 }, flat.sample(0), 2);
  close(eye.z, -15);
  close(eye.y, (4 - 0.72 + 5.15) / 2);
  close(jumpOffset(1, 1.06), 1.03);
  close(jumpOffset(1, 0.67), 0.67);
});

test('route pullbacks retain 70% of the authored lift and setback on each lap', async () => {
  for (const [id, peak, rise, back] of [
    ['zephyr', 5550, 3, 5],
    ['cindercoil', 900, 20, 18],
    ['helion', 4000, 8, 11],
    ['vesper-forest', 6200, 9, 8],
  ]) {
    const level = (await import('../levels/' + id + '/index.js')).default({});
    const track = level.createTrack();
    const { chaseHeight, chaseDistance } = level.camera;
    for (const distance of [peak, peak + track.length]) {
      close(
        chaseHeight(track, { distance }) - chaseHeight(track, { distance: 0 }),
        rise * 0.7,
      );
      close(
        chaseDistance(track, { distance }) -
          chaseDistance(track, { distance: 0 }),
        back * 0.7,
      );
    }
  }
});

test('fractional takeoffs retain the full preview on later laps', () => {
  const takeoff = 500.3;
  const track = { ...flat, jumps: [{ takeoff, landingStart: 700 }] };
  const { road } = createChaseView({
    jumpPreview: { distance: 200, back: 30.5, repeatEachLap: true },
  });
  for (const lap of [0, 1, 5]) {
    const distance = takeoff + lap * flat.length;
    close(road(track, { distance }, 0, 0).station, distance - 20.5);
    const past = distance + 0.001;
    close(road(track, { distance: past }, 0, 0).station, past - 10.5);
  }
});
