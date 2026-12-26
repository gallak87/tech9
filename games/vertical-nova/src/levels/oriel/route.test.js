import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createOrielTrack, orielInward, ORIEL_HABITAT } from './track/model.js';
import { createOrielRoad } from './track/index.js';
import { createOrielRuntime, orielGravity } from './runtime.js';
import { createDevices } from './devices.js';
import { createOrielCollisionWorld } from './collision.js';
import { groundHeight } from './environment/ground-field.js';
import { createHabitatStructure } from './environment/structure.js';
import { indexedTriangles } from '../../physics/collision-world.js';
import { landingZoneEnd } from '../../physics/landing-zone.js';
import { createRapierWorld } from '../../physics/rapier-world.js';
import { withMagneticBoundaries } from '../../physics/magnetic-boundaries.js';
import {
  createVehicleState,
  getVehiclePace,
  STEERING_ASSIST,
} from '../../physics/index.js';
import { getRacerControl } from '../../race/racers.js';

const track = createOrielTrack();
const pace = getVehiclePace('kestrel', track.pace);
const controls = {
  throttle: 1,
  brake: 0,
  steer: 0,
  boost: false,
  airbrake: false,
};
const dt = 1 / 120;

test('Oriel closes in physical metres and supports its complete inward-facing wall climb', () => {
  assert.equal(STEERING_ASSIST, 0.3);
  assert.equal(track.width, 40);
  assert.ok(track.length > 11000 && track.length < 14000);
  const start = track.sample(0);
  const seam = track.sample(track.length - 0.001);
  assert.ok(start.position.distanceTo(seam.position) < 0.0011);
  assert.ok(start.quaternion.angleTo(seam.quaternion) < 0.0001);
  let inverted = 0;
  let leftWall = 0;
  let rightWall = 0;
  for (let s = 0; s < track.length; s += 5) {
    const f = track.sample(s);
    const next = track.sample(s + 1);
    assert.ok(Math.abs(f.position.distanceTo(next.position) - 1) < 0.001);
    assert.ok(f.quaternion.angleTo(next.quaternion) < 0.025);
    for (const axis of [f.up, f.right, f.tangent])
      assert.ok(Math.abs(axis.length() - 1) < 1e-8);
    assert.ok(Math.abs(f.up.dot(f.tangent)) < 1e-8);
    assert.ok(Math.hypot(f.position.x, f.position.y - 1000) <= 960.001);
    assert.ok(Math.abs(f.position.z) < ORIEL_HABITAT.length / 2 - 150);
    if (track.isGap(s)) continue;
    if (f.up.y < -0.75) inverted += 5;
    if (f.up.x < -0.75) leftWall += 5;
    if (f.up.x > 0.75) rightWall += 5;
  }
  assert.ok(
    inverted > 2000,
    'the ceiling must be a substantial driving district',
  );
  assert.ok(
    leftWall > 1800 && rightWall > 1800,
    'both inner walls carry actual supported road',
  );
});

test('Oriel has two physical S sequences and a separate supported spatial corkscrew', () => {
  assert.equal(track.windings.length, 2);
  for (const winding of track.windings) {
    let left = 0;
    let right = 0;
    for (let s = winding.start; s <= winding.end; s += 4) {
      const curvature = track.sample(s).curvature;
      if (curvature < -0.003) left++;
      if (curvature > 0.003) right++;
    }
    assert.ok(
      left > 12 && right > 12,
      `${winding.id} must contain substantial opposing bends`,
    );
  }
  const cork = track.landmarks.corkscrew;
  assert.ok(cork.end - cork.start > 800);
  const entrance = track.sample(cork.start);
  const inverted = track.sample(cork.s);
  const exit = track.sample(cork.end);
  const radial = new THREE.Vector3(
    -inverted.position.x,
    1000 - inverted.position.y,
    0,
  ).normalize();
  assert.ok(
    inverted.up.dot(radial) < -0.8,
    'the road must invert relative to the habitat floor',
  );
  assert.ok(
    exit.roll - entrance.roll > Math.PI * 2,
    'the independent corkscrew completes a full turn',
  );
  assert.ok(
    Math.hypot(inverted.position.x, inverted.position.y - 1000) < 850,
    'the spatial coil leaves the shell; a roll on the original ellipse is insufficient',
  );
  assert.ok(
    track.civicExclusions.some((x) => x.start < cork.start && x.end > cork.end),
  );
  for (let s = cork.start; s < cork.end; s += 2) {
    const a = track.sample(s);
    const b = track.sample(s + 1);
    for (const lateral of [-20, 0, 20]) {
      const p = a.position.clone().addScaledVector(a.right, lateral);
      const q = b.position.clone().addScaledVector(b.right, lateral);
      assert.ok(
        q.sub(p).dot(a.tangent) > 0.8,
        'both forty-metre-wide shoulders must advance without folding back',
      );
    }
    assert.ok(!track.isGap(s));
  }
});

