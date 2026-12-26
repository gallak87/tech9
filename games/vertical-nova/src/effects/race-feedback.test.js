import test from 'node:test';
import assert from 'node:assert/strict';
import { airbrakeSlide, createRaceFeedback } from './race-feedback.js';

test('airbrake feedback follows sideslip and fades as grip returns', () => {
  const road = { grounded: true, airbraking: true, slipSpeed: 25 };
  const sample = (previous, patch = {}, speed = 100) =>
    airbrakeSlide(previous, { ...road, ...patch }, speed, 1 / 120);
  assert.equal(sample(0, { slipSpeed: 0 }), 0);
  assert.equal(sample(0, { airbraking: false }), 0);
  assert.equal(sample(0), 1);
  assert.equal(sample(0, { slipSpeed: -50 }, 200), -1);
  assert.equal(sample(0, {}, 10), 0);
  const off = { airbraking: false };
  const tail = sample(1, { ...off, slipSpeed: 12 });
  assert.ok(tail > 0 && tail < 0.5);
  assert.equal(sample(tail, { ...off, slipSpeed: -12 }), 0);
  let level = 1;
  for (let i = 0; i < 31; i++) level = sample(level, off);
  assert.equal(level, 0);
});

const frame = (time, extra = {}) => ({
  state: { time, speed: 112, boosting: false },
  mode: 'racing',
  ...extra,
});
test('camera impulses distinguish hits from confirms, settle fully, and pause in simulation time', () => {
  const hit = createRaceFeedback(),
    confirm = createRaceFeedback();
  for (const controller of [hit, confirm]) controller.update(frame(1));
  hit.event({ type: 'combat-hit', time: 1, payload: { kind: 'arc' } });
  confirm.event({ type: 'combat-confirm', time: 1, payload: { kind: 'arc' } });
  const a = hit.update(frame(1.04)),
    b = confirm.update(frame(1.04));
  assert.ok(Math.abs(a.position[2]) > Math.abs(b.position[2]) * 3);
  assert.deepEqual(hit.update(frame(1.04, { mode: 'paused' })), a);
  assert.deepEqual(hit.update(frame(1.04)), a);
  assert.deepEqual(hit.update(frame(3)).position, [0, 0, 0]);
});

test('wall/racer impacts are directional and bounded even with overlapping weapon fire', () => {
  const controller = createRaceFeedback();
  controller.update(frame(1));
  for (let i = 0; i < 100; i++)
    controller.event({
      type: 'impact',
      time: 1,
      payload: { severity: 1, side: -1 },
    });
  const response = controller.update(frame(1.03));
  assert.ok(response.position[0] < 0);
  assert.ok(Math.abs(response.rotation[2]) <= 0.018);
  assert.ok(Math.abs(response.position[2]) <= 0.155);
  assert.ok(response.impact <= 1);
  assert.deepEqual(
    controller.update(frame(0)).position,
    [0, 0, 0],
    'time resets clear all pulses',
  );
});

test('speed feedback keeps its onset and four-degree limit through a fast descent', () => {
  const controller = createRaceFeedback();
  const at = (speed) =>
    controller.update(frame(0, { state: { time: 0, speed } }));
  assert.equal(at(35).speed, 0);
  const cruise = at(155);
  const draft = at(1000 / 3.6);
  const peak = at(1300 / 3.6);
  assert.ok(cruise.speed > 0 && cruise.speed < draft.speed && draft.speed < 1);
  assert.equal(peak.speed, 1);
  assert.equal(peak.fov, 4);
  assert.equal(at(400).fov, peak.fov);
});

test('Slipstream fades the airflow without changing camera feedback', () => {
  const controller = createRaceFeedback();
  const cruise = controller.update(frame(0));
  const active = controller.update(frame(0.1, { drafting: true }));
  assert.ok(active.draft > 0 && active.draft < 1);
  assert.deepEqual(active, { ...cruise, draft: active.draft });
  const released = controller.update(frame(0.2));
  assert.ok(released.draft < active.draft);
  assert.deepEqual(controller.update(frame(0)), cruise);
});

