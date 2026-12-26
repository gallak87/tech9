import * as T from 'three';
import { getCollisionHull } from '../../ships/collision-hulls.js';
import { mitigateHazardImpact } from '../../physics/contact-feedback.js';
import {
  ROCK_PERIOD,
  ROCK_RULES,
  ROCKS,
  sampleRock,
  secondLap,
} from './rockfall.js';

// A block breaks once for the field. Only the short list of broken pieces
// mutates; an untouched cycle can always be reconstructed from race time.
export function createRockLedger() {
  let broken = [];
  return {
    has: (key) => broken.some((hit) => hit.key === key),
    break(key, time) {
      broken.push({ key, time });
    },
    prune(time) {
      if (broken.length && broken[0].time + ROCK_PERIOD < time)
        broken = broken.filter((hit) => hit.time + ROCK_PERIOD >= time);
    },
    snapshot: () => broken.map((hit) => ({ ...hit })),
    restore(data) {
      if (
        !Array.isArray(data) ||
        data.some(
          (hit) =>
            !Number.isFinite(hit?.time) ||
            !ROCKS.some(
              (rock) =>
                hit.key ===
                rock.id +
                  '/' +
                  Math.floor((hit.time - rock.offset) / ROCK_PERIOD),
            ),
        )
      )
        throw new Error('Invalid Colossus rockfall history');
      broken = data.map((hit) => ({ ...hit }));
    },
    reset() {
      broken = [];
    },
  };
}

const relative = (point, pose) =>
  point
    .clone()
    .sub(pose.position)
    .applyQuaternion(pose.quaternion.clone().invert());

// The derivative of squared distance to an axis-aligned part is monotone.
// Find its minimum along the relative segment, including both end caps.
// Using each chassis part avoids a false contact over open wing gaps.
function sweptSphere(before, after, radius, hull) {
  const delta = after.clone().sub(before);
  for (const {
    bounds: { min, max },
  } of hull.parts ?? [hull]) {
    const box = new T.Box3(
      new T.Vector3().fromArray(min),
      new T.Vector3().fromArray(max),
    );
    let lo = 0,
      hi = 1;
    const point = new T.Vector3(),
      near = new T.Vector3();
    for (let i = 0; i < 12; i++) {
      const t = 0.5 * (lo + hi);
      point.lerpVectors(before, after, t);
      box.clampPoint(point, near);
      point.sub(near);
      if (point.lengthSq() <= radius * radius) return true;
      if (point.dot(delta) > 0) hi = t;
      else lo = t;
    }
  }
  return false;
}

function deckPose(track, state) {
  const f = track.sample(state.distance);
  return {
    position: f.position
      .clone()
      .addScaledVector(f.right, state.lateral)
      .addScaledVector(f.up, 0.72),
    quaternion: f.quaternion
      .clone()
      .multiply(
        new T.Quaternion().setFromAxisAngle(
          new T.Vector3(0, 1, 0),
          state.heading,
        ),
      ),
  };
}