test('the production road leaves both transfers open and all devices outside flight corridors', () => {
  const road = createOrielRoad(track);
  try {
    for (const mesh of road.group.children.filter(
      (m) => m.userData.drivingSurface,
    )) {
      const coordinates = mesh.geometry.getAttribute('roadCoord');
      const index = mesh.geometry.index;
      for (let i = 0; i < index.count; i += 3) {
        const s =
          (coordinates.getX(index.getX(i)) +
            coordinates.getX(index.getX(i + 1)) +
            coordinates.getX(index.getX(i + 2))) /
          3;
        for (const jump of track.jumps)
          assert.ok(
            s <= jump.takeoff + 0.002 || s >= jump.landingStart - 0.002,
            'no rendered/contact deck triangle may bridge a flight gap',
          );
      }
    }
    const devices = createDevices(track);
    assert.equal(devices.length, 12);
    assert.equal(track.jumps.length, 2);
    for (const jump of track.jumps) {
      assert.ok(jump.landingStart - jump.takeoff > 250);
      assert.ok(jump.landingEnd - jump.landingStart > 550);
      assert.deepEqual(
        track.checkpoints
          .map((c) => c.distance)
          .filter((s) => s > jump.takeoff && s <= jump.recovery),
        [jump.landingStart],
      );
      for (const device of devices)
        assert.ok(
          device.distance + device.length / 2 <= jump.takeoff ||
            device.distance - device.length / 2 >= jump.recovery,
          device.id,
        );
    }
  } finally {
    road.dispose();
    road.dispose();
  }
});

test('Oriel centrifugal gravity is a finite world field pointing away from the cylinder axis', () => {
  for (const position of [
    new THREE.Vector3(0, 40, 500),
    new THREE.Vector3(0, 1960, -200),
    new THREE.Vector3(450, 1000, 900),
  ]) {
    const gravity = new THREE.Vector3().copy(orielGravity(position));
    const radial = position.clone().sub(new THREE.Vector3(0, 1000, position.z));
    assert.ok(Math.abs(gravity.length() - 18) < 1e-10);
    assert.ok(gravity.clone().normalize().dot(radial.normalize()) > 0.999999);
  }
  assert.deepEqual(orielGravity(new THREE.Vector3(0, 1000, 0)), {
    x: 0,
    y: 0,
    z: 0,
  });
});

test('both transfers accept slow cruise, stock cruise and boost-speed ballistic approaches', () => {
  for (const jump of track.jumps) {
    for (const speed of [
      pace.cruiseSpeed * 0.7,
      pace.cruiseSpeed,
      pace.boostSpeed,
    ]) {
      const runtime = createOrielRuntime({ track });
      const state = {
        ...createVehicleState('kestrel'),
        distance: jump.takeoff - 0.7,
        speed,
      };
      const events = [];
      try {
        runtime.reset({ state });
        for (let tick = 0; tick < 840; tick++) {
          events.push(
            ...runtime.advance(
              state,
              { ...controls, boost: speed === pace.boostSpeed },
              dt,
            ),
          );
          if (events.some((e) => e.type === 'jump-transfer')) break;
        }
        assert.equal(events.filter((e) => e.type === 'jump-launch').length, 1);
        assert.equal(
          events.filter((e) => e.type === 'jump-miss').length,
          0,
          `${jump.id} at ${speed} m/s should land without automatic recovery`,
        );
        const transfer = events.find((e) => e.type === 'jump-transfer');
        assert.equal(transfer?.payload.outcome, 'landed');
        assert.ok(
          state.distance >= jump.landingStart &&
            state.distance <= jump.landingEnd,
        );
      } finally {
        runtime.dispose();
      }
    }
  }
});