test('speed, boost and Vector have distinct FOV levels; reduced motion removes all added movement', () => {
  const controller = createRaceFeedback();
  const cruise = controller.update(frame(0));
  let boost;
  for (let i = 1; i <= 30; i++)
    boost = controller.update(
      frame(i / 60, {
        state: { time: i / 60, speed: 112, boosting: true },
      }),
    );
  assert.ok(boost.fov > cruise.fov + 3.8);
  assert.ok(
    controller.update(frame(0.51, { catapulting: true })).fov > boost.fov,
  );
  controller.event({
    type: 'pickup-activate',
    time: 0.51,
    payload: { kind: 'repulsor' },
  });
  const quiet = controller.update(
    frame(0.54, { reducedMotion: true, heat: 1 }),
  );
  assert.equal(quiet.fov, 0);
  assert.deepEqual(quiet.position, [0, 0, 0]);
  assert.deepEqual(quiet.rotation, [0, 0, 0]);
  assert.equal(controller.update(frame(0.55, { mode: 'title' })).fov, 0);
});

test('hot contact produces a small deterministic tremor, without accumulating or persisting after reset', () => {
  const controller = createRaceFeedback();
  const hot = controller.update(frame(10, { heat: 1 }));
  assert.ok(hot.position.some((v) => v !== 0));
  assert.deepEqual(controller.update(frame(10, { heat: 1 })), hot);
  controller.event({ type: 'road-recovery', time: 10 });
  assert.ok(
    controller.update(frame(10.1)).rotation.every((value) => value === 0),
  );
});

test('later Arc contacts still respond gently during damage grace', () => {
  const responses = ['player', 'rook'].map((target) => {
    const feedback = createRaceFeedback();
    feedback.update(frame(1));
    feedback.event({
      type: 'combat-contact',
      time: 1,
      payload: { kind: 'arc', target },
    });
    return feedback.update(frame(1.025));
  });
  assert.ok(responses[0].impact > responses[1].impact);
  assert.ok(responses[1].impact > 0);
  assert.ok(responses[0].position.every((value) => Math.abs(value) < 0.02));
});

test('received weapons rattle for their whole bounded recovery, while shields and reduced motion suppress it', () => {
  for (const [kind, duration] of [
    ['ion', 1],
    ['arc', 2],
    ['repulsor', 3],
  ]) {
    const feedback = createRaceFeedback();
    feedback.event({ type: 'combat-hit', time: 1, payload: { kind } });
    const sustained = feedback.update(frame(1 + duration * 0.5));
    assert.ok(sustained.hullHeave !== 0);
    assert.ok(sustained.position[1] !== 0);
    assert.deepEqual(
      feedback.update(frame(1 + duration, { mode: 'paused' })),
      sustained,
    );
    const ended = feedback.update(frame(1 + duration));
    assert.equal(Math.abs(ended.hullHeave), 0);
    assert.deepEqual(ended.position, [0, 0, 0]);
    feedback.event({
      type: 'combat-hit',
      time: 5,
      payload: { kind, shielded: true },
    });
    assert.equal(Math.abs(feedback.update(frame(5.6)).hullHeave), 0);
    feedback.event({ type: 'combat-hit', time: 8, payload: { kind } });
    assert.equal(
      feedback.update(frame(8.1, { reducedMotion: true })).hullHeave,
      0,
    );
  }
});

test('a polarity catch seats the hull once and leaves no impact or residual camera offset', () => {
  const feedback = createRaceFeedback();
  const neutral = feedback.update(frame(1));
  const catchDeck = { type: 'polarity-land', time: 1 };
  feedback.event(catchDeck);
  const peak = feedback.update(frame(1.07));
  assert.ok(peak.hullHeave < -0.23);
  assert.ok(peak.fov < neutral.fov);
  assert.equal(peak.impact, 0);
  assert.deepEqual(feedback.update(frame(1.07, { mode: 'paused' })), peak);
  assert.deepEqual(feedback.update(frame(1.3)), neutral);
  for (const interrupt of ['road-recovery', 'road-departure', 'reduced']) {
    feedback.reset();
    feedback.event(catchDeck);
    if (interrupt === 'reduced')
      assert.deepEqual(feedback.update(frame(1.04, { reducedMotion: true })), {
        ...neutral,
        speed: 0,
        fov: 0,
      });
    else feedback.event({ type: interrupt, time: 1.04 });
    assert.deepEqual(feedback.update(frame(1.07)), neutral);
  }
});
