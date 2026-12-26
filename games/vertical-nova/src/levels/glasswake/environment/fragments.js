import * as T from 'three';
import {
  cometVariation as random,
  createCometFragments,
} from '@worldkit/environment/comet';

const Y = new T.Vector3(0, 1, 0);

export function fragments(track, material, { trails = [] } = {}) {
  const route = [];
  for (let i = 0; i < track.length; i += 13)
    route.push(track.sample(i).position);
  const instances = [];
  const add = (position, batch, x, y, z, rotation, drift, phase, spin) => {
    instances.push({
      position,
      batch,
      scale: new T.Vector3(x, y, z),
      rotation,
      drift,
      phase,
      spin,
    });
  };

  const bounds = new T.Box3().setFromPoints(route),
    c = bounds.getCenter(new T.Vector3());
  // A handful of great tilted plates trailing streams of smaller flakes.
  for (let i = 0; i < 240; i++) {
    const s = i * 17 + 5517;
    const a = random(s) * 6.283,
      r = 1530 + random(s + 1) * 2400;
    const p = new T.Vector3(
      c.x + Math.cos(a) * r,
      c.y + random(s + 3) * 1950 - 610,
      c.z + Math.sin(a) * r,
    );
    const main = i % 10 === 0;
    const k = main ? 100 + 117 * random(s + 4) : 7 + 54 * random(s + 4) ** 2;
    const tilt = new T.Euler(random(s + 5), a - 1, random(s + 6) * 2.7 - 1);
    const phase = 6 * random(s + 7);
    add(
      p,
      i % 3,
      k,
      k * (0.2 + random(s + 8) * 0.53),
      k * 0.68,
      tilt,
      main ? 12 : 52,
      phase,
      main ? 0.008 : 0.06,
    );
    if (!main) continue;
    for (let n = 1; n <= 9; n++) {
      const t = s * 37 + n * 3;
      const size = k * (0.025 + 0.35 * random(t) ** 3);
      const q = new T.Vector3(
        0.77 + n * 0.24,
        (random(t + 1) - 0.5) * 0.21 * n,
        (random(t + 2) - 0.5) * 1.6,
      )
        .applyEuler(tilt)
        .multiplyScalar(k)
        .add(p);
      const angle = tilt.clone();
      angle.z += 0.16 * n;
      add(
        q,
        (n % 2) + 1,
        size,
        size * 0.45,
        size * 0.37,
        angle,
        12 + n * 3,
        phase,
        0.024 + n * 0.011,
      );
    }
  }

  for (const [j, jump] of track.jumps.entries()) {
    const f = track.sample(jump.takeoff);
    const a = f.tangent.clone().setY(0).normalize();
    const side = Y.clone().cross(a);
    const heading = Math.atan2(a.x, a.z);
    const place = (along, lateral, height) =>
      f.position
        .clone()
        .addScaledVector(a, along)
        .addScaledVector(side, lateral)
        .addScaledVector(Y, height);

    // Two halves drifting apart over the open side of Breakaway. Keep
    // their cut faces parallel and rake the spray away from the landing.
    if (j === 1) {
      const left = new T.Euler(0, heading, 0.48, 'YXZ');
      const right = new T.Euler(0, heading + Math.PI, -0.48, 'YXZ');
      add(place(504, 269, -125), 0, 94, 48, 79, left, 7, 2, 0);
      add(place(504, 399, -58), 0, 126, 60, 83, right, 7, 2, 0);
    } else {
      add(
        place(440, -302, -99),
        1,
        135,
        61,
        105,
        new T.Euler(-0.36, heading, -0.58, 'YXZ'),
        11,
        4,
        0.012,
      );
    }
    add(
      place(625, j ? -410 : 401, 100),
      2,
      159,
      64,
      95,
      new T.Euler(0.4, heading + 0.24, j ? -0.28 : 0.66, 'YXZ'),
      10,
      j,
      0.01,
    );

    for (let i = 0; i < 150; i++) {
      const s = (j * 200 + i) * 13;
      const plume = i < 76;
      const d = random(s + 2);
      const k = 1.5 + random(s + 3) ** 5 * (plume ? 24 : 45);
      const p = plume
        ? place(
            (j ? 486 : 420) - d * 294,
            (j ? 1 : -1) * (324 + (random(s + 4) - 0.5) * (50 + 230 * d)),
            -88 + 235 * d + (random(s + 5) - 0.5) * (91 + d * 106),
          )
        : place(
            220 + d * 650,
            (i % 2 ? -1 : 1) * (165 + random(s + 4) * 389 + k),
            random(s + 5) * 592 - 398,
          );
      const angle = new T.Euler(
        random(s + 6) - 0.5,
        heading + (plume ? 1.4 : random(s + 7) * 6),
        random(s + 8) * 1.5 + (plume ? 0.1 : -1),
        'YXZ',
      );
      add(
        p,
        plume ? 2 : i % 3,
        k,
        k * (0.19 + random(s + 9) * 0.41),
        k * (plume ? 0.34 : 0.68),
        angle,
        9 + 24 * d,
        plume ? 2 + d : random(s + 1) * 6,
        0.025 + 0.08 * d,
      );
    }
  }
  // Secondary break-offs on the open flanks. Each slab sheds a plume
  // of chips that fans out along the solar wind, away from the sun.
  for (const {
    s,
    side,
    offset = 320,
    height = 85,
    size = 82,
    count = 50,
  } of trails) {
    const f = track.sample(s);
    const root = f.position
      .clone()
      .addScaledVector(f.right, side * offset)
      .addScaledVector(Y, height);
    const heading = Math.atan2(f.tangent.x, f.tangent.z);
    const phase = random(s + 109) * 6;
    add(
      root,
      1 + Math.floor(2 * random(s + 111)),
      size,
      size * (0.35 + 0.37 * random(s + 112)),
      size * 0.78,
      new T.Euler(-0.37, heading, side * (0.32 + 0.6 * random(s)), 'YXZ'),
      8,
      phase,
      0.012 * side,
    );
    for (let i = 0; i < count; i++) {
      const seed = s * 71 + i * 9 + 31;
      const d = random(seed);
      const run = size * (0.91 + 4.4 * d);
      const spread = size * (0.65 + 2.25 * d);
      const p = new T.Vector3(
        -run,
        run * 0.085 + spread * (random(seed + 1) - 0.5),
        run * 0.21 + spread * (random(seed + 2) - 0.5),
      ).add(root);
      const k = size * (0.021 + 0.36 * random(seed + 3) ** 4 * (1 - d * 0.78));
      const tilt = new T.Euler(
        random(seed + 4) - 0.5,
        heading + random(seed + 5) * 1.6,
        random(seed + 6) * 1.85 - 0.9,
        'YXZ',
      );
      add(
        p,
        i % 3,
        k,
        k * 0.4,
        k * 0.61,
        tilt,
        8 + d * 17,
        phase + d,
        side * (0.03 + random(seed + 7) * 0.08),
      );
    }
  }

  return createCometFragments({
    name: 'Glasswake / orbiting fragments',
    material,
    instances,
    accept(position, radius) {
      const limit = (117 + radius) ** 2;
      return !route.some((p) => position.distanceToSquared(p) < limit);
    },
  });
}
