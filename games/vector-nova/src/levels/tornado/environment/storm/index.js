import * as T from 'three';
import { createDamage } from './damage.js';
import { createFunnel } from './funnel.js';
import { createWeather } from './weather.js';

export function createStorm({ track, settings = {}, heightAt, shape = false }) {
  const group = new T.Group();
  group.name = 'Tornado Alley / supercell';
  group.userData.aoExclude = true;
  if (shape) return { group, update() {}, dispose() {} };

  let seed = 174763;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const { mesh, field, uniforms } = createFunnel();
  group.add(mesh);
  const weather = createWeather(group, track, random, uniforms);
  const damage = createDamage(group, track, heightAt, random);
  let disposed = false;
  const highline = track.jumps.find((j) => j.id === 'highline');
  const lip = track.sample(highline.takeoff);
  const bearing = lip.tangent.clone().setY(0).normalize();

  // Race progress stays at the lip until touchdown. Follow the rendered ship
  // across the gap so the lightning and torn roof keep moving during flight.
  function weatherStation(frame, distance) {
    const motion = frame.motion?.motion ?? frame.motion;
    const p = frame.ship?.group?.position;
    if (!p || motion?.flight?.id !== highline.id) return distance;
    const forward =
      (p.x - lip.position.x) * bearing.x + (p.z - lip.position.z) * bearing.z;
    const { takeoff, landingStart, landingEnd, gap } = highline;
    if (forward < gap)
      return T.MathUtils.lerp(
        takeoff,
        landingStart,
        Math.max(0, forward / gap),
      );
    return Math.min(landingEnd, landingStart + forward - gap);
  }

  function update(frame = {}) {
    if (disposed) return;
    const {
      time = 0,
      distance = 0,
      lap = 1,
      reducedMotion = frame.settings?.reducedMotion ?? settings.reducedMotion,
      quality = frame.settings?.quality ?? settings.quality,
    } = frame;
    const low = quality === 'low';
    const d = T.MathUtils.clamp(
      weatherStation(frame, distance),
      0,
      track.length,
    );
    const run = Math.max(0, lap - 1) * track.length + d;
    // Cross the field to the right of Highline. Keep the funnel in sight
    // from the launch on both laps and its debris outside the landing.
    const progress = Math.min(1, run / (2 * track.length));
    const x = 1430 + 100 * progress,
      z = 843 - 183 * progress;
    mesh.position.set(x, heightAt(x, z), z);
    uniforms.seconds.value = reducedMotion ? 0 : time;
    uniforms.budget.value = low ? 20 : 26;
    weather(d, reducedMotion, low);
    damage(mesh.position, run, uniforms.seconds.value, low, reducedMotion);
  }

  update();
  return {
    group,
    update,
    dispose() {
      if (disposed) return;
      disposed = true;
      field.dispose();
      const owned = new Set();
      group.traverse((o) => {
        if (o.geometry) owned.add(o.geometry);
        if (o.material) owned.add(o.material);
        if (o.isInstancedMesh) owned.add(o);
      });
      owned.forEach((o) => o.dispose());
      group.clear();
    },
  };
}
