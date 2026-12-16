import { MathUtils, Vector3 } from 'three';
import { roulettePose } from '../roulette.js';

const { clamp, smoothstep } = MathUtils;
const dropHeights = [141, 197, 161, 138, 99];
// Standalone picker auditions do not load the track or its meshes.
const previewCourse = { length: 9080, landmarks: { roulette: 0 } };
const previewWheel = { center: new Vector3(), radius: 114 };

export function createStage(track, loop, strike) {
  const runways = track?.jumps.map((jump) => {
    const lip = track.sample(jump.takeoff).position;
    const landing = track.sample(jump.landingStart).position;
    // In fountains.js the basin starts 88 m behind the lip, ends 310 m
    // beyond the landing, and its jet ranks sit 87 m inside each end.
    return {
      id: jump.id,
      lip,
      direction: Math.sign(landing.x - lip.x),
      length: jump.gap + 224,
    };
  });
  const listener = new Vector3(),
    right = new Vector3(),
    delta = new Vector3();
  let lastTime, lastPocket;
  function field(x, y, z, near, far) {
    delta.set(x, y, z).sub(listener);
    const d = delta.length();
    return {
      level: 1 - smoothstep(d, near, far),
      pan: (0.76 * delta.dot(right)) / Math.max(20, d),
    };
  }

  function roulette(wheel, time, at, pose, id) {
    const { center, radius } = wheel;
    const axle = field(center.x, center.y, center.z, radius + 23, radius + 170);
    if (id === 'roulette' || id === 'motor')
      loop(
        'motor',
        'motor',
        at,
        axle.level,
        axle.pan * 0.64,
        1,
        320 + 900 * axle.level,
      );

    const scale = radius / 114;
    const { angle, pocket } = pose;
    const { level, pan } = field(
      center.x + pose.x * scale,
      center.y + pose.y * scale,
      center.z + pose.z * scale,
      43,
      253,
    );
    if (id === 'roulette' || id === 'ball')
      loop(
        'ball',
        'ball',
        at,
        level,
        pan,
        0.97 + Math.sin(angle * 3) * 0.045,
        850 + 3900 * level,
      );
    if (
      (id === 'roulette' || id === 'clicks') &&
      level > 0.02 &&
      time > lastTime &&
      time - lastTime < 0.25 &&
      Math.abs(pocket - lastPocket) === 1
    ) {
      strike('clicks', at, pan, level, 1 + 0.058 * Math.sin(pocket * 19.7));
    }
    lastPocket = pocket;
    lastTime = time;
  }

  function parade(ground, time, at) {
    // A low, bright spray by the promenade and a second ring of the same
    // jets around the Horseshoe. The banked road can turn either way up.
    const x = clamp(listener.x, 25, 265);
    const fans = field(x, ground + 32, 436, 58, 212);
    const ring = field(1100, ground + 46, -500, 210, 352);
    const { level, pan } = fans.level > ring.level ? fans : ring;
    const phase =
      fans.level > ring.level
        ? ((x - 145) / 60) * 1.9
        : 3 * Math.atan2(listener.z + 500, listener.x - 1100);
    const pressure =
      0.84 +
      0.115 * Math.sin(0.98 * time - phase) +
      0.045 * Math.sin(1.67 * time - 2 * phase);
    loop(
      'fountain',
      'parade',
      at,
      0.19 * level * pressure,
      pan,
      1.1 + pressure * 0.1,
      1400 + level * 7600,
    );
  }

  function runway(ground, { id, lip, direction, length }, time, at) {
    const finale = id === 'chute';
    const x = clamp((listener.x - lip.x) * direction + 1, 0, length);
    const u = x / length;
    // Five pairs of much taller fans on the second drop. Their pressure
    // falls away in between, unlike the continuous wall beneath Crown Leap.
    const bank = clamp(2 + (u - 0.5) / 0.2075, 0, 4);
    const height = finale
      ? MathUtils.lerp(
          dropHeights[Math.floor(bank)],
          dropHeights[Math.ceil(bank)],
          bank % 1,
        )
      : 89 + 18 * Math.sin((x / 17) * 0.85) - 30 * u;
    const pulse = finale
      ? (0.71 + 0.29 * Math.cos(2 * Math.PI * bank)) *
        (0.92 + 0.08 * Math.sin(time * 0.53 - bank * 1.24))
      : 0.91 + 0.09 * Math.sin(time * 0.98 - (x / 17) * 0.37);
    for (const side of [-1, 1]) {
      const { level, pan } = field(
        lip.x + (x - 1) * direction,
        Math.min(listener.y, ground + height),
        lip.z + 60 * side,
        58,
        187,
      );
      const rate = (finale ? 0.76 : 1.01) + side * 0.023 + 0.09 * pulse;
      loop(
        'fountain',
        id + side,
        at,
        (finale ? 0.157 : 0.136) * pulse * level,
        pan,
        rate,
        900 + level * pulse * (finale ? 5200 : 7800),
        side > 0 ? 0.47 : 0,
      );
    }
  }

  return {
    reset() {
      lastTime = undefined;
    },
    update(frame, time, at) {
      // Road distance stops at takeoff, so hear both transfers in world space.
      listener.copy(frame.ship.group.position);
      right.set(1, 0, 0).applyQuaternion(frame.camera.quaternion);
      roulette(
        track.roulette,
        time,
        at,
        roulettePose(
          track,
          frame.state.distance,
          time,
          frame.settings.reducedMotion,
        ),
        'roulette',
      );
      parade(track.groundY, time, at);
      for (const strip of runways) runway(track.groundY, strip, time, at);
    },
    audition(id, start) {
      // Schedule a three-second pass through the same fields without
      // constructing a level or driving an artificial simulation clock.
      lastTime = undefined;
      const strip = {
        id,
        length: id === 'crown' ? 400 : 459,
        direction: 1,
        lip: new Vector3(),
      };
      for (let i = 0; i <= 84; i++) {
        const t = i / 30,
          u = i / 84,
          at = start + t;
        if (id === 'parade') {
          listener.set(510 * u - 110, 28, 368);
          right.set(0, 0, 1);
          parade(0, t, at);
        } else if (id === 'crown' || id === 'chute') {
          const y =
            60 + (id === 'crown' ? 106 : 172) * (1 - smoothstep(u, 0, 0.64));
          listener.set(
            strip.length * (1.24 * u - 0.12),
            y,
            10 * Math.sin(t * 3),
          );
          right.set(0, 0, 1);
          runway(0, strip, t, at);
        } else {
          const a = (u - 0.5) * 2.8 - 0.9;
          listener
            .set(Math.sin(a) * 136, 7, Math.cos(a) * 136)
            .add(previewWheel.center);
          right.set(Math.sin(a), 0, Math.cos(a));
          const distance = (a + Math.PI / 2) * 136;
          roulette(
            previewWheel,
            t,
            at,
            roulettePose(previewCourse, distance, t, false),
            id,
          );
        }
      }
    },
  };
}
