import { fileURLToPath } from 'node:url';
import { advanceSteering } from '../src/input/index.js';
import * as T from 'three';
import { createVehicleState } from '../src/physics/index.js';
import { createMagneticBody } from '../src/physics/magnetic-body.js';
import { createRapierWorld } from '../src/physics/rapier-world.js';
import { SHIPS } from '../src/ships/catalog.js';

export const DT = 1 / 120;
export const track = {
  id: 'handling-runway',
  length: 10000,
  width: 1000,
  closed: false,
  sample: (distance) => ({
    position: new T.Vector3(0, 0, distance),
    quaternion: new T.Quaternion(),
    tangent: new T.Vector3(0, 0, 1),
    right: new T.Vector3(1, 0, 0),
    up: new T.Vector3(0, 1, 0),
    curvature: 0,
  }),
};

const toDegrees = T.MathUtils.radToDeg;
const angle = T.MathUtils.degToRad(25);
const gate = 150;
const tapTicks = 15; // 125 ms

// Same entry speed, full throttle and turn target. Time the crossing of
// a plane perpendicular to the intended exit, independent of the road axis.
export async function measureTurn(shipId, mode) {
  const world = await createRapierWorld();
  try {
    const actor = world.createActor();
    const body = createMagneticBody({ track, dynamics: world, actor });
    const state = { ...createVehicleState(shipId), speed: 112 };
    body.reset(state);
    let steer = 0,
      lastSlip = 0,
      peakSlip = 0,
      previous = 0;
    let turnIn, release, tapYaw, placement;
    for (let tick = 1; tick <= 360; tick++) {
      const turning = release === undefined;
      const airbrake =
        turning && (mode === 'hold' || (mode === 'tap' && tick <= tapTicks));
      steer = advanceSteering(steer, turning ? 1 : 0, DT, airbrake);
      const brake = turning && mode === 'brake' ? 1 : 0;
      body.stage(state, { throttle: 1, steer, brake, airbrake }, DT);
      world.step(DT);
      body.finish(state);
      const { velocity } = actor.read();
      const yaw = -toDegrees(state.heading);
      if (yaw >= 1) turnIn ??= tick;
      if (tick === tapTicks) tapYaw = yaw;
      if (tick === 30) placement = -state.lateral;
      if (-state.heading >= angle) release ??= tick;
      const direction = Math.atan2(velocity.x, velocity.z);
      const slip = Math.abs(toDegrees(state.heading - direction));
      peakSlip = Math.max(peakSlip, slip);
      if (slip > 1) lastSlip = tick;
      const progress =
        state.distance * Math.cos(angle) - state.lateral * Math.sin(angle);
      if (progress >= gate) {
        if (!release || lastSlip === tick)
          throw new Error(
            'Turn did not settle before the gate for ' + shipId + ' ' + mode,
          );
        const sector = tick - 1 + (gate - previous) / (progress - previous);
        return {
          shipId,
          mode,
          firstDegMs: turnIn * DT * 1000,
          yaw125Deg: tapYaw,
          shift250M: placement,
          peakSlipDeg: peakSlip,
          turnMs: release * DT * 1000,
          settleMs: Math.max(0, lastSlip + 1 - release) * DT * 1000,
          exitDeg: yaw,
          exitKmh: state.speed * 3.6,
          sectorMs: sector * DT * 1000,
        };
      }
      previous = progress;
    }
    throw new Error('Missed handling gate for ' + shipId + ' ' + mode);
  } finally {
    world.dispose();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const rows = [];
  for (const { id } of SHIPS) {
    for (const mode of ['steer', 'brake', 'tap', 'hold']) {
      rows.push(await measureTurn(id, mode));
    }
  }
  if (process.argv.includes('--json')) console.log(JSON.stringify(rows));
  else {
    for (const row of rows) {
      for (const [key, value] of Object.entries(row)) {
        if (typeof value === 'number') row[key] = +value.toFixed(2);
      }
    }
    console.table(rows);
  }
}
