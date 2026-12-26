import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createWorksKit } from '@worldkit/environment/industrial';
import { createVehicleState } from '../../physics/index.js';
import { createRaceFeedback } from '../../effects/race-feedback.js';
import { createColossusTrack } from './track/model.js';
import { createColossusRockfall } from './environment/rockfall.js';
import { createColossusRuntime } from './runtime.js';
import { createColossusDynamics } from './dynamics.js';
import {
  ROCKFALLS,
  ROCK_PERIOD,
  ROCKS,
  sampleRock,
  rockfallCue,
  gravelSurface,
} from './rockfall.js';

const dt = 1 / 120;
const track = createColossusTrack();

test('second-lap rock warnings precede exposure and leave the receiver clear', () => {
  assert.ok(ROCKFALLS[0].start > track.jumps.at(-1).landingEnd);
  for (const area of ROCKFALLS) {
    const d = area.cue + track.length;
    assert.ok(area.start - area.cue > 350);
    for (const distance of [area.cue, d - 1, d + track.length])
      assert.equal(rockfallCue(track, 0, distance), null);
    assert.deepEqual(rockfallCue(track, 0, d), {
      id: area.id,
      side: area.side,
    });
    assert.equal(
      rockfallCue(track, 0, track.length + area.distance + 24),
      null,
    );
  }
});

test('every active chute has boulders both falling and crossing the road throughout its cycle', () => {
  for (const area of ROCKFALLS) {
    const rocks = ROCKS.filter((rock) => rock.area === area);
    for (const rock of rocks) {
      assert.ok(rock.radius >= 5, rock.id);
      assert.equal(
        sampleRock(track, rock, rock.offset + ROCK_PERIOD - dt),
        null,
        rock.id + ' must clear the road before its next release',
      );
    }
    for (let tick = 0; tick <= ROCK_PERIOD * 120; tick++) {
      const live = [];
      for (const rock of rocks) {
        const p = sampleRock(track, rock, tick * dt);
        if (!p) continue;
        for (const other of live) {
          assert.ok(
            p.position.distanceTo(other.position) >= rock.radius + other.radius,
            rock.id + ' intersects ' + other.id,
          );
        }
        live.push({ ...p, radius: rock.radius, id: rock.id });
      }
      assert.ok(
        live.some((p) => p.dt < 0),
        area.id + ' has stopped pouring',
      );
      assert.ok(
        live.some((p) => p.dt >= 0 && Math.abs(p.lateral) < track.width / 2),
        area.id + ' has an empty road',
      );
    }
  }
});

test('physically separate line stays open at every phase of the continuous rockfall', () => {
  for (const rock of ROCKS) {
    let airborne = false,
      low = false,
      rebound = false;
    for (let i = 0; i < ROCK_PERIOD * 120; i++) {
      const p = sampleRock(track, rock, i * dt);
      if (!p) continue;
      const bottom = p.height - rock.radius;
      assert.ok(bottom >= -1e-6, rock.id);
      if (bottom < 4) {
        assert.ok(p.lateral + rock.radius < 13, rock.id);
        low = true;
      }
      if (p.dt < 0 && bottom > 10) airborne = true;
      if (p.dt > 0 && bottom > 0.25) rebound = true;
    }
    assert.ok(airborne && low && rebound, rock.id);
  }
});

