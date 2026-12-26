import { createSaffronScreenDust } from './atmosphere.js';
import { createFlightModel } from '../../physics/flight.js';
import { createScenarioDescriptors } from '../../core/scenarios.js';
import {
  HAZARD_SURFACE_RULES,
  sampleHazardSurface,
} from '../../physics/hazard-surface.js';
import {
  sampleSaffronDeposits,
  SAND_RULES,
  createSandTrail,
} from './track/sand.js';
import { grazerTrigger, grazerRate, GRAZER_TIMES } from './grazer.js';
import { createSaffronCollisionWorld } from './collision.js';

// Sand uses the easy hazard weight even though the full fossil route is Medium.
export const SAFFRON_SAND_SEVERITY = 0.5;
export const SAFFRON_RULES = Object.freeze({
  gravity: 26,
  railOffset: {
    'first-vertebra': 1.3,
    'second-vertebra': 1.3,
  },
  airAcceleration: 4,
  railHeight: {
    'first-vertebra': 2.7,
    'second-vertebra': 2.7,
  },
});
const activeRuntimes = new WeakMap();
const flightModel = createFlightModel(SAFFRON_RULES);

export function createSaffronRuntime(context) {
  const { track } = context;
  if (track.id !== 'saffron-leviathan')
    throw new Error(
      'Saffron Leviathan runtime requires its authored fossil route.',
    );
  // Headless callers use the same per-track factory; live core supplies it once.
  context = {
    ...context,
    collisionWorld:
      context.collisionWorld ?? createSaffronCollisionWorld({ track }),
  };
  let surfaceId = null,
    sandExposure = 0,
    disposed = false;
  let grazer = { lap: -1, startedAt: null };
  let localStep = null;
  const runtime = flightModel.createRuntime(context, {
    testLaunch: Boolean(context.playtest),
    forgivingContacts: Boolean(context.dynamics),
    id: 'saffron-sand-flight',
    version: context.dynamics ? 9 : 8,
    rulesId: `saffron-excavation-v${context.dynamics ? 9 : 8}:${JSON.stringify({ track: track.id, geometry: track.geometryVersion, pace: track.pace, jumps: track.jumps, rules: flightModel.rules, sand: { pattern: SAND_RULES, severity: SAFFRON_SAND_SEVERITY, response: HAZARD_SURFACE_RULES }, grazer: { event: 'forward-breach-v3', timing: GRAZER_TIMES, trigger: grazerTrigger(track) } })}`,
    edgeSource: 'saffron-baffle-catch',
    automaticRecovery: context.playtest?.automaticRecovery !== false,
    scenarios: createScenarioDescriptors(track.scenarios),
    groundOptions: ({ state }) => ({
      pace: track.pace,
      surface: sampleHazardSurface(
        state.speed,
        SAFFRON_SAND_SEVERITY,
        trail.contact(state),
      ),
    }),
  });
  const trail = createSandTrail(context);
  const onRoad = () =>
    runtime.status().mode === 'magnetic' && runtime.pose(1)?.grounded !== false;
  const startStep = ({ distance, lateral, time }) => ({
    distance,
    lateral,
    time,
    grounded: onRoad(),
  });
  function finishLocal(state, events, before) {
    const { distance: beforeDistance, time: beforeTime } = before;
    // Crossing time is interpolated within the simulation tick. Stopping,
    // reversing or leaving the Vista cannot scrub or retrigger the animal.
    const lap = Math.floor(
      (state.distance - grazerTrigger(track)) / track.length,
    );
    const crossing = grazerTrigger(track) + lap * track.length;
    if (
      lap >= 0 &&
      lap > grazer.lap &&
      beforeDistance < crossing &&
      state.distance >= crossing
    ) {
      const fraction =
        (crossing - beforeDistance) / (state.distance - beforeDistance);
      grazer = {
        lap,
        rate: grazerRate(state.speed),
        startedAt: beforeTime + (state.time - beforeTime) * fraction,
      };
    }
    const grounded = onRoad();
    trail.advance(before, state, grounded);
    sandExposure = grounded ? trail.contact(state) : 0;
    trail.publish(state, sandExposure);
    const distance =
      ((state.distance % track.length) + track.length) % track.length;
    const next =
      sandExposure > 0
        ? (sampleSaffronDeposits(track, state.time).find(
            (z) => distance >= z.start && distance <= z.end,
          )?.id ?? null)
        : null;
    if (next !== surfaceId) {
      if (surfaceId)
        events.push({ type: 'sand-exit', payload: { id: surfaceId } });
      if (next)
        events.push({
          type: 'sand-enter',
          payload: {
            id: next,
            severity: SAFFRON_SAND_SEVERITY,
            drag: sampleHazardSurface(
              state.speed,
              SAFFRON_SAND_SEVERITY,
              sandExposure,
            ).drag,
          },
        });
      surfaceId = next;
    }
    return events;
  }
  const owner = {
    ...runtime,
    aiHazardPlan: trail.aiHazardPlan,
    advance(state, input, dt, modifiers) {
      if (disposed) return [];
      const before = startStep(state);
      const events = runtime.advance(state, input, dt, modifiers);
      return finishLocal(state, events, before);
    },
    readFrame() {
      return {
        ...runtime.readFrame(),
        saffron: { surfaceId, sandExposure, grazer: { ...grazer } },
      };
    },
    snapshot() {
      return {
        ...runtime.snapshot(),
        saffron: {
          surfaceId,
          sandExposure,
          grazer: { ...grazer },
          cuts: trail.snapshot(),
          emitter: trail.emitter(),
        },
      };
    },
    restore(snapshot) {
      runtime.restore(snapshot);
      trail.restore(snapshot.saffron?.cuts, snapshot.saffron?.emitter);
      localStep = null;
      surfaceId = snapshot.saffron?.surfaceId ?? null;
      sandExposure = snapshot.saffron?.sandExposure ?? 0;
      grazer = {
        ...(snapshot.saffron?.grazer ?? { lap: -1, startedAt: null }),
      };
    },
    reset(options) {
      runtime.reset(options);
      localStep = null;
      surfaceId = null;
      sandExposure = 0;
      if (options?.reason === 'manual-recover') {
        if (options.state) trail.publish(options.state, 0);
      } else {
        trail.reset();
        const state = options?.state ?? { distance: 0, time: 0 };
        const lap = Math.floor(state.distance / track.length);
        const distance = state.distance - lap * track.length;
        const previewAge = {
          'burrower-ridge': 0.8,
          'burrower-breach': 3.9,
          'burrower-dive': 5.8,
        }[options?.scenario];
        const inVista =
          distance >= grazerTrigger(track) &&
          distance <= track.landmarks.vistaEnd;
        grazer = {
          lap:
            previewAge !== undefined || distance >= grazerTrigger(track)
              ? lap
              : lap - 1,
          rate: 1,
          startedAt:
            previewAge !== undefined
              ? state.time - previewAge
              : inVista
                ? state.time - (distance - grazerTrigger(track)) / 196
                : null,
        };
      }
    },
    dispose() {
      disposed = true;
      localStep = null;
      if (activeRuntimes.get(track) === owner) activeRuntimes.delete(track);
      trail.dispose();
      runtime.dispose();
      surfaceId = null;
      sandExposure = 0;
    },
  };
  if (runtime.beginAdvance) {
    owner.beginAdvance = (state, input, dt, modifiers) => {
      if (localStep) throw new Error('Finish the pending Saffron step first.');
      localStep = startStep(state);
      runtime.beginAdvance(state, input, dt, modifiers);
    };
    owner.finishAdvance = (state) => {
      if (!localStep)
        throw new Error('Stage the Saffron step before resolving it.');
      const before = localStep;
      const events = runtime.finishAdvance(state);
      localStep = null;
      return finishLocal(state, events, before);
    };
  }
  if (context.presentation !== false) activeRuntimes.set(track, owner);
  return owner;
}

export function createSaffronOverlay({ track, host }) {
  if (typeof document === 'undefined' || !host?.appendChild)
    return { dispose() {} };
  const dust = createSaffronScreenDust(track, host);
  let presentation = {};
  return {
    update(frame) {
      dust.update(frame);
      const data =
        frame.motion?.motion ??
        frame.motion ??
        activeRuntimes.get(track)?.readFrame();
      presentation = {
        sandExposure: data?.saffron?.sandExposure ?? 0,
        surfaceId: data?.saffron?.surfaceId ?? null,
        flight: data?.mode,
      };
    },
    getPresentation: () => ({ ...presentation }),
    reset() {
      dust.reset();
      presentation = {};
    },
    dispose() {
      dust.dispose();
    },
  };
}
