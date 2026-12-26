import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createSimulationWorld } from '../../core/simulation.js';
import { createVehicleState, getVehiclePace } from '../../physics/index.js';
import { getRacerControl } from '../../race/ai-driver.js';
import { createThermalSurfaces } from './environment/thermal-surfaces.js';
import { HELION_ECLIPSE, sampleHelionThermal } from './thermal.js';
import createLevel from './index.js';

const level = createLevel();
const track = level.createTrack();
const { cruiseSpeed, boostSpeed } = getVehiclePace('kestrel', track.pace);
const eclipse = track.thermalZones.find((zone) => zone.kind === 'eclipse');
const dt = 1 / 120;

test('the moving plasma mesh and the fixed furnace tips agree with the contact sampler in both presets', (t) => {
  const surfaces = createThermalSurfaces(track);
  t.after(() => surfaces.dispose());
  const ribbon = surfaces.group.getObjectByName(
    eclipse.label + ' / physical heat boundary',
  );
  const { position, uv } = ribbon.geometry.attributes;
  const p = new Vector3();
  const sample = (s, x, time) =>
    sampleHelionThermal(track, s, x, time).exposure;
  for (const time of [0, 0.49, 0.73, 1.37, 2.21, 57.09]) {
    surfaces.update({ time, settings: { quality: 'high' } });
    const high = position.array.slice();
    surfaces.update({
      time,
      settings: { quality: 'low', reducedMotion: true },
    });
    assert.deepEqual(position.array, high);
    let movingRows = 0,
      previous;
    for (let i = 0; i < position.count; i++) {
      if (uv.getX(i) !== 0) continue;
      let last = i;
      while (uv.getX(last) !== 1) last++;
      const s = eclipse.start + uv.getY(i) * (eclipse.end - eclipse.start);
      const frame = track.sample(s);
      const xAt = (index) =>
        p
          .fromBufferAttribute(position, index)
          .sub(frame.position)
          .dot(frame.right);
      const min = xAt(i),
        max = xAt(last);
      assert.ok(
        min >= HELION_ECLIPSE.shelterEdge - 0.001 &&
          max <= track.width / 2 + 0.001 &&
          min <= max + 0.001,
      );
      if (
        previous &&
        (previous.max - previous.min > 0.001 || max - min > 0.001)
      ) {
        assert.ok(
          Math.abs(previous.min - min) < 0.31 &&
            Math.abs(previous.max - max) < 0.31,
        );
      }
      previous = { min, max };
      if (max - min > 0.05) {
        movingRows++;
        assert.ok(sample(s, (min + max) / 2, time) > 0);
        for (const x of [min - 0.015, max + 0.015]) {
          if (x > track.width / 2) continue;
          const tooth =
            x > HELION_ECLIPSE.toothEdge &&
            eclipse.furnaces.some(([a, b]) => s >= a && s <= b);
          assert.equal(sample(s, x, time), tooth ? 25 : 0);
        }
      }
    }
    assert.ok(movingRows > 200);
    for (const [a, b] of eclipse.furnaces) {
      const tooth = surfaces.group.getObjectByName(
        'Solar furnace ' + a + ' / physical heat boundary',
      );
      const first = tooth.geometry.attributes.position;
      const frame = track.sample(a);
      const edge = p
        .fromBufferAttribute(first, 0)
        .sub(frame.position)
        .dot(frame.right);
      assert.ok(Math.abs(edge - HELION_ECLIPSE.toothEdge) < 0.001);
      assert.equal(sample((a + b) / 2, edge + 0.01, time), 25);
    }
  }
});

test('the projected moving shadow predicts contact along its entire oblique edge', (t) => {
  const surfaces = createThermalSurfaces(track);
  t.after(() => surfaces.dispose());
  const cue = surfaces.group.getObjectByName(
    eclipse.label + ' / shadow and refuge',
  );
  const { pitch, opening, edge, slant, warning, travel } =
    cue.material.uniforms;
  assert.equal(cue.geometry.attributes.uv.getY(0), -warning.value);
  assert.ok(warning.value / boostSpeed > 1.5);
  for (let i = 0; i < 80; i++) {
    const time = i / 40;
    surfaces.update({
      time: 0,
      state: { time, distance: eclipse.start },
      mode: 'racing',
    });
    for (let s = eclipse.start; s <= eclipse.end; s += 13.2) {
      for (const x of [-27, -21, -13, -8, -7.95, 0, 9, 17, 19, 27]) {
        const lag = s - eclipse.start - slant.value * x - travel.value;
        const offset = lag - Math.round(lag / pitch.value) * pitch.value;
        if (Math.abs(Math.abs(offset) - opening.value / 2) < 1e-5) continue;
        const tooth =
          x > HELION_ECLIPSE.toothEdge &&
          eclipse.furnaces.some(([a, b]) => s >= a && s <= b);
        const covered =
          x <= edge.value || (!tooth && Math.abs(offset) < opening.value / 2);
        const sample = sampleHelionThermal(track, s, x, time);
        assert.equal(sample.sheltered, covered);
        assert.equal(sample.contactStrength, covered ? 0 : 1);
        assert.equal(sample.cooling, covered ? 12 : 0);
      }
    }
  }
});

