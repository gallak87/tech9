import assert from 'node:assert/strict';
import test from 'node:test';
import { createVehicleState, getVehiclePace } from '../../physics/index.js';
import { previewCourse } from '../../race/ai-course.js';
import {
  DRIVER_PROFILES,
  driverProfile,
  getRacerControl,
} from '../../race/ai-driver.js';
import { vehicleHandling } from '../../ships/catalog.js';
import { createLevel2Track } from './track/model.js';

const track = createLevel2Track();
const ship = createVehicleState('kestrel');
const handling = vehicleHandling(ship);
const frame = track.sample(0);
const straight = { ...track, sample: () => frame };
const preview = (road, driver, distance, speed) =>
  previewCourse(
    road,
    { ...ship, distance, speed },
    handling,
    getVehiclePace(ship.shipId, road.pace),
    driver,
  );

test('Asterion lowers cornering loads only on Easy and Medium', () => {
  for (const difficulty of ['easy', 'medium']) {
    const standard = driverProfile({}, difficulty);
    assert.ok(
      driverProfile(track, difficulty).cornerLoad < standard.cornerLoad,
    );
    assert.deepEqual(standard, DRIVER_PROFILES[difficulty]);
  }
  assert.deepEqual(driverProfile(track, 'hard'), DRIVER_PROFILES.hard);
});

for (const difficulty of Object.keys(DRIVER_PROFILES)) {
  const driver = driverProfile(track, difficulty);
  test(`Asterion ${difficulty} scales bends by cruise and keeps both launch targets`, () => {
    const bend = {
      ...track,
      sample: () => ({ ...frame, curvature: 0.005 }),
    };
    const base = preview({ ...bend, aiScaleWithPace: false }, driver, 0, 100);
    const scaled = preview(bend, driver, 0, 100);
    assert.ok(Math.abs(scaled.cornerSpeed / base.cornerSpeed - 1.8) < 1e-9);
    for (const jump of track.jumps) {
      const lip = preview(track, driver, jump.takeoff - 20, 220);
      assert.equal(lip.launchSpeed, 202);
      assert.equal(lip.approachSpeed, 202);
    }
  });

  test(`Asterion ${difficulty} sees a bend or launch early at boost speed`, () => {
    const drive = (road, speed) =>
      getRacerControl({ ...ship, speed }, road, { difficulty });
    const bend = {
      ...straight,
      sample: (s) => ({
        ...frame,
        curvature: s >= 350 && s <= 440 ? 0.012 : 0,
      }),
    };
    const launch = {
      ...straight,
      jumps: [{ takeoff: 400, targetSpeed: 170 }],
    };
    for (const road of [bend, launch]) {
      assert.equal(drive({ ...road, aiScaleWithPace: false }, 280).brake, 0);
      assert.ok(drive(road, 280).brake > 0);
      assert.equal(drive(road, 112).brake, 0);
    }
    assert.equal(preview(launch, driver, 380, 200).launchSpeed, 170);
  });
}

test('a faster approach gives rivals more time to line up with a pickup', () => {
  const devices = [{ type: 'aegis', distance: 240, lateral: 8 }];
  const steer = (speed) =>
    getRacerControl({ ...ship, speed }, straight, { devices }).steer;
  assert.equal(Math.abs(steer(112)), 0);
  assert.ok(Math.abs(steer(202)) > 0);
});
