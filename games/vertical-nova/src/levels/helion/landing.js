import { Quaternion, Vector3 } from 'three';
import { VEHICLE_HULL, hullAxes } from '../../physics/hull.js';

// At an inverted touchdown, opposite up vectors leave the alignment axis
// ambiguous. Lift the outboard wing first and roll around the ship's nose
// so a curb cannot pin a wing while the hull pitches through the deck.
export function createHelionLanding({ track, dynamics, collisionWorld }) {
  if (!dynamics || !collisionWorld) return null;
  let actor,
    dt,
    roll = 0;

  function stage(request) {
    const { support } = request;
    // A fresh launch or a fall releases support even if the roll was blocked.
    if (support === null) roll = 0;
    if (!roll || !support?.destination) return actor.stage(request);
    const body = actor.read();
    const up = new Vector3(0, 1, 0).applyQuaternion(support.quaternion);
    const [, roof, nose] = hullAxes(body.quaternion);
    const angle = roof.angleTo(up);
    if (!body.contactShape || angle < 0.18 || Math.abs(nose.dot(up)) > 0.6) {
      roll = 0;
      return actor.stage(request);
    }

    // Advance from the last accepted orientation, including any interruption
    // by another ship. Keep the lowest hull vertex 10 cm above the deck
    // during the roll, with ordinary hover height as the minimum.
    // At 15 rad/s even a 162° drop takes longer than the normal 160 ms
    // presentation blend. The pilot sees the physical sweep throughout.
    const remaining = angle - dt * 15;
    nose.projectOnPlane(up).normalize();
    const turn = new Quaternion().setFromAxisAngle(nose, -roll * remaining);
    const { vertices } = body.contactShape;
    const sin = Math.sin(remaining) * roll;
    const cos = Math.cos(remaining);
    let lift = VEHICLE_HULL.hover;
    for (let i = 0; i < vertices.length; i += 3)
      lift = Math.max(lift, vertices[i] * sin - vertices[i + 1] * cos + 0.1);
    const frame = track.sample(support.road.distance);
    const height = support.position.clone().sub(frame.position).dot(frame.up);
    support.position.addScaledVector(up, lift - height);
    support.destination.copy(support.position);
    support.quaternion.premultiply(turn);
    // Include the supporting triangles in the native sweep until upright.
    support.road.owners = [];
    actor.stage(request);
  }

  return {
    dynamics: {
      ...dynamics,
      createActor(options) {
        actor = dynamics.createActor(options);
        return { ...actor, stage };
      },
    },
    begin(step) {
      dt = step;
    },
    finish(state, events) {
      for (const { type, payload } of events) {
        if (type !== 'jump-transfer' || payload.outcome !== 'landed') continue;
        const frame = track.sample(state.distance);
        const body = actor.read();
        const [, roof, nose] = hullAxes(body.quaternion);
        const inset = track.width / 2 - Math.abs(state.lateral);
        if (
          body.contactShape?.vertices &&
          inset < VEHICLE_HULL.halfLength &&
          roof.dot(frame.up) < -0.95
        )
          roll = Math.sign(state.lateral * nose.dot(frame.tangent));
      }
    },
    get roll() {
      return roll;
    },
    restore(value = 0) {
      if (![0, -1, 1].includes(value))
        throw new Error('Invalid Helion landing.');
      roll = value;
    },
  };
}