test('both supported passages and powered receivers stay in cool shade', () => {
  for (const jump of track.jumps) {
    for (let s = jump.takeoff - 120; s <= jump.landingEnd + 32; s += 2) {
      for (const lateral of [-26, -18, -9, -3, 13]) {
        const airborne = lateral > 0 && track.isGap(s, lateral);
        const sample = sampleHelionThermal(track, s, lateral, 5, { airborne });
        assert.equal(sample.contactStrength, 0);
        assert.equal(sample.sheltered, true);
        assert.equal(sample.cooling, 12);
        if (lateral < 0) assert.equal(track.isGap(s, lateral), false);
      }
    }
  }
});

test('cruise can follow the shadow, boost must reach for its forward tip', async (t) => {
  const world = await createSimulationWorld(level, { track });
  const runtime = level.createRuntime(world);
  t.after(() => {
    runtime.dispose();
    world.dispose();
  });
  function cross(speed, followTip) {
    world.dynamics.reset();
    const state = {
      ...createVehicleState(),
      speed,
      distance: eclipse.start,
      lateral: -2,
      time: (HELION_ECLIPSE.pitch - 18) / HELION_ECLIPSE.speed,
    };
    runtime.reset({ state });
    let firstFire,
      hotTicks = 0;
    for (let i = 0; i < 850 && state.distance < eclipse.end; i++) {
      // Use only the steering controller. Throttle and boost stay held, with
      // the AI hazard planner absent so the driver never flees to the eave.
      const lane = followTip
        ? Math.min(14, (state.distance - eclipse.start) / 35 + 1)
        : -2;
      const { steer } = getRacerControl(state, track, {
        difficulty: 'hard',
        lane,
      });
      const events = runtime.advance(
        state,
        { steer, throttle: 1, boost: speed === boostSpeed },
        dt,
      );
      assert.ok(
        !events.some((e) => e.type === 'impact' || e.type === 'road-recovery'),
      );
      assert.ok(state.lateral > HELION_ECLIPSE.shelterEdge);
      if (runtime.readFrame().contactAge === 0) {
        hotTicks++;
        firstFire ??= state.distance;
      }
    }
    assert.ok(state.distance >= eclipse.end);
    return {
      hotTicks,
      firstFire,
      speed: state.speed,
      heat: runtime.readFrame().heat,
    };
  }
  const cruise = cross(cruiseSpeed, false);
  const straight = cross(boostSpeed, false);
  const tip = cross(boostSpeed, true);
  assert.equal(cruise.hotTicks, 0);
  assert.ok(straight.hotTicks > 30 && straight.heat > 0);
  assert.equal(tip.hotTicks, 0);
  assert.ok(tip.speed > straight.speed + 30);
  t.diagnostic(JSON.stringify({ cruise, straight, tip }));
});

test('a heat-saturated Kestrel can pass under the right eave and cool in traffic at either speed', async (t) => {
  const world = await createSimulationWorld(level, { track });
  const { dynamics } = world;
  const pair = [-13, -21].map((lane) => ({
    lane,
    runtime: level.createRuntime({ ...world, presentation: false }),
  }));
  const [pilot, rival] = pair;
  t.after(() => {
    pair.forEach((p) => p.runtime.dispose());
    world.dispose();
  });
  const strip = track.thermalZones.find((zone) => zone.id === 'cooling-umbrae');
  for (const speed of [cruiseSpeed, boostSpeed]) {
    dynamics.reset();
    for (const p of pair) {
      p.state = {
        ...createVehicleState(),
        speed: p === pilot ? speed : 152,
        distance: eclipse.start - (p === pilot ? 40 : 8),
        lateral: p.lane,
      };
      p.runtime.reset({ state: p.state });
    }
    pilot.runtime.restore({ ...pilot.runtime.snapshot(), heat: 100 });
    let passStation;
    for (let i = 0; i < 800 && pilot.state.distance < strip.end; i++) {
      for (const p of pair) {
        const { steer } = getRacerControl(p.state, track, {
          difficulty: 'hard',
          lane: p.lane,
        });
        p.runtime.beginAdvance(
          p.state,
          {
            steer,
            throttle: p === pilot ? 1 : 0.78,
            boost: p === pilot && speed === boostSpeed,
          },
          dt,
        );
      }
      dynamics.step(dt);
      for (const p of pair) {
        const events = p.runtime.finishAdvance(p.state);
        assert.ok(
          !events.some(
            (e) => e.type === 'impact' || e.type === 'road-recovery',
          ),
        );
        assert.equal(p.runtime.readFrame().mode, 'magnetic');
        assert.ok(p.state.lateral < HELION_ECLIPSE.shelterEdge - 2.25);
        assert.ok(p.state.lateral > -track.width / 2 + 2.25);
      }
      if (
        pilot.state.distance > rival.state.distance &&
        passStation === undefined
      ) {
        passStation = pilot.state.distance;
        assert.ok(pilot.state.lateral - rival.state.lateral > 6);
        assert.ok(pilot.runtime.readFrame().heat > 62);
      }
    }
    const heat = pilot.runtime.readFrame().heat;
    assert.ok(passStation >= eclipse.start && passStation < eclipse.end);
    assert.ok(pilot.state.distance >= strip.end && heat < 62);
    t.diagnostic(JSON.stringify({ speed, passStation, heat }));
  }
});
