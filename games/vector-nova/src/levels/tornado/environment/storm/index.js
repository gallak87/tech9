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
    const d = T.MathUtils.clamp(distance, 0, track.length);
    const run = Math.max(0, lap - 1) * track.length + d;
    // The damage path advances across the central field on each lap. Stay
    // inside the storm wall and clear of the inverted gantry, even on restart.
    const progress = Math.min(1, run / (2 * track.length));
    const x = 930 + 250 * progress,
      z = 420 + 230 * progress;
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
