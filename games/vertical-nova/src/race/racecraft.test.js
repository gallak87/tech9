import assert from 'node:assert/strict';
import test from 'node:test';
import { planRacecraft } from './racecraft.js';

const course = { minLane: -12, maxLane: 12, period: 0, canPass: true };
const options = {
  longitudinalPeriod: 1000,
  reference: 0,
  fixedLane: null,
  laneSpeed: 9,
  desiredSpeed: 145,
  preview: 1.25,
  commit: 1.05,
  headway: 0.68,
};
const driver = { shipId: 'kestrel', distance: 100, lateral: 0, speed: 118 };
const car = (distance, lateral, speed = driver.speed, lateralSpeed = 0) => ({
  ...driver,
  distance,
  lateral,
  speed,
  lateralSpeed,
});
const leader = car(146, 0, 82);

test('speed-aware traffic sees a fast closing pass beyond the usual scan distance', () => {
  const fast = { ...driver, speed: 260 };
  const plan = (speed, speedAwareTraffic) =>
    planRacecraft(
      fast,
      [car(330, 0, speed)],
      { ...course, speedAwareTraffic },
      { ...options, desiredSpeed: 280 },
      null,
      0,
    ).plan.mode;
  assert.equal(plan(40, false), 'line');
  assert.equal(plan(40, true), 'pass');
  assert.equal(plan(250, true), 'line');
});

test('a closing rival starts a pass toward the clear side and gives room to a faster car behind', () => {
  const closingFromBehind = car(88, 6.8, 146);
  const decision = planRacecraft(
    driver,
    [leader, closingFromBehind],
    course,
    options,
    null,
    0,
  );
  assert.equal(decision.plan.mode, 'pass');
  assert.ok(decision.lane < -5);
  assert.equal(decision.speedLimit, Infinity);
});

test('a boxed-in rival follows and holds the line rather than squeezing into traffic', () => {
  const boxed = [leader, car(98, -6.8), car(102, 6.8)];
  const decision = planRacecraft(driver, boxed, course, options, null, 0);
  assert.equal(decision.plan.mode, 'follow');
  assert.equal(decision.lane, 0);
  assert.ok(decision.speedLimit < options.desiredSpeed);
});

test('a close pass sheds speed while the driver moves out from behind a leader', () => {
  const decision = planRacecraft(
    driver,
    [car(110, 0, 90)],
    course,
    options,
    null,
    0,
  );
  assert.equal(decision.plan.mode, 'pass');
  assert.ok(Math.abs(decision.lane) > 5);
  assert.ok(decision.speedLimit < driver.speed);
});

test('urgent braking checks new traffic between tactical updates', () => {
  const open = planRacecraft(driver, [], course, options, null, 0);
  const blocked = planRacecraft(
    driver,
    [car(108, 0, 60)],
    course,
    options,
    open.plan,
    0.025,
  );
  assert.equal(blocked.plan, open.plan);
  assert.equal(blocked.lane, 0);
  assert.ok(blocked.speedLimit < driver.speed);
});

test('a pass survives a transient opening and releases at commitment expiry or for traffic', () => {
  const pass = planRacecraft(driver, [leader], course, options, null, 0);
  assert.equal(pass.plan.mode, 'pass');
  const open = planRacecraft(driver, [], course, options, pass.plan, 0.2);
  assert.equal(open.lane, pass.lane);
  assert.equal(open.plan.holdUntil, pass.plan.holdUntil);
  const expired = planRacecraft(driver, [], course, options, open.plan, 1.2);
  assert.equal(expired.lane, 0);
  const cutIn = car(
    102,
    pass.lane * 1.6,
    driver.speed,
    Math.sign(-pass.lane) * 4.5,
  );
  const unsafe = planRacecraft(
    driver,
    [cutIn],
    course,
    options,
    open.plan,
    0.4,
  );
  assert.equal(unsafe.lane, 0, 'predict a car moving into the committed line');
});

test('a tight section or mandatory lane removes elective passing', () => {
  const tight = planRacecraft(
    driver,
    [leader],
    { ...course, canPass: false },
    options,
    null,
    0,
  );
  assert.equal(tight.lane, 0);
  assert.equal(tight.plan.mode, 'follow');
  const shelter = planRacecraft(
    driver,
    [car(112, -9, 70)],
    course,
    { ...options, fixedLane: -9 },
    tight.plan,
    0.01,
  );
  assert.equal(shelter.lane, -9);
  assert.equal(shelter.plan, null);
  assert.ok(shelter.speedLimit < driver.speed);
});

test('traffic wraps across circuit and tube seams, and an open finish stays open', () => {
  const lapEnd = { ...driver, distance: 980 };
  const lapStart = car(26, 0, 82);
  const circuit = planRacecraft(lapEnd, [lapStart], course, options, null, 0);
  assert.equal(circuit.plan.mode, 'pass');
  const sprint = planRacecraft(
    lapEnd,
    [lapStart],
    course,
    { ...options, longitudinalPeriod: 0 },
    null,
    0,
  );
  assert.equal(sprint.lane, 0);
  assert.equal(sprint.speedLimit, Infinity);

  const tube = planRacecraft(
    { ...driver, lateral: 21 },
    [car(112, -21, 70)],
    { ...course, period: 44 },
    { ...options, fixedLane: 21 },
    null,
    0,
  );
  assert.ok(tube.speedLimit < driver.speed);
});
