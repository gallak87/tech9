import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInterceptorField,
  INTERCEPTOR_CRUISE_KPH,
} from './interceptor-field.js';
import { createInterceptorTrack } from '../levels/interceptor/track/model.js';
import { createInterceptorDevices } from '../levels/interceptor/devices.js';
import { createRacers } from '../race/racers.js';
import { createVehicleState } from '../physics/index.js';
import { VEHICLE_HULL, headingExtents } from '../physics/hull.js';
import { COLLISION_HULLS } from '../ships/collision-hulls.js';
import { getBossHull } from '../ships/boss-hulls.js';
import { createRapierWorld } from '../physics/rapier-world.js';
import { withMagneticBoundaries } from '../physics/magnetic-boundaries.js';
import { createMagneticRuntime } from '../core/session-runtime.js';
import { createDeviceRuntime } from '../pickups/runtime.js';
import createHelionBreach from '../levels/interceptor-helion/index.js';
import { createInterceptorMotion } from './interceptor-motion.js';
import { interceptorBoss } from './interceptor-bosses.js';
import { createSimulationWorld } from '../core/simulation.js';
import { createInterceptorEvent } from './interceptor.js';

test('the pursuit driver uses brakes to govern the courier and anticipate the large hull', () => {
  const field = createInterceptorField(),
    track = createInterceptorTrack();
  const target = {
    ...createVehicleState('bastion'),
    chassisId: 'goliath',
    distance: 400,
    speed: INTERCEPTOR_CRUISE_KPH / 3.6,
  };
  const state = { ...createVehicleState(), distance: 350, speed: 130 };
  const hunter = field.control({
    opponent: { specification: field.opponents[1], state },
    track,
    devices: [],
    nearby: [target, state],
  });
  assert.equal(hunter.boost, false);
  assert.equal(hunter.throttle, 0);
  assert.ok(hunter.brake > 0.5, 'brake well before reaching the 40m hull');
  const fastTarget = { ...target, speed: target.speed + 12 };
  const courier = field.control({
    opponent: { specification: field.opponents[0], state: fastTarget },
    track,
    nearby: [fastTarget],
  });
  assert.equal(courier.boost, false);
  assert.equal(courier.throttle, 0);
  assert.ok(
    courier.brake > 0,
    'the speed limit is earned through physical braking',
  );
});

test('Wraith alone diverts drive power throughout its authored attack without reading player distance', () => {
  const track = createInterceptorTrack();
  for (const bossId of ['goliath', 'wraith', 'bulwark']) {
    let phase = 'idle';
    const field = createInterceptorField({
      bossId,
      getCounterattack: () => ({ phase, phaseElapsed: 0 }),
    });
    const state = {
      ...createVehicleState('bastion'),
      chassisId: bossId,
      distance: 1900,
      speed: 300 / 3.6,
    };
    const drive = (gap) =>
      field.control({
        opponent: { specification: field.opponents[0], state },
        track,
        nearby: [{ distance: state.distance - gap, chassisId: 'shrike' }],
      });
    const idle = drive(32);
    for (phase of [
      'telegraph',
      'turning-back',
      'firing',
      'turning-forward',
      'overload',
      'recovered',
    ]) {
      const close = drive(32),
        distant = drive(1000);
      assert.deepEqual(
        close,
        distant,
        `${bossId} ${phase} does not depend on the pilot gap`,
      );
      if (bossId === 'wraith') {
        assert.equal(close.throttle, 0);
        assert.ok(
          close.brake > idle.brake + 0.1,
          `ordinary brakes divert drive power during ${phase}`,
        );
      } else
        assert.deepEqual(
          close,
          idle,
          `${bossId} retains its original300km/h pace`,
        );
    }
    phase = 'idle';
    assert.deepEqual(
      drive(32),
      idle,
      'the ordinary cruise controller resumes after the attack',
    );
  }
  const helion = createHelionBreach().createTrack();
  const field = createInterceptorField({ track: helion, bossId: 'wraith' });
  assert.ok(field.id.includes(':l100c200'));
  assert.ok(field.id.length <= 160);
});

