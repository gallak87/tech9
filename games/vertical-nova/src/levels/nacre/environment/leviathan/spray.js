import * as T from 'three';
import { NACRE_LEVIATHAN } from './path.js';

export const LEVIATHAN_SPRAY_COUNT = 960;

/** Fixed world-space births keep water behind the moving animal. No live allocations. */
export function createLeviathanSpray(path) {
  const count = LEVIATHAN_SPRAY_COUNT;
  const positions = new Float32Array(count * 3);
  const velocity = new Float32Array(count * 3);
  const births = new Float32Array(count);
  const sizes = new Float32Array(count);
  const lives = new Float32Array(count);
  const kinds = new Float32Array(count);
  const strengths = new Float32Array(count);
  // Rest-space anchors measured from the v2 GLB. Alternating belly and
  // near/far fin margins keep the water attached to the tapered animal.
  // Metres back from the nose, below the spine and across the body.
  const drains = [
    [46, 13.6, 0],
    [75, 8.1, -14.8],
    [87, 7.9, 14.9],
    [117, 10.5, 0],
    [151, 6.6, -10.5],
    [167, 5.8, 10],
    [194, 6.2, 0],
    [228, 5.3, 6.3],
  ];
  const contactTime = NACRE_LEVIATHAN.length / NACRE_LEVIATHAN.speed;
  let seed = 371;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    // Interleaving keeps both contact plumes and body shedding on Low.
    if (i % 5 < 2) {
      const contact = path.contacts[Math.floor(i / 5) % 2];
      const angle = random() * Math.PI * 2;
      const spread = 4 + random() * (i % 5 === 0 ? 6 : 13);
      positions.set(
        [
          contact.position.x + Math.cos(angle) * spread,
          contact.position.y,
          contact.position.z + Math.sin(angle) * spread,
        ],
        i * 3,
      );
      // A low rolling skirt follows the impact. Faster droplets burst
      // through it, trailing the eruption and leading the dive.
      const jet = i % 5 === 0;
      const push = jet ? 8 + random() * 19 : 19 + random() * 22;
      const wake = contact.side * (4 + random() * 12);
      velocity.set(
        [
          Math.cos(angle) * push + path.cross.x * wake,
          jet ? 48 + random() * 28 : 21 + random() * 30,
          Math.sin(angle) * push + path.cross.z * wake,
        ],
        i * 3,
      );
      births[i] = contact.age + random() ** (jet ? 1.6 : 1) * contactTime;
      sizes[i] = (jet ? 3.9 : 8.2) + random() * 5.1;
      strengths[i] = jet ? 0.88 : 0.62;
      lives[i] = Math.min(3.4, path.duration - births[i]);
    } else {
      // Stagger births along the whole arc so each stream connects to
      // its fin as it moves. Low retains every other release per drain.
      const index = Math.floor(i / 5) * 3 + (i % 5) - 2;
      const [anchor, depth, side] = drains[index % drains.length];
      const station = anchor + (random() - 0.5) * 3;
      const releases = (count * 3) / (5 * drains.length);
      const slot = Math.floor(index / drains.length);
      const phase = (slot * 2 + Math.floor((2 * slot) / releases)) % releases;
      const mist = random() < 0.32;
      const delay = station / NACRE_LEVIATHAN.speed;
      // Unequal pulses of runoff, denser near the shoulders. The ends
      // stay pinned at the original breach and dive bounds.
      const u = (phase + random()) / releases;
      const pulse = Math.sin(u * (23 + anchor * 0.039) + anchor * 0.7);
      const birth = T.MathUtils.lerp(
        path.contacts[0].age + delay + 0.3,
        path.contacts[1].age + delay - 0.3,
        u + 0.14 * u * (1 - u) * pulse,
      );
      const frame = path.sample(path.headArc(birth) - station);
      const position = frame.position
        .clone()
        .addScaledVector(frame.up, -depth)
        .addScaledVector(frame.side, side + (random() - 0.5) * 1.2);
      const drift = frame.back
        .clone()
        .multiplyScalar(-NACRE_LEVIATHAN.speed * (0.62 + random() * 0.15))
        .addScaledVector(frame.side, (random() - 0.5) * (mist ? 12 : 3));
      drift.y = T.MathUtils.clamp(drift.y * 0.8, -52, 36) - 5 - random() * 5;
      positions.set(position.toArray(), i * 3);
      velocity.set(drift.toArray(), i * 3);
      births[i] = birth;
      sizes[i] = mist ? 1.3 + random() * 2.1 : 3.1 + random() * 4.2;
      strengths[i] = mist
        ? 0.32
        : (0.56 + random() * 0.42) * (1 - anchor * 0.001);
      lives[i] = 1.65 + random() * 1.1;
      kinds[i] = 1;
    }
  }
  return { positions, velocity, births, sizes, lives, kinds, strengths };
}

/** Static authoring export of the same particle trajectories used by the shader. */
export function sampleLeviathanSpray(pool, age) {
  const particles = [];
  for (let i = 0; i < pool.births.length; i++) {
    const t = age - pool.births[i],
      life = pool.lives[i];
    if (t < 0 || t > life) continue;
    const travel = t / (1 + 0.83 * pool.kinds[i] * t);
    const offset = i * 3;
    const p = [0, 1, 2].map(
      (axis) =>
        pool.positions[offset + axis] +
        pool.velocity[offset + axis] * travel -
        (axis === 1 ? 15 * t * t : 0),
    );
    if (p[1] < 0.02) continue;
    const alpha =
      T.MathUtils.smoothstep(t, 0, 0.06) *
      (1 - T.MathUtils.smoothstep(t, life * 0.64, life)) *
      pool.strengths[i] *
      (1 - 0.55 * T.MathUtils.smoothstep(t, 0.3, 2.1) * pool.kinds[i]);
    if (alpha < 0.02) continue;
    particles.push({
      position: p,
      radius: pool.sizes[i] * 0.65,
      alpha,
      kind: pool.kinds[i] ? 'shedding' : 'contact',
    });
  }
  return particles;
}
