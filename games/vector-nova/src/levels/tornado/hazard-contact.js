import { MathUtils } from 'three';
import { headingExtents, VEHICLE_HULL } from '../../physics/hull.js';
import { toughness } from '../../progression/catalog.js';
import { seededRandom } from '../../track/geometry.js';
import { sampleDebris, sampleVortex } from './hazards.js';

export const RESPONSE = Object.freeze({
  pull: 43,
  coreLoss: 0.15,
  coreKick: 14,
  coreOverlap: 0.8,
  edgeGain: 6,
  debrisLoss: 0.055,
  debrisKick: 5,
  spinSeconds: 0.6,
  settleSeconds: 0.15,
  immunitySeconds: 1.2,
  minDegrees: 310,
  maxDegrees: 400,
});
const r = RESPONSE;
const turn = 2 * Math.PI;
const lapAt = (track, distance) => Math.floor(distance / track.length) + 1;

// Fade the broad crosswind locally as the rotating chaff takes over. Keep
// the original windsock force on the clear side of the road.
export function hazardWind(track, zones, state) {
  const { distance, time, lateral } = state;
  const wind = track.windAt(distance, time);
  const s = distance % track.length;
  for (const zone of zones) {
    const along = s - zone.distance;
    if (zone.kind !== 'vortex' || Math.abs(along) > 20) continue;
    const lap = lapAt(track, distance);
    // Overlapping skirts blend without multiplying the peak force.
    let pull = 0;
    let weight = 0;
    for (let i = 0; i < zone.count; i++) {
      const v = sampleVortex(zone, time, lap, i);
      const across = v.lateral - lateral;
      const radius = Math.hypot(along, across);
      const strength = 1 - MathUtils.smoothstep(radius, v.core, v.skirt);
      weight += strength;
      pull += (strength * across) / Math.max(v.core, radius);
    }
    return (
      wind * Math.max(0, 1 - weight) +
      (r.pull * pull * (1 - toughness(state))) / Math.max(1, weight)
    );
  }
  return wind;
}

// Approach the moving centre in its own frame. A boost step can cross the
// entire core. Allow a small overlap at the edge of the hull.
function vortexContact(zone, lap, before, after, index) {
  const v = sampleVortex(zone, after.time, lap, index);
  const a =
    before.lateral - sampleVortex(zone, before.time, lap, index).lateral;
  const b = after.lateral - v.lateral;
  const z = before.distance - zone.distance;
  const dx = b - a;
  const dz = after.distance - before.distance;
  const t = MathUtils.clamp(
    -(a * dx + z * dz) / (dx * dx + dz * dz || 1),
    0,
    1,
  );
  const core = v.core + r.coreOverlap;
  if (Math.hypot(a + t * dx, z + t * dz) <= core) {
    // Even repeat visits vary with arrival time, while replay and a rewind
    // through the same crossing always give the same turn.
    const tick = Math.round(after.time * 120);
    const random = seededRandom(
      Math.imul(tick + 1, 0x9e3779b1) ^
        Math.round(zone.distance) ^
        (lap << 16) ^
        (index << 24),
    );
    const degrees = MathUtils.lerp(r.minDegrees, r.maxDegrees, random());
    const angle = v.spin * MathUtils.degToRad(degrees);
    return {
      type: 'tornado-core',
      payload: { id: zone.id, index, spin: v.spin, angle },
      kick: -v.spin * r.coreKick,
      loss: r.coreLoss,
    };
  }
  // The side whose tangential wind runs down the road gives a short tow.
  if (z <= 0 && z + dz >= 0 && dz > 0) {
    const edge = -(a - (dx * z) / dz) * v.spin;
    if (edge > core && edge < v.skirt)
      return { type: 'tornado-skim', payload: { id: zone.id, index } };
  }
  return null;
}

function rowContact(zone, lap, before, after) {
  let skim = null;
  for (let i = 0; i < zone.count; i++) {
    const hit = vortexContact(zone, lap, before, after, i);
    if (hit?.type === 'tornado-core') return hit;
    if (hit) skim = hit;
  }
  return skim;
}

function debrisContact(zone, lap, before, after) {
  const hull = headingExtents(after.heading);
  const start = sampleDebris(zone, before.time, lap);
  for (const piece of sampleDebris(zone, after.time, lap)) {
    const prev = start[piece.id];
    const a = before.distance - prev.distance;
    const b = after.distance - piece.distance;
    const dz = piece.halfLength + hull.longitudinal;
    if (Math.min(a, b) > dz || Math.max(a, b) < -dz) continue;
    const t = a === b ? 1 : MathUtils.clamp(a / (a - b), 0, 1);
    const x = MathUtils.lerp(
      before.lateral - prev.lateral,
      after.lateral - piece.lateral,
      t,
    );
    if (
      Math.abs(x) > piece.halfWidth + hull.lateral ||
      MathUtils.lerp(prev.height, piece.height, t) > VEHICLE_HULL.hover * 2
    )
      continue;
    return {
      type: 'tornado-debris',
      payload: { id: piece.id, kind: piece.kind },
      kick: (Math.sign(x) || -1) * r.debrisKick,
      loss: r.debrisLoss,
    };
  }
  return null;
}