test('Helion Wraith brakes toward 200 km/h while charging, then accelerates on clear road', async () => {
  const level = createHelionBreach(),
    track = level.createTrack();
  const collisionWorld = level.createCollisionWorld({ track });
  const dynamics = await createRapierWorld({ collisionWorld });
  try {
    for (const [i, marker] of interceptorBoss(
      'wraith',
    ).attack.markers.entries()) {
      const station = marker * track.length;
      let phase = 'telegraph';
      const field = createInterceptorField({
        track,
        bossId: 'wraith',
        getCounterattack: () => ({ phase }),
      });
      const state = {
        ...createVehicleState('bastion'),
        chassisId: 'wraith',
        distance: station,
        lateral: track.pursuitPath.intervals[i].lane,
        speed: 300 / 3.6,
      };
      const runtime = createInterceptorMotion(
        {
          track,
          collisionWorld,
          dynamics,
          settings: { steeringAssist: 0.3 },
          presentation: false,
        },
        { createMotion: level.racing.createMotion },
      );
      try {
        runtime.reset({ state });
        let previous = state.speed,
          maxChange = 0;
        const step = () => {
          const control = field.control({
            opponent: { specification: field.opponents[0], state, runtime },
            track,
            nearby: [],
          });
          runtime.beginAdvance(state, control, 1 / 120);
          dynamics.step(1 / 120);
          runtime.finishAdvance(state);
          maxChange = Math.max(maxChange, Math.abs(state.speed - previous));
          previous = state.speed;
        };
        for (let tick = 0; tick < 6 * 120; tick++) step();
        const chargedSpeed = state.speed;
        assert.ok(
          chargedSpeed * 3.6 > 185 && chargedSpeed * 3.6 < 210,
          `station${station}: settled charging speed${(chargedSpeed * 3.6).toFixed(1)}km/h`,
        );
        const charged = field.control({
          opponent: { specification: field.opponents[0], state, runtime },
          track,
          nearby: [],
        });
        phase = 'idle';
        const restored = field.control({
          opponent: { specification: field.opponents[0], state, runtime },
          track,
          nearby: [],
        });
        assert.ok(
          restored.throttle >= charged.throttle &&
            restored.brake <= charged.brake,
          'ending capacitor diversion restores ordinary drive authority',
        );
        for (let tick = 0; tick < 120; tick++) step();
        assert.ok(
          state.speed > chargedSpeed + 10,
          'ordinary thrust restores forward pace on the clear road',
        );
        assert.equal(runtime.snapshot().heat, 0, 'attack window stays cool');
        assert.ok(
          maxChange < 3,
          `speed changes continuously through physics:${maxChange}`,
        );
        assert.equal(
          typeof runtime.snapshot().heat,
          'number',
          'the original thermal owner remains active',
        );
      } finally {
        runtime.dispose();
      }
    }
  } finally {
    dynamics.dispose();
  }
});

