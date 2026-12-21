import { BELFRY } from './environment/atmosphere.js';
import { SPILLWAY, spillwayPlan, waterContact } from './spillway.js';
import { createFlightModel } from '../../physics/flight.js';
import { projectedHullExtent } from '../../physics/hull.js';
import { wrapStagedRuntime } from '../../physics/staged-runtime.js';

const model = createFlightModel({ gravity: SPILLWAY.gravity });
const initial = () => ({
  towerStart: null,
  wetStart: null,
  exposure: 0,
  lastLap: 0,
});

export function createZephyrRuntime(context) {
  const { track } = context;
  const presentation = initial();
  if (context.presentation !== false) track.zephyrPresentation = presentation;
  const curtains = track.curtains.map((curtain, i) => {
    const jump = track.jumps[i],
      frame = track.sample(jump.takeoff);
    return {
      ...curtain,
      jump,
      heavy: i === 1,
      frame,
      center: frame.position
        .clone()
        .addScaledVector(frame.tangent, curtain.offset),
    };
  });
  let previous = null,
    crossing = null,
    clock = 0;

  // The solver calls this with the actual pose *before* its air step. Sweep the
  // last two solved poses through the sheet, then remove only the component of
  // momentum along the crossing. Steering and vertical motion remain physical.
  function airAcceleration({ jump, position, time, velocity }) {
    const dt = time - clock;
    const at = clock;
    clock = time;
    const sheet = curtains.find(
      (c) =>
        c.jump.id === jump.id ||
        (jump.id === 'equipment-jump' &&
          jump.takeoff <= c.jump.takeoff &&
          jump.landingEnd >= c.jump.takeoff),
    );
    if (!sheet || dt <= 0) return;
    const { frame, id, heavy } = sheet;
    const delta = position.sub(sheet.center);
    const sample = {
      id,
      time: at,
      along: delta.dot(frame.tangent),
      lateral: delta.dot(frame.right),
      height: delta.y,
    };
    const before = previous;
    previous = sample;
    if (before?.id !== id || before.along >= 0 || sample.along < 0) return;
    const fraction = -before.along / (sample.along - before.along);
    const interpolate = (key) =>
      before[key] + fraction * (sample[key] - before[key]);
    const lateral = interpolate('lateral'),
      height = interpolate('height');
    const extent = projectedHullExtent(runtime.pose(1).quaternion, frame.right);
    const hitTime = interpolate('time');
    const contact = waterContact(heavy, lateral, height, extent, hitTime);
    const loss = Math.min(
      contact.loss,
      Math.max(0, velocity.dot(frame.tangent) * 0.2),
    );
    crossing = { id, time: hitTime, lateral, height, ...contact, loss };
    if (loss > 0) return frame.tangent.clone().multiplyScalar(-loss / dt);
  }

  const runtime = model.createRuntime(context, {
    testLaunch: Boolean(context.playtest),
    automaticRecovery: context.playtest?.automaticRecovery !== false,
    forgivingContacts: Boolean(context.collisionWorld),
    id: 'zephyr-flight',
    version: 4,
    rulesId: `zephyr-flight-v4:${JSON.stringify({
      geometry: track.geometryVersion,
      pace: track.pace,
      rules: model.rules,
      jumps: track.jumps,
      tower: BELFRY,
      curtains: track.curtains,
      spillway: SPILLWAY,
    })}`,
    edgeSource: 'zephyr-receiving-shelf',
    groundOptions: () => ({ pace: track.pace }),
    airAcceleration,
  });
  runtime.aiHazardPlan = (state) => spillwayPlan(track, state);
  return wrapStagedRuntime(runtime, {
    name: 'Zephyr',
    capture(state) {
      clock = state.time;
      crossing = null;
      return true;
    },
    finish(state, events) {
      if (crossing) {
        if (crossing.exposure > 0) {
          presentation.wetStart = crossing.time;
          presentation.exposure = crossing.exposure;
        }
        events.push({ type: 'zephyr-crossing', payload: crossing });
      }
      if (runtime.status().mode !== 'flight') previous = null;
      presentation.lastLap = Math.floor(state.distance / track.length);
      if (presentation.towerStart == null && state.distance >= BELFRY.trigger) {
        // A late practice start sees the wreck. A real lap seam leaves the
        // original epoch intact, including both branches of the torn flow.
        if (state.distance > track.jumps[0].landingEnd)
          presentation.towerStart = state.time - BELFRY.impact;
        else {
          presentation.towerStart = state.time;
          events.push({ type: 'zephyr-belfry', payload: { time: state.time } });
        }
      }
      return events;
    },
    reset({ reason }) {
      previous = crossing = null;
      if (reason !== 'manual-recover') Object.assign(presentation, initial());
    },
    readFrame: (data) => ({ ...data, zephyr: { ...presentation } }),
    snapshot: (data) => ({
      ...data,
      zephyr: { ...presentation },
      airSample: previous && { ...previous },
    }),
    validateRestore(data) {
      const z = data?.zephyr,
        sample = data?.airSample;
      if (
        !z ||
        ![z.towerStart, z.wetStart].every(
          (v) => v === null || Number.isFinite(v),
        ) ||
        !Number.isFinite(z.exposure) ||
        z.exposure < 0 ||
        z.exposure > 1 ||
        !Number.isInteger(z.lastLap) ||
        (sample !== null &&
          (!curtains.some((c) => c.id === sample?.id) ||
            ![sample.time, sample.along, sample.lateral, sample.height].every(
              Number.isFinite,
            )))
      )
        throw new Error('Invalid Zephyr spectacle state');
    },
    restore(data) {
      Object.assign(presentation, data.zephyr);
      previous = data.airSample && { ...data.airSample };
      crossing = null;
    },
  });
}
