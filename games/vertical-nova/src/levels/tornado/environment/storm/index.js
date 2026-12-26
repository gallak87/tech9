import { createAmbientClock } from '../../../../presentation/ambient-clock.js';
import { createStormPhase } from '../signals.js';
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
  // A broad wedge past the freight line reappears across Skyfall. A thinner
  // rope on the far side catches the sunset through the Esses and Underpass.
  // Both use the parent cell's 3D field and stay in world space between views.
  function satellite(name, dx, dz, width, height, lean, offset) {
    const { mesh, uniforms } = createFunnel({ field, lean, width, height });
    mesh.name = 'Tornado Alley / ' + name;
    mesh.renderOrder = -2;
    group.add(mesh);
    return (x, z, seconds, low, camera) => {
      const px = x + dx;
      const pz = z + dz;
      mesh.position.set(px, heightAt(px, pz), pz);
      const range = camera ? camera.position.distanceTo(mesh.position) : 0;
      uniforms.opacity.value = 1 - T.MathUtils.smoothstep(range, 1850, 2320);
      mesh.visible = uniforms.opacity.value > 0;
      uniforms.seconds.value = offset + seconds / width;
      uniforms.budget.value = low ? 10 : 14;
    };
  }
  const east = satellite(
    'Freight wedge',
    990,
    1160,
    1.08,
    0.93,
    new T.Vector2(-0.24, 0.17),
    31,
  );
  const west = satellite(
    'Spillway rope',
    -1760,
    390,
    0.68,
    0.97,
    new T.Vector2(0.46, -0.23),
    73,
  );
  const weather = createWeather(group, track, random, uniforms);
  const damage = createDamage(group, track, heightAt, random);
  let disposed = false;
  const phase = createStormPhase(track);
  const clock = createAmbientClock();

  function update(frame = {}, now) {
    if (disposed) return;
    const {
      camera,
      distance = 0,
      lap = 1,
      reducedMotion = frame.settings?.reducedMotion ?? settings.reducedMotion,
      quality = frame.settings?.quality ?? settings.quality,
    } = frame;
    const low = quality === 'low';
    const { d, run, x, z } = phase(frame, distance, lap);
    // Carry the pre-green rotation into the race. Position and destruction
    // still follow race progress and never advance on the grid.
    const time = clock(frame, now);
    mesh.position.set(x, heightAt(x, z), z);
    uniforms.seconds.value = reducedMotion ? 0 : time;
    uniforms.budget.value = low ? 20 : 26;
    east(x, z, uniforms.seconds.value, low, camera);
    west(x, z, uniforms.seconds.value, low, camera);
    weather(d, reducedMotion, low);
    damage(mesh.position, run, uniforms.seconds.value, low, reducedMotion);
  }

  update();
  return {
    group,
    field,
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