function spinAt(spin, delay = 0) {
  if (!spin) return 0;
  const elapsed = spin.elapsed - delay;
  if (elapsed <= 0 || elapsed >= r.spinSeconds + r.settleSeconds - 1e-9)
    return 0;
  const { angle } = spin;
  if (elapsed < r.spinSeconds)
    return angle * MathUtils.smoothstep(elapsed, 0, r.spinSeconds);
  return MathUtils.lerp(
    angle,
    Math.sign(angle) * turn,
    MathUtils.smoothstep(elapsed - r.spinSeconds, 0, r.settleSeconds),
  );
}

// Rise during the broadside part of the orbit so the eye clears the outside
// rail and the next bank as the road rolls underneath the ship.
function cameraOrbit(spin) {
  const delay = 0.05;
  const yaw = spinAt(spin, delay);
  if (!yaw) return null;
  const t = (spin.elapsed - delay) / (r.spinSeconds + r.settleSeconds);
  const rise = MathUtils.smoothstep(t, 0, 0.28);
  const settle = MathUtils.smoothstep(t, 0.6, 1);
  return { yaw, pitch: 0.52 * rise * (1 - settle) };
}

export function createHazardHooks(track, zones, motion) {
  let last = null;
  let debrisLap = null;
  let spin = null;
  return {
    name: 'Tornado Alley',
    capture({ distance, lateral, time }) {
      return {
        distance: distance % track.length,
        lateral,
        time,
        grounded: motion.status().mode === 'magnetic',
      };
    },
    finish(state, events, before) {
      if (spin) {
        spin.elapsed += state.time - before.time;
        if (spin.elapsed >= r.immunitySeconds - 1e-9) spin = null;
      }
      const distance = state.distance % track.length;
      if (
        state.time <= before.time ||
        state.speed <= 0 ||
        !before.grounded ||
        motion.status().mode !== 'magnetic' ||
        distance < before.distance ||
        distance - before.distance > 80
      )
        return events;
      const lap = lapAt(track, state.distance);
      for (const zone of zones) {
        const debris = zone.kind === 'debris';
        const margin = debris ? zone.halfLength : 20;
        if (
          before.distance > zone.distance + margin ||
          distance < zone.distance - margin ||
          (debris
            ? debrisLap === lap
            : last?.id === zone.id && last.lap === lap)
        )
          continue;
        if (motion.pose(1)?.grounded === false) break;
        const hit = (debris ? debrisContact : rowContact)(zone, lap, before, {
          ...state,
          distance,
        });
        if (!hit) continue;
        // Debris shares the last gate. Spending its knock must not reset
        // the funnel's cooldown or let the same wave hit a second time.
        if (debris) debrisLap = lap;
        else last = { id: zone.id, lap };
        const { type, payload } = hit;
        if (payload.angle && spin) continue;
        const scale = 1 - toughness(state);
        const gain = hit.loss ? 0 : Math.min(r.edgeGain, state.speed * 0.06);
        const loss = hit.loss ? state.speed * hit.loss * scale : 0;
        const kick = hit.kick
          ? hit.kick * scale * Math.min(1, state.speed / 80)
          : 0;
        const f = track.sample(state.distance);
        const impulse = f.tangent
          .clone()
          .multiplyScalar(gain - loss)
          .addScaledVector(f.right, kick)
          .applyAxisAngle(f.up, state.heading);
        motion.applyImpulse(state, impulse);
        if (payload.angle) spin = { angle: payload.angle, elapsed: 0 };
        events.push({
          type,
          payload: {
            ...payload,
            time: state.time,
            distance,
            lateral: state.lateral,
            ...(gain ? { gain } : { loss }),
          },
        });
        break;
      }
      return events;
    },
    // Let the tail break loose before the chase eye swings after it. Sample
    // both angles on the simulation clock so replays and pauses match.
    readFrame: (data) => ({
      ...data,
      visualYaw: spinAt(spin),
      cameraOrbit: cameraOrbit(spin),
    }),
    snapshot: (data) => ({
      ...data,
      tornado: {
        last: last && { ...last },
        debrisLap,
        spin: spin && { ...spin },
      },
    }),
    validateRestore(data) {
      const saved = data?.tornado;
      const c = saved?.last;
      const s = saved?.spin;
      if (
        !saved ||
        (saved.debrisLap !== null &&
          (!Number.isInteger(saved.debrisLap) || saved.debrisLap < 1)) ||
        (c !== null &&
          (!Number.isInteger(c?.lap) ||
            c.lap < 1 ||
            !zones.some((zone) => zone.id === c.id))) ||
        (s !== null &&
          (!Number.isFinite(s?.elapsed) ||
            s.elapsed < 0 ||
            s.elapsed >= r.immunitySeconds ||
            !Number.isFinite(s.angle) ||
            Math.abs(s.angle) < MathUtils.degToRad(r.minDegrees) ||
            Math.abs(s.angle) > MathUtils.degToRad(r.maxDegrees)))
      )
        throw new Error('Invalid Tornado Alley hazard snapshot');
    },
    restore({ tornado }) {
      last = tornado.last && { ...tornado.last };
      debrisLap = tornado.debrisLap;
      spin = tornado.spin && { ...tornado.spin };
    },
    reset() {
      debrisLap = last = spin = null;
    },
  };
}