test('real shared courier physics cruises at 300kph while allies retain firing distance for a full lap', async () => {
  const track = createInterceptorTrack(),
    devices = createInterceptorDevices(track);
  const field = createInterceptorField();
  const dynamics = await createRapierWorld({
    collisionWorld: withMagneticBoundaries(track),
  });
  const impacts = [];
  const racers = createRacers({
    track,
    devices,
    field,
    dynamics,
    continuous: true,
    createRuntime(specification) {
      const runtime = createDeviceRuntime({
        track,
        devices:
          specification.id === 'goliath'
            ? devices.filter((entry) => entry.type === 'aegis')
            : devices,
        combatId: specification.id,
        motion: createMagneticRuntime({ track, dynamics, equipment: true }),
      });
      const finish = runtime.finishAdvance.bind(runtime);
      runtime.finishAdvance = (state) => {
        const events = finish(state);
        for (const event of events)
          if (event.type === 'impact')
            impacts.push({ id: specification.id, ...event.payload });
        return events;
      };
      return runtime;
    },
  });
  const target = racers.opponents[0];
  let minimum = Infinity,
    maximum = 0,
    closest = Infinity;
  try {
    racers.reset();
    assert.equal(target.state.distance, 240);
    for (let tick = 0; tick < 55 * 120; tick++) {
      racers.advance(1 / 120);
      if (tick >= 10 * 120) {
        const speed = target.state.speed * 3.6;
        minimum = Math.min(minimum, speed);
        maximum = Math.max(maximum, speed);
        for (const ally of racers.opponents.slice(1))
          closest = Math.min(
            closest,
            target.state.distance - ally.state.distance,
          );
      }
    }
    assert.ok(
      target.state.distance > track.length,
      'the physical hull completes the whole course',
    );
    assert.ok(minimum > 295, `cruise minimum ${minimum.toFixed(1)}kph`);
    assert.ok(maximum < 302, `cruise maximum ${maximum.toFixed(1)}kph`);
    assert.ok(
      closest > 65,
      `allies retain a ${closest.toFixed(1)}m firing gap`,
    );
    assert.equal(
      impacts.filter((event) => event.id === 'goliath').length,
      0,
      'courier has no rail or ally collision',
    );
  } finally {
    racers.dispose();
    dynamics.dispose();
  }
});

test('course pursuit paths version field replay identity without changing ordinary boss identities', () => {
  const track = createInterceptorTrack();
  for (const bossId of ['goliath', 'bulwark'])
    assert.equal(
      createInterceptorField({ bossId, track }).id,
      createInterceptorField({ bossId }).id,
    );
  const helion = createHelionBreach().createTrack();
  const field = createInterceptorField({ bossId: 'wraith', track: helion });
  assert.ok(
    field.id.includes(
      helion.pursuitPath.id + '-v' + helion.pursuitPath.version,
    ),
  );
  assert.ok(field.id.length <= 160);
  assert.equal(helion.pursuitPath.intervals.length, 2);
  for (const [index, interval] of helion.pursuitPath.intervals.entries()) {
    const jump = helion.jumps[index];
    assert.ok(
      interval.settled < jump.takeoff - 20,
      'the nose clears the separator before the lip',
    );
    assert.ok(interval.release >= jump.recovery);
    assert.ok(interval.lane <= -8 - 4.5);
    assert.ok(interval.lane >= -helion.width / 2 + 4.5);
  }
  const changed = structuredClone(helion.pursuitPath);
  changed.intervals[0].lane -= 0.1;
  assert.notEqual(
    field.id,
    createInterceptorField({
      bossId: 'wraith',
      track: { ...helion, pursuitPath: changed },
    }).id,
  );
  changed.intervals[0].lane = 0;
  assert.throws(
    () =>
      createInterceptorField({
        bossId: 'wraith',
        track: { ...helion, pursuitPath: changed },
      }),
    /Invalid course pursuit interval/,
  );
});