test('Oriel production jump contacts', async (t) => {
  const collisionWorld = createOrielCollisionWorld({ track });
  const dynamics = await createRapierWorld({
    collisionWorld: withMagneticBoundaries(track, collisionWorld),
  });
  t.after(() => {
    dynamics.dispose();
    collisionWorld.dispose();
  });
  const context = {
    track,
    collisionWorld,
    dynamics,
    settings: { steeringAssist: 0.3 },
  };
  await t.test(
    'the axial light, spines and collars have matching rendered and physical faces',
    () => checkSun(collisionWorld),
  );
  await t.test(
    'cruise and boost stay aligned on both shoulders of the walls, corkscrew and ceiling',
    () => checkOrientation(context),
  );
  await t.test(
    'second-lap centrifugal flights replay through both actual touchdowns',
    () => checkReplay(context),
  );
  await t.test(
    'boosted Jump Drive lands on lap two before and inside the corkscrew and on the ceiling',
    () => checkJumpDrive(context),
  );
  await t.test(
    'every stock ship lands both transfers at cruise and held manual boost, then keeps driving',
    () => checkLandings(context),
  );
  await t.test(
    'misses on either side hit real terrain or structures and recover without magnetic grip',
    () => checkMisses(context),
  );
  await t.test(
    'the shell stays solid under both jumps through boosted runout',
    () => checkGroundCoverage(collisionWorld),
  );
});

function checkSun(world) {
  const resources = new Set();
  const { group } = createHabitatStructure((resource) => {
    resources.add(resource);
    return resource;
  }, track);
  try {
    group.updateMatrixWorld(true);
    for (const [id, name] of [
      ['oriel-axial-sun', 'Oriel / axial sunline'],
      ['oriel-solar-spine', 'Oriel / solar distribution spine'],
      ['oriel-sunline-collar', 'Oriel / attached sunline collars'],
    ]) {
      const mesh = group.getObjectByName(name);
      const faces = indexedTriangles(
        mesh.geometry.attributes.position.array,
        mesh.geometry.index.array,
        { id, kind: 'structure' },
        mesh.matrixWorld,
      );
      // Material batching also includes the endcaps and foundations.
      const visible = new Set(
        faces
          .filter((face) =>
            face.points.every(
              ([x, y, z]) =>
                Math.hypot(x, y - ORIEL_HABITAT.center[1]) < 20 &&
                Math.abs(z) <= 2375,
            ),
          )
          .map((face) => face.points.join()),
      );
      const contacts = world.triangles.filter((triangle) => triangle.id === id);
      assert.ok(contacts.length > 0, id);
      assert.equal(contacts.length, visible.size, id);
      assert.ok(
        world.targets.some(
          (target) => target.id === id && target.kind === 'structure',
        ),
      );
      for (const face of contacts) {
        assert.equal(face.kind, 'structure');
        assert.ok(visible.delete(face.points.join()), id);
      }
    }
    const pose = (x, y, z) => ({
      position: new THREE.Vector3(x, y + ORIEL_HABITAT.center[1], z),
      quaternion: new THREE.Quaternion(),
    });
    // The far ends must remain solid even outside both jump corridors.
    for (const z of [-2310, 75, 2310]) {
      const hit = world.sweepHull(pose(0, 20, z), pose(0, 0, z));
      assert.equal(hit?.shape.id, 'oriel-axial-sun');
    }
    for (const side of [-1, 1]) {
      const hit = world.sweepHull(pose(side * 22, 3, 75), pose(0, 3, 75));
      assert.equal(hit?.shape.id, 'oriel-solar-spine');
    }
    const collar = world.sweepHull(pose(0, -20, 150), pose(0, 0, 150));
    assert.equal(collar?.shape.id, 'oriel-sunline-collar');
  } finally {
    for (const resource of resources) resource.dispose();
  }
}

