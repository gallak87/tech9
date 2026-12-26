import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createVehicleState } from '../src/physics/index.js';
import { createMagneticBody } from '../src/physics/magnetic-body.js';
import { createRapierWorld } from '../src/physics/rapier-world.js';
import { SHIPS } from '../src/ships/catalog.js';
import { DT, measureTurn, track } from './handling-probe.mjs';

async function run({
  shipId = 'kestrel',
  speed = 170,
  steer = 1,
  airbrake = false,
  tuning,
  surface,
  shove = 0,
  ticks = 60,
} = {}) {
  const world = await createRapierWorld(),
    actor = world.createActor(),
    body = createMagneticBody({ track, dynamics: world, actor });
  const state = { ...createVehicleState(shipId), speed };
  if (tuning) state.tuning = tuning;
  try {
    body.reset(state);
    if (shove) {
      body.stage(state, { throttle: 1, steer: 0 }, DT);
      world.step(DT);
      body.finish(state);
      actor.setVelocity(new T.Vector3(shove, 0, state.speed));
    }
    for (let i = 0; i < ticks; i++) {
      body.stage(state, { throttle: 1, steer, airbrake }, DT, { surface });
      world.step(DT);
      body.finish(state);
    }
    const solved = actor.read(),
      direction = Math.atan2(solved.velocity.x, solved.velocity.z);
    return {
      state,
      velocity: solved.velocity,
      slip: Math.abs(
        Math.atan2(
          Math.sin(state.heading - direction),
          Math.cos(state.heading - direction),
        ),
      ),
    };
  } finally {
    world.dispose();
  }
}

test('at matched entry a tap places each ship earlier and a hold carries a longer slide', async (t) => {
  for (const { id } of SHIPS) {
    await t.test(id, async () => {
      const steer = await measureTurn(id, 'steer');
      const brake = await measureTurn(id, 'brake');
      const tap = await measureTurn(id, 'tap');
      const hold = await measureTurn(id, 'hold');
      assert.ok(steer.firstDegMs <= 60 && tap.firstDegMs < steer.firstDegMs);
      assert.ok(tap.yaw125Deg > steer.yaw125Deg);
      assert.ok(
        tap.shift250M > steer.shift250M && tap.shift250M > hold.shift250M,
      );
      assert.ok(hold.turnMs < tap.turnMs && tap.turnMs < steer.turnMs);
      assert.ok(hold.peakSlipDeg > 1.5 * tap.peakSlipDeg);
      assert.ok(hold.settleMs > tap.settleMs && hold.settleMs < 350);
      assert.ok(tap.exitKmh > hold.exitKmh && hold.exitKmh > brake.exitKmh);
      assert.ok(tap.sectorMs < hold.sectorMs && hold.sectorMs < brake.sectorMs);
    });
  }
});

test('boost speed preserves turning grip for every handling profile and steering direction', async () => {
  for (const { id: shipId } of SHIPS)
    for (const steer of [-1, 1]) {
      const cruise = await run({ shipId, speed: 112, steer }),
        boost = await run({ shipId, speed: 220, steer });
      assert.ok(
        boost.slip < 0.2,
        `${shipId}: boosted travel trails the nose by ${boost.slip} radians`,
      );
      assert.ok(
        Math.abs(boost.slip - cruise.slip) < 0.025,
        'boost must not substantially lengthen the grip response',
      );
      assert.ok(
        Math.abs(boost.state.lateral) > Math.abs(cruise.state.lateral) * 1.3,
        'faster travel keeps its steering authority',
      );
    }
});

test('normal grip keeps approved yaw while airbraking and slippery surfaces retain their drift', async () => {
  const normal = await run(),
    airbrake = await run({ airbrake: true }),
    slick = await run({ surface: { grip: 0.5 } });
  assert.ok(
    Math.abs(normal.state.heading + 0.5725) < 0.015,
    'grip correction must not change the 0.3-assist yaw response',
  );
  assert.ok(
    airbrake.slip > normal.slip * 1.5,
    'airbraking still permits a wider slide',
  );
  assert.ok(
    slick.slip > normal.slip * 1.5,
    'authored low-grip surfaces still affect handling',
  );
});

test('player adjustments trade magnetic grip for rotation and sharper airbraking for speed', async () => {
  const planted = await run({ tuning: { grip: -3 } });
  const agile = await run({ tuning: { grip: 3 } });
  assert.ok(agile.slip > planted.slip);
  assert.ok(Math.abs(agile.state.heading) > Math.abs(planted.state.heading));
  const brake = (airbrake) =>
    run({ speed: 80, steer: 0.45, airbrake: true, tuning: { airbrake } });
  const gradual = await brake(-3);
  const sharp = await brake(3);
  assert.ok(Math.abs(sharp.state.heading) > Math.abs(gradual.state.heading));
  assert.ok(sharp.state.speed < gradual.state.speed);
});

test('grip gradually dissipates a lateral shove instead of replacing collision velocity', async () => {
  const first = await run({ steer: 0, shove: 20, ticks: 1 }),
    settled = await run({ steer: 0, shove: 20, ticks: 60 });
  assert.ok(
    first.velocity.x > 18 && first.velocity.x < 20,
    'the next handling tick retains most of the shove',
  );
  assert.ok(
    first.state.lateral > 0,
    'earned contact momentum changes the accepted path',
  );
  assert.ok(
    settled.velocity.x > 0 && settled.velocity.x < 1,
    'grip settles without reversing the shove',
  );
});
