import { createFlightModel } from '../../physics/flight.js';
import { bridgeSurface, cycles, split, span } from './bridges.js';

// The long Corniche apron allows a longer arc. Downforce acts vertically
// only, so an unboosted ship keeps its horizontal speed across every gap.
const downforce = { porto: 0.00124, regina: 0.0012, corniche: 0.00055 };
const flight = createFlightModel({
  gravity: 32,
  timeout: 8,
  missBelow: 60,
  missBeyond: 55,
  missLateral: 85,
  airAcceleration: 4,
  airYaw: 0.16,
  pitchTolerance: 1.15,
});

// At 200 m/s the outer lane needs two seconds to move 18 m before the
// hinge housing. Line up on either half of the lifting leaf, keeping
// room for a neighbour and reserving the speed limit for the final run.
const bridgeAI = Object.freeze({
  align: 495,
  brake: 260,
  speedLimit: 158,
  center: -4,
  offset: 5,
  quay: 15,
});

export function createCostaRuntime(context) {
  const { track } = context;
  const headings = new Map(
    track.jumps.map((j) => [
      j.id,
      track.sample(j.takeoff).tangent.clone().setY(0).normalize(),
    ]),
  );
  let time = 0;
  const moving = Object.create(track);
  moving.sampleSurface = (s, x = 0) =>
    bridgeSurface(track, s, x, time) ?? track.sampleSurface(s, x);
  const base = flight.createRuntime(
    { ...context, track: moving },
    {
      id: 'costa-bascule',
      version: 2,
      rulesId:
        'costa-bridge-v2:' +
        JSON.stringify({
          geometry: track.geometryVersion,
          pace: track.pace,
          jumps: track.jumps,
          rules: flight.rules,
          span,
          split,
          cycles,
          downforce,
        }),
      groundOptions: ({ state }) => {
        time = state.time;
        return { pace: track.pace };
      },
      airAcceleration({ jump, velocity }) {
        if (jump.id === 'equipment-jump') return;
        const forward = velocity.dot(headings.get(jump.id));
        const excess = downforce[jump.id] * forward ** 2 - flight.rules.gravity;
        if (excess > 0) return velocity.set(0, -excess, 0);
      },
      shouldLaunch: ({ state }) => state.lateral < split,
      forgivingContacts: true,
      supportHeight: 0.04,
      testLaunch: Boolean(context.playtest),
      automaticRecovery: context.playtest?.automaticRecovery !== false,
    },
  );
  return {
    ...base,
    reset(args) {
      time = args.state.time;
      base.reset(args);
    },
    snapshot() {
      return { ...base.snapshot(), bridgeTime: time };
    },
    restore(snapshot) {
      time = snapshot.bridgeTime;
      base.restore(snapshot);
    },
    aiRulesId: JSON.stringify(bridgeAI),
    aiHazardPlan(state) {
      const s = state.distance % track.length;
      for (const j of track.bridges) {
        const ahead = j.takeoff - s;
        if (ahead > 0 && ahead <= bridgeAI.align) {
          const { center, offset, brake, speedLimit } = bridgeAI;
          const lane =
            state.lateral < center ? center - offset : center + offset;
          return ahead <= brake ? { lane, speedLimit } : { lane };
        }
        if (s >= j.takeoff && s < j.landingStart)
          return { lane: bridgeAI.quay };
      }
      return null;
    },
  };
}