function checkOrientation(context) {
  const { corkscrew, ceiling } = track.landmarks;
  const centres = [
    corkscrew.s,
    ceiling.s,
    ...track.jumps.map((jump) => jump.takeoff - 140),
  ];
  assert.ok(track.sample(ceiling.s).up.y < -0.9);
  for (const jump of track.jumps) {
    for (const s of [jump.takeoff, jump.landingStart, jump.recovery]) {
      const { position, up } = track.sample(s);
      assert.ok(up.dot(orielInward(position)) > 0.99, jump.id);
    }
  }
  for (const centre of centres)
    for (const boost of [false, true])
      for (const lateral of [-7, 7]) {
        const runtime = createOrielRuntime(context);
        const state = {
          ...createVehicleState('kestrel'),
          distance: centre - 80,
          speed: boost ? pace.boostSpeed : pace.cruiseSpeed,
          lateral,
        };
        try {
          context.dynamics.reset();
          runtime.reset({ state, seed: 7 });
          for (let i = 0; i < 240 && state.distance < centre + 80; i++) {
            const input = getRacerControl(state, track, {
              runtime,
              difficulty: 'hard',
            });
            const events = runtime.advance(state, { ...input, boost }, dt);
            assert.ok(
              !events.some(
                (e) => e.type === 'impact' || e.type === 'road-recovery',
              ),
            );
            const pose = runtime.pose(1);
            const up = new THREE.Vector3(0, 1, 0).applyQuaternion(
              pose.quaternion,
            );
            assert.ok(pose.grounded);
            assert.ok(
              up.dot(track.sample(state.distance).up) > 0.99,
              String(centre),
            );
          }
          assert.ok(state.distance >= centre + 80);
        } finally {
          runtime.dispose();
        }
      }
}

function checkJumpDrive(context) {
  const { corkscrew, ceiling } = track.landmarks;
  const input = { ...controls, boost: true };
  for (const station of [3600, corkscrew.s, ceiling.s]) {
    const runtime = createOrielRuntime(context);
    const distance = track.length + station;
    const state = {
      ...createVehicleState('kestrel'),
      distance,
      speed: 896 / 3.6,
    };
    try {
      context.dynamics.reset();
      runtime.reset({ state });
      runtime.advance(state, input, dt);
      assert.ok(runtime.jump(state));
      let transfer;
      for (let tick = 0; tick < 300 && !transfer; tick++) {
        const events = runtime.advance(state, input, dt);
        transfer = events.find((event) => event.type === 'jump-transfer');
      }
      assert.equal(transfer?.payload.outcome, 'landed', String(station));
      assert.ok(state.distance > distance + 350, 'keeps the full powered arc');
      const landed = state.distance;
      runtime.advance(state, input, dt);
      assert.ok(runtime.pose(1).grounded && state.distance > landed);
    } finally {
      runtime.dispose();
    }
  }
}