test('small loose stones reduce grip and rattle only grounded ships on the marked shoulder', () => {
  const state = Object.assign(createVehicleState(), {
    distance: track.length + 7755,
    time: 0.4,
    lateral: -16,
    speed: 150,
  });
  assert.ok(gravelSurface(track, state).grip < 1);
  assert.equal(gravelSurface(track, { ...state, distance: 7755 }), null);
  assert.equal(gravelSurface(track, { ...state, lateral: 5 }), null);
  const runtime = createColossusRuntime({ track });
  const feedback = createRaceFeedback();
  try {
    runtime.reset({ state });
    const events = runtime.advance(state, { throttle: 1 }, dt);
    const gravel = events.find((e) => e.type === 'colossus-gravel-contact');
    assert.ok(gravel);
    assert.equal(state.energy, 100);
    feedback.event({ ...gravel, time: state.time });
    const sample = (reducedMotion = false) =>
      feedback.update({
        mode: 'racing',
        state: { ...state, time: state.time + 0.03 },
        reducedMotion,
      });
    assert.notEqual(sample().hullHeave, 0);
    assert.equal(sample(true).hullHeave, 0);
    const saved = runtime.snapshot();
    runtime.reset({ state });
    runtime.restore(saved);
    assert.deepEqual(runtime.snapshot(), saved);
  } finally {
    runtime.dispose();
  }
});

test('a boulder breaks for the field once, costs real speed and throws each hull sideways', async () => {
  const dynamics = await createColossusDynamics({ track });
  const runtime = createColossusRuntime({ track, dynamics });
  const rival = createColossusRuntime({ track, dynamics });
  try {
    for (const id of ['kestrel', 'shrike', 'bastion', 'needle']) {
      const state = Object.assign(
        createVehicleState(id),
        track.scenarios['breaker-impact'],
      );
      const run = () => {
        const events = [];
        for (let i = 0; i < 17; i++)
          events.push(...runtime.advance(state, { throttle: 1 }, dt));
        return {
          events,
          state: { ...state },
          broken: rival.readFrame().rockfall.broken,
        };
      };
      dynamics.reset();
      runtime.reset({ state });
      const save = structuredClone({
        state,
        runtime: runtime.snapshot(),
        world: dynamics.snapshot(),
      });
      const result = run();
      const hits = result.events.filter(
        (e) => e.payload?.source === 'colossus-rock',
      );
      assert.equal(hits.length, 1, id);
      assert.ok(state.speed < 157 && state.speed > 80, id);
      assert.ok(Math.abs(state.lateralSpeed) > 3, id);
      assert.equal(result.broken.length, 1);
      assert.equal(result.broken[0].key, hits[0].payload.collider);
      const exposed = rival.readFrame().rockfall;
      exposed.broken.length = 0;
      assert.equal(runtime.readFrame().rockfall.broken.length, 1);
      Object.assign(state, save.state);
      runtime.restore(save.runtime);
      dynamics.restore(save.world);
      assert.deepEqual(run(), result);
      dynamics.reset();
      Object.assign(state, save.state, {
        distance: save.state.distance - track.length,
      });
      runtime.reset({ state });
      assert.equal(run().broken.length, 0);
      assert.ok(state.speed >= save.state.speed);
    }
  } finally {
    rival.dispose();
    runtime.dispose();
    dynamics.dispose();
  }
});

test('ore geometry follows each sampled pose, remains visible in reduced motion and clears on replay', () => {
  const kit = createWorksKit({ finish: null });
  const view = createColossusRockfall({ track, kit });
  try {
    const loads = view.group.getObjectByName('Colossus / rolling quarry loads');
    const time = 69.05;
    const state = { distance: track.length + 9200 };
    const settings = { reducedMotion: true };
    view.update({ time, state, settings });
    const visible = ROCKS.map((rock) => sampleRock(track, rock, time)).filter(
      Boolean,
    );
    assert.equal(loads.count, visible.length);
    const m = new T.Matrix4();
    for (let i = 0; i < loads.count; i++) {
      loads.getMatrixAt(i, m);
      assert.ok(
        new T.Vector3()
          .setFromMatrixPosition(m)
          .distanceTo(visible[i].position) < 0.001,
      );
    }
    view.update({
      time,
      state,
      settings,
      motion: { rockfall: { broken: [{ time, key: visible[0].key }] } },
    });
    assert.equal(loads.count, visible.length - 1);
    view.update({ time, state: { distance: 9200 } });
    assert.equal(loads.parent.visible, false);
  } finally {
    view.dispose();
    view.dispose();
    kit.dispose();
  }
});
