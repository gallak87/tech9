import { toughness } from '../../progression/catalog.js';
import { Vector3 } from 'three';
import { createFlightModel } from '../../physics/flight.js';
import { createScenarioDescriptors } from '../../core/scenarios.js';
import {
  HAZARD_SURFACE_RULES,
  sampleHazardSurface,
} from '../../physics/hazard-surface.js';
import {
  CINDERCOIL_RULES,
  ventLift,
  surgeAt,
  sampleSpill,
  warningStation,
  breathInterval,
} from './mechanics.js';
import {
  CINDERCOIL_AI_RULES,
  createCindercoilHazardPlanner,
} from './avoidance.js';

export const CINDERCOIL_CONTACT_RELEASE = 5;

export const CINDERCOIL_FLIGHT_RULES = Object.freeze({
  railHeight: Object.freeze({ 'vent-launch': 3.36 }),
  railOffset: Object.freeze({ 'vent-launch': 2.3 }),
});

export function createCindercoilRuntime(context) {
  const { track } = context;
  const model = createFlightModel(CINDERCOIL_FLIGHT_RULES);
  let contactSeconds = 0;
  let contactId = null;
  let contactAge = CINDERCOIL_CONTACT_RELEASE;
  let contactDuration = 0;
  let disposed = false;
  const flight = model.createRuntime(context, {
    id: 'cindercoil-volcanic',
    version: 4,
    rulesId: `cindercoil-drawdown-v3:${JSON.stringify({ geometry: track.geometryVersion, pace: track.pace, flight: model.rules, jumps: track.jumps, zones: track.surgeZones, rules: CINDERCOIL_RULES, hazard: HAZARD_SURFACE_RULES })}`,
    automaticRecovery: context.playtest?.automaticRecovery !== false,
    testLaunch: Boolean(context.playtest),
    forgivingContacts: Boolean(context.dynamics),
    groundOptions: ({ state }) => ({
      pace: track.pace,
      surface: sampleHazardSurface(
        state.speed,
        CINDERCOIL_RULES.hazardSeverity,
        surgeAt(track, state)?.contact ? 1 : 0,
      ),
    }),
    launchImpulse: ({ time, state }) =>
      new Vector3(0, ventLift(time, state.speed), 0),
  });
  const scenarios = createScenarioDescriptors(track.scenarios);
  for (const [index, zone] of (track.surgeZones ?? []).entries()) {
    if (zone.kind !== 'spill') {
      const cycle = zone.id === 'return-surge' ? 3 : 1;
      const warning = cycle * CINDERCOIL_RULES.surgePeriod - zone.phaseOffset;
      for (const [phase, delay] of [
        ['first', 0],
        ['second', breathInterval],
        ['active', CINDERCOIL_RULES.warningDuration + 1],
      ]) {
        scenarios[`${zone.id}-${phase}`] = {
          label: `${zone.id} · ${phase}`,
          state: {
            distance: warningStation(zone),
            speed: phase === 'active' ? 115 : 159,
            lateral: phase === 'active' ? zone.side * 7 : 0,
            time: warning + delay,
          },
        };
      }
    }
    for (const [line, side] of [
      ['protected', -1],
      ['exposed', 1],
    ]) {
      scenarios[`surge${index + 1}-${line}`] = {
        label: `Surge ${index + 1} · ${line} line`,
        state: {
          distance:
            zone.kind === 'spill'
              ? (zone.start + zone.end) / 2
              : zone.start + 8,
          lateral:
            zone.kind === 'spill'
              ? line === 'exposed'
                ? sampleSpill(zone, (zone.start + zone.end) / 2).center
                : -zone.side * 12
              : side * zone.side * 8.5,
          speed: 45,
          time: CINDERCOIL_RULES.surgePeriod + 4 - zone.phaseOffset,
        },
      };
    }
  }
  for (const [name, section] of [
    ['rupture-near', 'curtain'],
    ['rupture-middle', 'ember'],
    ['rupture-far', 'crown'],
  ]) {
    scenarios[name] = {
      label: name.replaceAll('-', ' '),
      state: { ...track.scenarios[`${section}-showcase`], time: 13 },
    };
  }
  const spill = track.surgeZones.find((z) => z.kind === 'spill');
  for (const [name, distance] of [
    ['spill-approach', spill.start - 245],
    ['spill-crossing', (spill.start + spill.end) / 2],
    ['spill-source', spill.end - 10],
    ['spill-outfall', spill.start + 10],
  ])
    scenarios[name] = {
      label: name.replaceAll('-', ' '),
      state: {
        distance,
        lateral: 0,
        speed: name === 'spill-approach' ? 159 : 0,
        time: 20,
      },
    };
  scenarios['coil-entry'] = {
    label: 'Furnace Coil · full roll entry',
    state: { distance: track.landmarks.coil.start + 4, speed: 159, time: 24 },
  };
  const jump = track.jumps[0];
  scenarios['vent-clean'] = {
    label: 'Vent · calm crossing',
    state: { distance: jump.takeoff - 3, speed: 159, time: 7 },
  };
  scenarios['vent-short'] = {
    label: 'Vent · short transfer and recovery',
    state: { distance: jump.takeoff - 3, speed: 45, time: 7 },
  };
  for (const [name, side] of [
    ['left', 1],
    ['right', -1],
  ])
    scenarios[`vent-edge-${name}`] = {
      label: `Vent · ${name} barrier catch`,
      state: {
        distance: jump.takeoff - 0.01,
        speed: 159,
        time: 7,
        lateral: side * 18,
        heading: side * 0.008,
      },
    };
  scenarios['vent-erupting'] = {
    label: 'Vent · erupting crossing',
    state: { distance: jump.takeoff - 3, speed: 159, time: 3 },
  };
  let stagedContact = null;
  function finishContact(state, step, events) {
    const contact = surgeAt(track, state);
    const touching = flight.pose(1)?.grounded !== false && contact?.contact;
    if (touching) {
      state.energy = Math.max(
        0,
        state.energy -
          CINDERCOIL_RULES.reserveDrain * step * (1 - toughness(state)),
      );
      contactSeconds += step;
      contactAge = 0;
      contactDuration = Math.min(1, contactDuration + step);
      if (contactId !== contact.zone.id)
        events.push({
          type: 'lava-contact',
          payload: {
            id: contact.zone.id,
            severity: CINDERCOIL_RULES.hazardSeverity,
            drag: sampleHazardSurface(
              state.speed,
              CINDERCOIL_RULES.hazardSeverity,
            ).drag,
            reserveDrain: CINDERCOIL_RULES.reserveDrain,
          },
        });
      contactId = contact.zone.id;
    } else {
      contactId = null;
      contactDuration = 0;
      contactAge = Math.min(CINDERCOIL_CONTACT_RELEASE, contactAge + step);
    }
    return events;
  }
  return {
    ...flight,
    scenarios,
    aiRulesId: JSON.stringify({
      ...CINDERCOIL_AI_RULES,
      laneSpeed: track.aiLaneSpeedLimit,
      cornerLoad: track.aiCornerLoad,
    }),
    aiHazardPlan: createCindercoilHazardPlanner(track),
    advance(state, input, dt, modifiers) {
      if (disposed || !Number.isFinite(dt) || dt <= 0) return [];
      const events = [];
      const elapsed = Math.min(dt, 0.1);
      const count = Math.ceil(elapsed * 120 - 1e-10);
      for (let tick = 0; tick < count; tick++) {
        const step = elapsed / count;
        events.push(...flight.advance(state, input, step, modifiers));
        finishContact(state, step, events);
      }
      // A coarse advance may include grounded travel after touchdown.
      // Race credit checks the endpoint of the whole published step.
      if (count > 1) {
        const transfer = events.find((event) => event.type === 'jump-transfer');
        if (transfer?.payload.outcome === 'landed')
          transfer.payload.to = state.distance;
      }
      return events;
    },
    ...(flight.beginAdvance
      ? {
          beginAdvance(state, input, dt, modifiers) {
            if (stagedContact)
              throw new Error('Finish the pending Cindercoil step first');
            stagedContact = { dt };
            flight.beginAdvance(state, input, dt, modifiers);
          },
          finishAdvance(state) {
            if (!stagedContact)
              throw new Error('Stage the Cindercoil step before resolving it');
            const { dt } = stagedContact;
            const events = flight.finishAdvance(state);
            stagedContact = null;
            return finishContact(state, dt, events);
          },
        }
      : {}),
    reset(args) {
      stagedContact = null;
      contactSeconds = 0;
      contactId = null;
      contactAge = CINDERCOIL_CONTACT_RELEASE;
      contactDuration = 0;
      flight.reset(args);
    },
    readFrame() {
      return {
        flight: flight.readFrame(),
        contactSeconds,
        contactId,
        contactAge,
        contactDuration,
      };
    },
    snapshot() {
      return {
        flight: flight.snapshot(),
        contactSeconds,
        contactId,
        contactAge,
        contactDuration,
      };
    },
    restore(data) {
      const age =
        data && Object.hasOwn(data, 'contactAge')
          ? data.contactAge
          : CINDERCOIL_CONTACT_RELEASE;
      const duration =
        data && Object.hasOwn(data, 'contactDuration')
          ? data.contactDuration
          : 0;
      if (
        !data ||
        !Number.isFinite(data.contactSeconds) ||
        data.contactSeconds < 0 ||
        !Number.isFinite(age) ||
        age < 0 ||
        age > CINDERCOIL_CONTACT_RELEASE ||
        !Number.isFinite(duration) ||
        duration < 0 ||
        duration > 1 ||
        (data.contactId !== null &&
          !track.surgeZones.some((zone) => zone.id === data.contactId))
      )
        throw new Error('Invalid Cindercoil hazard snapshot.');
      flight.restore(data.flight);
      stagedContact = null;
      contactSeconds = data.contactSeconds;
      contactId = data.contactId;
      contactAge = age;
      contactDuration = duration;
    },
    dispose() {
      disposed = true;
      stagedContact = null;
      flight.dispose();
    },
  };
}