export function createRockContacts(track, dynamics) {
  const ledger = dynamics?.rockLedger ?? createRockLedger();
  let last = null,
    airborneHit = null;
  function hit(state, before, after, dt, airborne) {
    if (!secondLap(track, state.distance) || state.speed <= 0) return null;
    const station = state.distance - track.length;
    let impact = null;
    for (const rock of ROCKS) {
      if (
        station > rock.area.end + 30 ||
        station < rock.area.start - (airborne ? 800 : 40)
      )
        continue;
      const now = sampleRock(track, rock, state.time);
      if (
        !now ||
        ledger.has(now.key) ||
        now.position.distanceToSquared(after.position) >
          (rock.radius + 7 + Math.abs(state.speed) * dt) ** 2
      )
        continue;
      const prev = sampleRock(track, rock, state.time - dt);
      if (
        !prev ||
        prev.key !== now.key ||
        !sweptSphere(
          relative(prev.position, before),
          relative(now.position, after),
          rock.radius,
          getCollisionHull(state.chassisId ?? state.shipId),
        )
      )
        continue;
      // Every struck stone breaks for the field. Only the ship's impulse
      // and feedback are rate-limited, including hits on the same tick.
      ledger.break(now.key, state.time);
      if (last && state.time - last.time < ROCK_RULES.cooldown) continue;
      const frame = track.sample(now.station);
      const normal = after.position.clone().sub(now.position).normalize();
      const across = normal.dot(frame.right);
      const side = Math.abs(across) > 0.17 ? Math.sign(across) : -1;
      const severity = mitigateHazardImpact(
        {
          severity: Math.min(1, 0.16 + rock.radius * 0.135),
          energyCost: 0,
        },
        state,
        { hazard: true },
      ).severity;
      const loss = ROCK_RULES.speedLoss * severity * Math.min(state.speed, 280);
      const impulse = frame.tangent
        .clone()
        .multiplyScalar(-loss)
        .addScaledVector(frame.right, side * ROCK_RULES.knock * severity);
      const position = now.position
        .clone()
        .addScaledVector(normal, rock.radius);
      const payload = {
        source: 'colossus-rock',
        collider: now.key,
        contactKind: 'rock',
        severity,
        side,
        energyCost: 0,
        normal: normal.toArray(),
        position: position.toArray(),
      };
      last = { time: state.time, key: now.key };
      impact = { impulse, payload };
    }
    return impact;
  }

  return {
    // Equipment flight holds station at its lip. Test the world-space hull
    // at its real altitude, including a powered hop under a falling block.
    airAcceleration(runtime, { state, jump, position, velocity }) {
      if (jump.id !== 'equipment-jump' || !secondLap(track, state.distance))
        return;
      const before = runtime.pose(1);
      if (!before) return;
      const dt = 1 / 120;
      const after = {
        position: position.clone().addScaledVector(velocity, dt),
        quaternion: before.quaternion,
      };
      airborneHit = hit(state, before, after, dt, true);
      return airborneHit?.impulse.clone().divideScalar(dt);
    },
    finish(runtime, state, events, dt) {
      if (!dynamics?.rockLedger) ledger.prune(state.time);
      if (!secondLap(track, state.distance)) return;
      let impact = airborneHit;
      airborneHit = null;
      if (
        !impact &&
        state.distance - track.length >= 7650 &&
        runtime.status().mode === 'magnetic'
      ) {
        const after = runtime.pose(1) ?? deckPose(track, state);
        if (!after.recovering) {
          const before =
            runtime.pose(0) ??
            deckPose(track, {
              ...state,
              distance: state.distance - state.speed * dt,
            });
          impact = hit(state, before, after, dt, false);
          if (impact) runtime.applyImpulse(state, impact.impulse);
        }
      }
      if (!impact) return;
      state.impact = Math.max(state.impact, impact.payload.severity);
      events.push({ type: 'impact', payload: impact.payload });
    },
    readFrame: () => ({ broken: ledger.snapshot(), last: last && { ...last } }),
    snapshot: () => ({
      last: last && { ...last },
      ...(!dynamics?.rockLedger ? { broken: ledger.snapshot() } : {}),
    }),
    restore(data) {
      if (
        !data ||
        (data.last !== null &&
          (!Number.isFinite(data.last?.time) ||
            !ROCKS.some(
              (rock) =>
                data.last.key ===
                rock.id +
                  '/' +
                  Math.floor((data.last.time - rock.offset) / ROCK_PERIOD),
            )))
      )
        throw new Error('Invalid Colossus rock contact');
      if (!dynamics?.rockLedger) ledger.restore(data.broken);
      last = data.last && { ...data.last };
      airborneHit = null;
    },
    reset() {
      airborneHit = last = null;
      if (!dynamics?.rockLedger) ledger.reset();
    },
  };
}