test('Wraith and its allies clear both dividers on both laps with room to fire over each receiver', async (t) => {
  const level = createHelionBreach();
  const world = await createSimulationWorld(level);
  const { track, collisionWorld, dynamics } = world;
  const devices = level.racing.createDevices(track);
  const mission = createInterceptorEvent({
    bossId: 'wraith',
    targetId: 'wraith',
    routeLength: track.length,
    escapeDistance: track.length * 2,
    difficulty: 'hard',
  });
  const field = createInterceptorField({
    track,
    bossId: 'wraith',
    getCounterattack: () => mission.snapshot().counterattack,
  });
  const incidents = [];
  const hulls = {};
  for (const { id, chassisId, shipId } of field.opponents) {
    const { min, max } = (
      chassisId ? getBossHull(chassisId) : COLLISION_HULLS[shipId]
    ).bounds;
    hulls[id] = {
      halfWidth: Math.max(VEHICLE_HULL.halfWidth, -min[0], max[0]),
      halfLength: Math.max(VEHICLE_HULL.halfLength, -min[2], max[2]),
    };
  }
  const racers = createRacers({
    track,
    devices,
    field,
    dynamics,
    continuous: true,
    createRuntime(specification) {
      const context = {
        track,
        collisionWorld,
        dynamics,
        settings: { steeringAssist: 0.3 },
        presentation: false,
      };
      const runtime = createDeviceRuntime({
        track,
        devices:
          specification.id === 'wraith'
            ? devices.filter((entry) => entry.type === 'aegis')
            : devices,
        combatId: specification.id,
        motion:
          specification.id === 'wraith'
            ? createInterceptorMotion(context, {
                createMotion: level.racing.createMotion,
                getYaw: () => mission.snapshot().counterattack.yaw,
              })
            : level.racing.createMotion(context),
      });
      const finish = runtime.finishAdvance.bind(runtime);
      runtime.finishAdvance = (state) => {
        const events = finish(state);
        for (const event of events) {
          if (
            ['jump-launch', 'jump-miss', 'road-recovery'].includes(
              event.type,
            ) ||
            (event.type === 'impact' && event.payload.contactKind !== 'racer')
          )
            incidents.push({
              id: specification.id,
              type: event.type,
              distance: state.distance,
              collider: event.payload.collider,
            });
        }
        return events;
      };
      return runtime;
    },
  });
  const target = racers.opponents[0];
  const crossed = new Set();
  const firing = [];
  let clearance = Infinity;
  try {
    racers.reset();
    const finish = 2 * track.length;
    for (
      let tick = 0;
      tick < 400 * 120 &&
      racers.opponents.some((o) => o.state.distance < finish);
      tick++
    ) {
      racers.advance(1 / 120);
      for (const event of mission.step(1 / 120, {
        targetDistance: target.state.distance,
        playerDistance: target.state.distance - 100,
      })) {
        if (
          event.type !== 'interceptor-fire' ||
          event.payload.source !== 'wraith'
        )
          continue;
        const station = target.state.distance % track.length;
        const shelf = track.jumps.find(
          (j) => station > j.landingStart + 100 && station < j.landingEnd,
        );
        assert.ok(shelf, 'clear sight back across a receiver at ' + station);
        assert.ok(target.runtime.pose(1).grounded);
        firing.push(station);
      }
      for (const { state, specification, runtime } of racers.opponents) {
        const lap = Math.floor(state.distance / track.length);
        const station = state.distance - lap * track.length;
        const hull = hulls[specification.id];
        const { lateral, longitudinal } = headingExtents(state.heading, hull);
        for (const jump of track.jumps) {
          if (
            station < jump.takeoff - longitudinal ||
            station > jump.landingStart + longitudinal
          )
            continue;
          crossed.add(specification.id + ':' + lap + ':' + jump.id);
          assert.ok(runtime.pose(1).grounded);
          assert.ok(state.speed > 10, 'real forward progress on the bypass');
          const free =
            Math.min(-state.lateral, track.width / 2 + state.lateral) - lateral;
          clearance = Math.min(clearance, free);
          assert.ok(
            free > 2,
            specification.id + ' close to divider or curb at ' + state.distance,
          );
        }
      }
    }
    assert.equal(
      crossed.size,
      2 * track.jumps.length * racers.opponents.length,
    );
    assert.ok(racers.opponents.every((o) => o.state.distance >= finish));
    assert.deepEqual(incidents.slice(0, 5), []);
    assert.equal(firing.length, 8);
    t.diagnostic(JSON.stringify({ clearance, firing }));
  } finally {
    racers.dispose();
    world.dispose();
  }
});