function checkReplay(context) {
  for (const jump of track.jumps) {
    const runtime = createOrielRuntime(context);
    const state = {
      ...createVehicleState('kestrel'),
      distance: track.length + jump.takeoff - 0.08,
      speed: pace.cruiseSpeed,
    };
    const save = () => ({
      state: { ...state },
      motion: runtime.snapshot(),
      world: context.dynamics.snapshot(),
    });
    try {
      context.dynamics.reset();
      runtime.reset({ state, seed: 7 });
      for (let i = 0; i < 84; i++) runtime.advance(state, controls, dt);
      const checkpoint = structuredClone(save());
      assert.equal(checkpoint.motion.mode, 'flight');
      const finish = () => {
        const events = [];
        for (let i = 0; i < 960; i++) {
          const batch = runtime.advance(state, controls, dt);
          events.push(...batch);
          if (batch.some((e) => e.type === 'jump-transfer')) break;
        }
        const transfer = events.find((e) => e.type === 'jump-transfer');
        assert.equal(transfer?.payload.outcome, 'landed', jump.id);
        assert.ok(state.distance >= jump.landingStart + track.length);
        assert.ok(state.distance <= landingZoneEnd(track, jump) + track.length);
        return { ...save(), events };
      };
      const expected = finish();
      Object.assign(state, checkpoint.state);
      runtime.restore(checkpoint.motion);
      context.dynamics.restore(checkpoint.world);
      assert.deepEqual(finish(), expected, jump.id);
    } finally {
      runtime.dispose();
    }
  }
}

function checkLandings(context) {
  // The native world has a different gravity from the analytic model. Check
  // actual track speeds across the launch throat, including both shoulders.
  const profiles = ['shrike', 'kestrel', 'bastion', 'needle'].flatMap(
    (shipId) =>
      [false, true].flatMap((boost) => {
        const speed = getVehiclePace(shipId, track.pace)[
          boost ? 'boostSpeed' : 'cruiseSpeed'
        ];
        return [-7, 0, 7].map((lateral) => ({ shipId, boost, speed, lateral }));
      }),
  );
  for (const boost of [false, true]) {
    const speed = boost ? pace.boostSpeed : pace.cruiseSpeed;
    profiles.push(
      { shipId: 'kestrel', boost, speed: speed * 0.7, lateral: 0 },
      { shipId: 'kestrel', boost, speed, lateral: 0, approach: 220 },
    );
  }
  for (const jump of track.jumps)
    for (const { shipId, boost, speed, lateral, approach = 0.08 } of profiles) {
      const label = [jump.id, shipId, speed, lateral, approach].join(' ');
      const runtime = createOrielRuntime({
        ...context,
        playtest: { automaticRecovery: false },
      });
      const state = {
        ...createVehicleState(shipId),
        distance: jump.takeoff - approach,
        speed,
        lateral,
      };
      const events = [];
      let launch;
      let transfer;
      try {
        context.dynamics.reset();
        runtime.reset({ state, seed: 7 });
        for (let tick = 0; tick < 1200 && !transfer; tick++) {
          const batch = runtime.advance(state, { ...controls, boost }, dt);
          events.push(...batch);
          if (batch.some((event) => event.type === 'jump-launch'))
            launch = tick;
          transfer = batch.find(({ type }) => type === 'jump-transfer');
          assert.ok(runtime.pose(1).position.toArray().every(Number.isFinite));
          if (transfer) assert.ok((tick - launch) * dt > 2, label);
        }
        assert.equal(transfer?.payload.outcome, 'landed', label);
        assert.ok(
          state.distance >= jump.landingStart &&
            state.distance <= jump.landingEnd,
          label,
        );
        assert.equal(
          events.filter((e) => e.type === 'jump-launch').length,
          1,
          label,
        );
        assert.ok(
          !events.some((e) => e.type === 'jump-miss' || e.type === 'impact'),
          label,
        );
        // The quickest boosted arrivals reach the next bend during this second.
        for (let tick = 0; tick < 120; tick++) {
          const input = getRacerControl(state, track, {
            runtime,
            difficulty: 'hard',
          });
          const batch = runtime.advance(state, { ...input, boost }, dt);
          assert.ok(
            !batch.some(
              (e) => e.type === 'impact' || e.type === 'road-recovery',
            ),
            label,
          );
          assert.equal(runtime.pose(1).grounded, true, label);
        }
        assert.equal(runtime.snapshot().mode, 'magnetic', label);
      } finally {
        runtime.dispose();
      }
    }
}

