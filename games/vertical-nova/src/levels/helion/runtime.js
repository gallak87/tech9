import { createHelionLanding } from './landing.js';
import { headingExtents } from '../../physics/hull.js';
import { createFlightModel } from '../../physics/flight.js';
import { createScenarioDescriptors } from '../../core/scenarios.js';
import {
  HAZARD_SURFACE_RULES,
  sampleHazardSurface,
} from '../../physics/hazard-surface.js';
import {
  HELION_HEAT_RULES,
  HELION_ECLIPSE,
  HELION_FLARE_TIMING,
  sampleHelionThermal,
  integrateHelionHeat,
  helionActiveThrustScale,
} from './thermal.js';
import { HELION_AI_RULES, createHelionHazardPlanner } from './avoidance.js';

export const HELION_FIRE_SEVERITY = 1;
const FLIGHT_RULES = {
  gravity: 26,
  airAcceleration: 4,
  airYaw: 0.22,
  // A Jump Drive hop measures descent from its launch deck. Leave room to
  // reach the Prominence receiver 56 m below it after lift grace expires.
  missBelow: 60,
  recoveryDelay: 1.5,
  timeout: 6,
};
const flightModel = createFlightModel(FLIGHT_RULES);
const wrapped = (s, length) => ((s % length) + length) % length;
const advanceContactTimer = (age, dt, maximum) => {
  const next = age + dt;
  // Fixed-step sums must reach the boundary on its intended simulation tick.
  return next >= maximum - 1e-9 ? maximum : next;
};

