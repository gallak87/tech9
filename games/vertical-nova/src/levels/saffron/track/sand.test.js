import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { createVehicleState } from '../../../physics/index.js';
import { createSaffronRuntime } from '../runtime.js';
import { createSaffronTrack } from './model.js';
import {
  createSandTrail,
  getSandContacts,
  saffronSandExposure,
  visitSaffronCuts,
} from './sand.js';
import { createCutMask } from './cut-mask.js';

function cross(trail, row, lateral, time, grounded = true) {
  const start = { distance: row, lateral, time, grounded };
  for (let i = 0; i < 8; i++) {
    const next = {
      ...start,
      distance: start.distance + 2,
      time: start.time + 1 / 120,
    };
    trail.advance(start, next, grounded);
    Object.assign(start, next);
  }
}

test('a crossing opens eight metres behind the hull, then refills in three seconds in the contact sampler and material', (t) => {
  const track = createSaffronTrack();
  const trail = createSandTrail({ track });
  const sand = new T.MeshStandardMaterial();
  const mask = createCutMask(track, sand);
  const shader = { ...T.ShaderLib.standard, uniforms: {} };
  sand.onBeforeCompile(shader);
  const texture = shader.uniforms.scoured.value;
  const { width, height, data } = texture.image;
  t.after(() => {
    mask.dispose();
    sand.dispose();
    trail.dispose();
  });
  assert.match(shader.fragmentShader, /cleared >= .5/);
  const row = 700;
  const sample = (x, time) => saffronSandExposure(track, row + 0.5, x, time);
  const pixel = (x) =>
    data[
      Math.floor(mask.offset(0, row + 0.5) * height) * width +
        Math.floor((x / track.width + 0.5) * width)
    ];
  cross(trail, row, 9, 0, false);
  assert.equal(trail.snapshot().length, 0);
  assert.equal(sample(9, 0), 1);
  cross(trail, row, 9, 0);
  const born = trail.snapshot()[0][2];
  mask.update(born);
  for (const x of [4.5, 5.2, 9, 12.8, 13.5]) {
    assert.equal(pixel(x) >= 128, sample(x, born) === 0);
  }
  assert.equal(sample(9, born + 1), 0);
  assert.equal(sample(12.8, born + 2.5), 1);
  assert.equal(sample(9, born + 2.99), 0);
  mask.update(born + 2.99);
  assert.ok(pixel(9) >= 128);
  assert.equal(sample(9, born + 3), 1);
  mask.update(born + 3);
  assert.equal(pixel(9), 0);
});

test('a cut from any of the ten hulls refills for everyone exactly three seconds later', (t) => {
  const track = createSaffronTrack();
  const pilots = Array.from({ length: 10 }, (_, i) =>
    createSandTrail({ track, presentation: i === 0 }),
  );
  t.after(() => pilots.forEach((p) => p.dispose()));
  for (const [i, leader] of pilots.entries()) {
    cross(leader, 700, 9, i * 4);
    const created = leader.snapshot()[0][2];
    for (const pilot of pilots) {
      const sample = (age) =>
        pilot.contact({ distance: 700.5, lateral: 9, time: created + age });
      assert.equal(sample(3 - 1 / 120), 0);
      assert.equal(sample(3), 1);
    }
  }
});

test('ten pilots retain two separate deep lee cuts for lap two and leave fresh sand between them', (t) => {
  const track = createSaffronTrack();
  const field = Array.from({ length: 10 }, (_, i) =>
    createSandTrail({ track, presentation: i === 0 }),
  );
  t.after(() => field.forEach((o) => o.dispose()));
  const lanes = [1, 14, 7, -5, 20, 2, 12, 8, -2, 5];
  field.forEach((driver, i) => cross(driver, 10792, lanes[i], 50 + i * 0.1));
  const cuts = [];
  visitSaffronCuts(track, 110, (row, x, r) => {
    if (row === 10800) cuts.push([x, r]);
  });
  assert.deepEqual(cuts, [
    [1, 4],
    [14, 4],
  ]);
  for (const driver of field) {
    const state = { distance: track.length + 10800.5, time: 110, speed: 196 };
    for (const x of [1, 14])
      assert.equal(driver.contact({ ...state, lateral: x }), 0);
    for (const x of [-5, 7, 20])
      assert.equal(driver.contact({ ...state, lateral: x }), 1);
    const plan = driver.aiHazardPlan({ ...state, lateral: 14 });
    assert.equal(plan.lane, 14);
  }
  const other = createSandTrail({ track, dynamics: {}, presentation: false });
  assert.equal(other.contact({ distance: 10800, lateral: 1, time: 110 }), 1);
  other.dispose();
  field.forEach((o) => o.reset());
  assert.equal(saffronSandExposure(track, 10800, 1, 110), 1);
});

test('leaders pay for fresh sand, followers inherit glass, manual recovery and replay preserve the cut', (t) => {
  const track = createSaffronTrack();
  const collisionWorld = { id: 'sand-fixture', version: 1, rulesId: 'clear' };
  const player = createSaffronRuntime({ track, collisionWorld });
  const rival = createSaffronRuntime({
    track,
    collisionWorld,
    presentation: false,
  });
  t.after(() => {
    player.dispose();
    rival.dispose();
  });
  const start = {
    ...createVehicleState(),
    distance: 10785,
    lateral: 9,
    speed: 196,
  };
  const lead = { ...start },
    follow = { ...start, time: 0.25 };
  const drive = {
    throttle: 1,
    steer: 0,
    brake: 0,
    airbrake: false,
    boost: false,
  };
  rival.reset({ state: lead });
  player.reset({ state: follow });
  for (let k = 0; k < 18; k++) rival.advance(lead, drive, 1 / 120);
  assert.equal(rival.readFrame().saffron.sandExposure, 1);
  assert.equal(getSandContacts(track).length, 1);
  const saved = JSON.parse(
    JSON.stringify({ motion: rival.snapshot(), state: lead }),
  );
  const continuation = () => {
    for (let k = 0; k < 12; k++) rival.advance(lead, drive, 1 / 120);
    return { motion: rival.snapshot(), state: { ...lead } };
  };
  const expected = continuation();
  Object.assign(lead, saved.state);
  rival.restore(saved.motion);
  assert.deepEqual(continuation(), expected);
  for (let k = 0; k < 18; k++) player.advance(follow, drive, 1 / 120);
  assert.equal(player.readFrame().saffron.sandExposure, 0);
  assert.ok(follow.speed > lead.speed + 6);
  assert.equal(player.snapshot().saffron.cuts.length, 0);
  rival.reset({ state: lead, reason: 'manual-recover' });
  assert.equal(saffronSandExposure(track, 10800, 9, 65), 0);
  assert.deepEqual(getSandContacts(track), []);
  rival.dispose();
  assert.equal(saffronSandExposure(track, 10800, 9, 65), 1);
  assert.deepEqual(getSandContacts(track), []);
});