function checkMisses(context) {
  const [terrace, sunline] = track.jumps;
  // Both approach steering and wide takeoffs must allow a real miss. Some
  // impacts happen after control is lost but before the ship is relocated.
  for (const [jump, approach, lateral, steer, collider, boost = false] of [
    [terrace, 20, 0, 1, 'oriel-ground'],
    [terrace, 20, 0, -1, 'oriel-ground'],
    [terrace, 0.08, 15, -1, 'oriel-viaduct-pier', true],
    [terrace, 0.08, -15, 1, 'oriel-viaduct-pier', true],
    [terrace, 30, 0, 1, 'oriel-garden-court', true],
    [sunline, 20, 0, -1, 'oriel-sunline-gate'],
    [sunline, 20, 0, 1, 'oriel-sunline-gate'],
    [sunline, 20, 0, -1, 'oriel-viaduct-pier', true],
  ]) {
    const runtime = createOrielRuntime(context);
    const state = {
      ...createVehicleState('kestrel'),
      distance: jump.takeoff - approach,
      speed: boost ? pace.boostSpeed : pace.cruiseSpeed,
      lateral,
    };
    const events = [];
    let transfer;
    let missed;
    try {
      context.dynamics.reset();
      runtime.reset({ state, seed: 7 });
      for (let tick = 0; tick < 900 && !transfer; tick++) {
        const batch = runtime.advance(state, { ...controls, steer, boost }, dt);
        events.push(...batch);
        transfer = batch.find(({ type }) => type === 'jump-transfer');
        if (batch.some((e) => e.type === 'jump-miss')) missed = tick;
        if (missed !== undefined && !transfer)
          assert.equal(runtime.pose(1).grounded, false);
        if (transfer) assert.equal((tick - missed) * dt, jump.recoveryDelay);
        const { x, y, z } = runtime.pose(1).position;
        const dy = ORIEL_HABITAT.center[1] - y;
        const clearance =
          ORIEL_HABITAT.radius -
          Math.hypot(x, dy) -
          groundHeight(Math.atan2(x, dy), z);
        assert.ok(
          clearance > 0,
          `${jump.id} passed through the shell by ${-clearance} m`,
        );
      }
      const impact = events.find(
        (event) =>
          event.type === 'impact' && event.payload.collider === collider,
      );
      assert.equal(
        impact?.payload.contactKind,
        collider === 'oriel-ground' ? 'terrain' : 'structure',
        collider,
      );
      assert.equal(transfer?.payload.outcome, 'recovered');
      assert.equal(runtime.snapshot().mode, 'magnetic');
      assert.equal(state.distance, jump.recovery);
      assert.equal(state.lateral, 0);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(
        runtime.pose(1).quaternion,
      );
      assert.ok(up.dot(track.sample(jump.recovery).up) > 0.999);
      for (let i = 0; i < 120; i++) {
        const batch = runtime.advance(state, controls, dt);
        assert.ok(
          !batch.some((e) => e.type === 'impact' || e.type === 'road-recovery'),
        );
        assert.equal(runtime.pose(1).grounded, true);
      }
      assert.ok(state.distance > jump.recovery + 10);
    } finally {
      runtime.dispose();
    }
  }
}

function checkGroundCoverage(world) {
  for (const jump of track.jumps) {
    for (const distance of [
      jump.takeoff,
      jump.landingStart,
      jump.landingEnd,
      landingZoneEnd(track, jump),
    ]) {
      const { position, right, quaternion } = track.sample(distance);
      for (const lateral of [-75, -25, 0, 25, 75]) {
        const p = position.clone().addScaledVector(right, lateral);
        const axis = new THREE.Vector3(0, ORIEL_HABITAT.center[1], p.z);
        const radial = p.clone().sub(axis).normalize();
        const height = groundHeight(Math.atan2(radial.x, -radial.y), p.z);
        const pose = (offset) => ({
          position: axis
            .clone()
            .addScaledVector(radial, ORIEL_HABITAT.radius - height + offset),
          quaternion,
        });
        const hit = world.sweepHull(pose(-6), pose(6));
        assert.ok(
          hit && ['terrain', 'structure'].includes(hit.shape.kind),
          `${jump.id} at ${distance} / ${lateral}`,
        );
      }
    }
  }
}