export function helionRoadBounds(track, distance) {
  const s = wrapped(distance, track.length);
  return track.jumps.some((jump) => s >= jump.takeoff && s < jump.landingStart)
    ? { min: -track.width / 2, max: 0 }
    : undefined;
}
export function helionShouldLaunch({ state }) {
  const hull = headingExtents(state.heading).lateral;
  return state.lateral >= hull + 0.15;
}
export function createHelionRuntime(context, telemetry = {}) {
  const { track } = context;
  let heat = 0,
    contactAge = HELION_HEAT_RULES.visualRelease,
    contactHeat = 0,
    contactDuration = 0,
    fireClearAge = HELION_HEAT_RULES.contactRearm,
    disposed = false,
    staged = null;
  const rulesId = `helion-eclipse-v8:${JSON.stringify({ geometry: track.geometryVersion, pace: track.pace, eclipse: HELION_ECLIPSE, timing: HELION_FLARE_TIMING, heat: HELION_HEAT_RULES, hazard: HAZARD_SURFACE_RULES, severity: HELION_FIRE_SEVERITY, flight: flightModel.rules, jumps: track.jumps, zones: track.thermalZones })}`;
  const scenarios = createScenarioDescriptors(track.scenarios);
  const firstFurnace = track.thermalZones.find(
    (zone) => zone.kind === 'furnace',
  );
  const firstFlare = track.thermalZones.find((zone) => zone.kind === 'flare');
  if (firstFurnace)
    scenarios['heat-hot'] = {
      label: 'Hot furnace · thrust loss / cooling test',
      state: { distance: firstFurnace.start + 8, lateral: 0, speed: 50 },
    };
  if (firstFurnace)
    scenarios['fire-brief'] = {
      label: 'Brief fire crossing · five-second smoke / screen fade',
      state: { distance: firstFurnace.end - 6, lateral: 0, speed: 90 },
    };
  if (firstFlare)
    scenarios['flare-contact'] = {
      label: 'Flare lane · contact and evade',
      state: { distance: firstFlare.start + 12, lateral: 0, speed: 0, time: 5 },
    };
  const landing = createHelionLanding(context);
  const base = flightModel.createRuntime(
    landing ? { ...context, dynamics: landing.dynamics } : context,
    {
      testLaunch: Boolean(context.playtest),
      forgivingContacts: Boolean(context.collisionWorld),
      id: 'helion-thermal-flight',
      version: 3,
      rulesId,
      scenarios,
      shouldLaunch: helionShouldLaunch,
      groundOptions: ({ state }) => ({
        pace: track.pace,
        surface: fireSurface(state),
        roadBounds: helionRoadBounds(track, state.distance),
      }),
    },
  );
  let flightMode = 'magnetic';
  function syncFlightMode() {
    const pose = base.pose(1);
    flightMode =
      pose?.grounded === false
        ? pose.recovering
          ? 'recovery'
          : 'flight'
        : 'magnetic';
  }
  function fireSurface(state) {
    // A continuous patch cannot trap a stalled ship. Keep its full initial bite,
    // then restore propulsion until the ship has genuinely cleared the fire.
    if (
      flightMode !== 'magnetic' ||
      contactDuration >= HELION_HEAT_RULES.maximumContactPenalty
    )
      return sampleHazardSurface(state.speed, HELION_FIRE_SEVERITY, 0);
    const sample = sampleHelionThermal(
      track,
      state.distance,
      state.lateral,
      state.time,
      { airborne: flightMode !== 'magnetic' },
    );
    const surface = sampleHazardSurface(
      state.speed,
      HELION_FIRE_SEVERITY,
      sample.contactStrength,
    );
    // Fire bites immediately, including a cold boost-through. Accumulated heat
    // still adds engine overload and its existing short recovery after escape.
    surface.thrustScale *= helionActiveThrustScale(
      heat,
      sample.exposure > 0 ? 0 : contactAge,
      state.time,
    );
    return surface;
  }
  const thrustScale = (state) => fireSurface(state).thrustScale;
  function publish(state) {
    const sample = sampleHelionThermal(
      track,
      state.distance,
      state.lateral,
      state.time,
      { airborne: flightMode !== 'magnetic' },
    );
    Object.assign(telemetry, sample, {
      heat,
      thrustScale: thrustScale(state),
      contactAge: sample.exposure > 0 ? 0 : contactAge,
      contactHeat,
      contactDuration,
      fireClearAge,
      heatTime: state.time,
      flightMode,
    });
  }
  function prepareStep(state, dt) {
    landing?.begin(dt);
    syncFlightMode();
    const sample = sampleHelionThermal(
      track,
      state.distance,
      state.lateral,
      state.time,
      { airborne: flightMode !== 'magnetic' },
    );
    if (
      sample.exposure > 0 &&
      !sample.sheltered &&
      fireClearAge >= HELION_HEAT_RULES.contactRearm
    )
      contactDuration = 0;
    return {
      sample,
      before: thrustScale(state),
      airborne: flightMode !== 'magnetic',
      dt,
    };
  }
  function finishStep(state, step, events) {
    landing?.finish(state, events);
    let { sample } = step;
    const { before, dt, airborne } = step;
    syncFlightMode();
    // Contacts follow the solved state on both takeoff and touchdown. A powered
    // lift cannot add a final ground-heat tick, nor grant immunity after landing.
    if (airborne !== (flightMode !== 'magnetic')) {
      sample = sampleHelionThermal(
        track,
        state.distance,
        state.lateral,
        state.time,
        { airborne: flightMode !== 'magnetic' },
      );
      if (
        sample.exposure > 0 &&
        !sample.sheltered &&
        fireClearAge >= HELION_HEAT_RULES.contactRearm
      )
        contactDuration = 0;
    }
    heat = integrateHelionHeat(heat, sample, dt);
    if (sample.exposure > 0 && !sample.sheltered) {
      contactAge = 0;
      contactHeat = heat;
      fireClearAge = 0;
      contactDuration = advanceContactTimer(
        contactDuration,
        dt,
        HELION_HEAT_RULES.maximumContactPenalty,
      );
    } else {
      contactAge = Math.min(HELION_HEAT_RULES.visualRelease, contactAge + dt);
      fireClearAge = advanceContactTimer(
        fireClearAge,
        dt,
        HELION_HEAT_RULES.contactRearm,
      );
    }
    const power = thrustScale(state);
    if (before < 1 !== power < 1)
      events.push({
        type: 'helion-power',
        payload: { heat, thrustScale: power, limited: power < 1 },
      });
    return events;
  }
  return {
    id: base.id,
    version: base.version,
    rulesId: base.rulesId,
    scenarios,
    aiRulesId: JSON.stringify(HELION_AI_RULES),
    aiHazardPlan: createHelionHazardPlanner(track),
    status: () => base.status(),
    readFrame() {
      const flight = base.readFrame();
      return {
        mode: flight.mode,
        flight,
        heat,
        contactAge,
        contactHeat,
        contactDuration,
        fireClearAge,
      };
    },
    ...(base.launch
      ? {
          launch(state, setup) {
            base.launch(state, setup);
            syncFlightMode();
          },
        }
      : {}),
    advance(state, input, dt, modifiers) {
      if (disposed || !Number.isFinite(dt) || dt <= 0) return [];
      const elapsed = Math.min(dt, 0.1),
        count = Math.ceil(elapsed * 120 - 1e-10),
        step = elapsed / count;
      const events = [];
      for (let i = 0; i < count; i++) {
        const sample = prepareStep(state, step);
        events.push(
          ...finishStep(
            state,
            sample,
            base.advance(state, input, step, modifiers),
          ),
        );
      }
      return events;
    },
    ...(base.beginAdvance
      ? {
          beginAdvance(state, input, dt, modifiers) {
            if (staged) throw new Error('Finish the pending Helion step first');
            staged = prepareStep(state, dt);
            base.beginAdvance(state, input, dt, modifiers);
          },
          finishAdvance(state) {
            if (!staged)
              throw new Error('Stage the Helion step before resolving it');
            const sample = staged;
            const events = base.finishAdvance(state);
            staged = null;
            return finishStep(state, sample, events);
          },
        }
      : {}),
    reset(options = {}) {
      staged = null;
      landing?.restore();
      base.reset(options);
      flightMode = 'magnetic';
      heat =
        options.scenario === 'hot-refuge'
          ? 100
          : options.scenario === 'heat-hot'
            ? 78
            : 0;
      contactAge = heat ? 0 : HELION_HEAT_RULES.visualRelease;
      contactHeat = heat;
      contactDuration = 0;
      fireClearAge = HELION_HEAT_RULES.contactRearm;
      if (options.state) publish(options.state);
    },
    snapshot() {
      const flight = base.snapshot();
      return {
        ...(landing?.roll ? { landingRoll: landing.roll } : {}),
        mode: flight.mode,
        flight,
        heat,
        contactAge,
        contactHeat,
        contactDuration,
        fireClearAge,
      };
    },
    restore(data) {
      if (
        !data ||
        !Number.isFinite(data.heat) ||
        data.heat < 0 ||
        data.heat > 100 ||
        !Number.isFinite(data.contactAge) ||
        data.contactAge < 0 ||
        data.contactAge > HELION_HEAT_RULES.visualRelease ||
        !Number.isFinite(data.contactHeat) ||
        data.contactHeat < 0 ||
        data.contactHeat > HELION_HEAT_RULES.maximum ||
        !Number.isFinite(data.contactDuration) ||
        data.contactDuration < 0 ||
        data.contactDuration > HELION_HEAT_RULES.maximumContactPenalty ||
        !Number.isFinite(data.fireClearAge) ||
        data.fireClearAge < 0 ||
        data.fireClearAge > HELION_HEAT_RULES.contactRearm
      )
        throw new Error('Invalid Helion thermal state.');
      landing?.restore(data.landingRoll);
      base.restore(data.flight);
      staged = null;
      heat = data.heat;
      contactAge = data.contactAge;
      contactHeat = data.contactHeat;
      contactDuration = data.contactDuration;
      fireClearAge = data.fireClearAge;
      syncFlightMode();
    },
    pose: (alpha) => base.pose(alpha),
    applyImpulse: (state, impulse) => base.applyImpulse(state, impulse),
    lateralThrust: (state, steer) => base.lateralThrust(state, steer),
    jump(state, thrustDirection) {
      const activated = base.jump(state, thrustDirection);
      syncFlightMode();
      return activated;
    },
    update(frame) {
      base.update?.(frame);
      syncFlightMode();
      if (frame.state) publish(frame.state);
    },
    dispose() {
      disposed = true;
      staged = null;
      base.dispose();
    },
  };
}
