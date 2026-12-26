import { MathUtils } from 'three';
import {
  createStormPhase,
  damageStation,
  freightPositions,
  lightningStations,
  storms,
} from './environment/signals.js';
import { hazardZones, sampleVortex } from './hazards.js';
import { createPrairieVoices } from './audio/voices.js';

export const tornadoSamples = {
  funnel: new URL(
    '../../../assets/audio/sfx/circuits/funnel.wav',
    import.meta.url,
  ).href,
  diesel: new URL(
    '../../../assets/audio/sfx/circuits/diesel.wav',
    import.meta.url,
  ).href,
  roof: new URL('../../../assets/audio/sfx/circuits/roof.wav', import.meta.url)
    .href,
  pole: new URL('../../../assets/audio/sfx/circuits/pole.wav', import.meta.url)
    .href,
};

const { clamp, smoothstep } = MathUtils;
const proximity = (distance, near, far) => 1 - smoothstep(distance, near, far);

export function createTornadoAudio(context, bus, { track, sample }) {
  const voices = createPrairieVoices(context, bus, sample);
  const phase = track && createStormPhase(track);
  const flashes = track && lightningStations(track);
  const zones = track && hazardZones(track);
  let disposed = false,
    previousRun,
    previousTime,
    previousEngine;
  let crosswind = false,
    warning = false,
    tornado = 0,
    train = 0;
  let lastCue = null,
    triggerCount = 0;

  function strike(id, ...args) {
    if (!voices.strike(id, ...args)) return;
    lastCue = id;
    triggerCount++;
  }

  function wind(state, distance) {
    // Positive acceleration pushes the ship left. Lead the physical gust
    // from the right, starting at the same 115 m marker as the windsock.
    const force = track.windAt(state.distance, state.time);
    const gust = track.gusts.find(
      (g) => distance >= g.warning && distance < g.start,
    );
    crosswind = !!force;
    warning = !!gust;
    const lead = gust
      ? (distance - gust.warning) / (gust.start - gust.warning)
      : 0;
    voices.follow(
      'warning',
      warning ? 0.28 + 0.72 * lead : 0,
      gust ? 0.74 * Math.sign(gust.peak) : 0,
      1,
      630 + 1080 * lead,
    );
    voices.follow('gust', Math.abs(force) / 29, 0.55 * Math.sign(force));
  }

  function freight(frame, p, pan, crossed) {
    // These are the nearest cars submitted by the renderer, including the
    // distance the train travelled before green. Never restart a rail clock.
    const cars = freightPositions.get(track);
    if (!cars) return;
    const { engine, wagon } = cars;
    const head = engine.distanceTo(p);
    const rail = wagon.distanceTo(p);
    const elapsed = frame.time - previousTime;
    const closing =
      previousEngine !== undefined && elapsed > 0 && elapsed < 0.3
        ? clamp((previousEngine - head) / elapsed, -180, 180)
        : 0;
    const pitch = 1 + closing / 1250;
    const diesel = proximity(head, 120, 1340);
    const wheels = proximity(rail, 55, 375);
    const moving = !frame.settings.reducedMotion;
    train = Math.max(diesel, moving ? wheels : 0);
    voices.follow('diesel', diesel, pan(engine), pitch);
    voices.follow(
      'clatter',
      moving ? wheels : 0,
      pan(wagon),
      1 + 0.33 * clamp(frame.state.speed / 160, 0, 1),
    );
    // Sound the train on the approach to each rail crossing. The engine
    // may be many wagons away even as the ship skims the roofs.
    if (
      moving &&
      (crossed(track.landmarks.boxcar - 155) ||
        crossed(track.landmarks.skyfall - 75)) &&
      rail < 340
    )
      strike('horn', pan(engine), 0.48 + 0.52 * diesel, 0, pitch);
    previousEngine = head;
  }

  function update(frame) {
    if (disposed) return;
    if (frame.mode !== 'racing' || context.state !== 'running') return stop();
    const { state, time } = frame;
    const total = Math.max(0, state.distance);
    const lap = Math.floor(total / track.length);
    const distance = total % track.length;
    const { run, x, z } = phase(frame, distance, lap + 1);
    const p = frame.ship.group.position;
    const right = frame.camera.matrixWorld.elements;
    function pan(point) {
      const dx = point.x - p.x,
        dz = point.z - p.z;
      return (
        (0.82 * (right[0] * dx + right[2] * dz)) /
        Math.max(1, Math.hypot(dx, dz))
      );
    }
    // A seek, recovery, pause or long gap must not play a backlog of events.
    function crossed(station) {
      const target = lap * track.length + station;
      return run - previousRun < 140 && previousRun < target && run >= target;
    }
    wind(state, distance);
    freight(frame, p, pan, crossed);

    // Follow the funnel across the field, even while race distance is held
    // at the takeoff lip. Its lower register is felt before the orbiting air.
    const range = Math.hypot(x - p.x, z - p.z);
    const side = pan({ x, z });
    const turn = Math.sin(3.36 * time + 0.63 * Math.sin(time * 1.4));
    tornado = proximity(range, 335, 770);
    voices.follow('pressure', tornado, side * 0.32, 0.89 + 0.16 * tornado);
    voices.follow(
      'funnel',
      tornado * tornado,
      side * 0.77,
      0.9 + 0.13 * tornado,
    );
    // Crossfade the farm's circling wind into the nearest roadside funnel.
    // A passing ship hears the pitch fall as it clears the spinning core.
    let swirl = proximity(range, 336, 626);
    let sweep = side * 0.56 + 0.43 * turn;
    let rate = 1 + 0.13 * turn;
    let cutoff = 930 + 340 * turn;
    for (const zone of zones) {
      const gap = zone.distance - distance;
      if (zone.kind !== 'vortex' || Math.abs(gap) > 120) continue;
      // Share one voice across the row. The columns on opposite sides
      // of an opening balance each other instead of snapping the pan.
      let total = 0;
      let panSum = 0;
      let nearest = Infinity;
      for (let i = 0; i < zone.count; i++) {
        const v = sampleVortex(zone, time, lap + 1, i);
        const offset = (state.lateral ?? 0) - v.lateral;
        const strength = 1 / (1 + (offset / v.core) ** 2);
        panSum += strength * clamp(offset / v.core, -1, 1);
        total += strength;
        nearest = Math.min(nearest, Math.abs(offset));
      }
      const weight = proximity(Math.hypot(gap, nearest), 5, 120);
      swirl = MathUtils.lerp(swirl, 1.4, weight);
      sweep = MathUtils.lerp(sweep, (0.85 * panSum) / total, weight);
      rate = MathUtils.lerp(
        rate,
        0.84 + 0.53 * smoothstep(gap, -20, 20),
        weight,
      );
      cutoff = MathUtils.lerp(cutoff, 1800, weight);
    }
    voices.follow('swirl', swirl, sweep, rate, cutoff);
    if (
      crossed(track.landmarks.highline + 258) ||
      crossed(track.landmarks.inversion - 750)
    )
      strike('debris', side, 0.82 * tornado, 0, lap ? 0.89 : 1.11);
    if (lap < 2 && crossed(damageStation(track)))
      strike(
        lap === 0 ? 'roof' : 'pole',
        side * 0.74,
        1,
        0,
        clamp(state.speed / 160, 0.88, 1.25),
      );

    if (!frame.settings.reducedMotion) {
      const thunder = (cloud, level, rate) =>
        strike('thunder', pan(storms[cloud]) * 0.56, level, 0.14, rate);
      if (crossed(flashes.freight)) thunder(1, 0.82, 1.08);
      if (crossed(flashes.silo)) thunder(1, 1, 0.96);
      if (crossed(flashes.highline)) thunder(2, 0.66, 0.99);
      if (crossed(flashes.ridge)) thunder(0, 0.76, 1.1);
      if (crossed(flashes.underpass)) thunder(2, 0.92, 0.95);
    }
    previousRun = run;
    previousTime = time;
  }

  function stop() {
    voices.stop();
    previousRun = previousTime = previousEngine = undefined;
    crosswind = warning = false;
    tornado = train = 0;
    lastCue = null;
  }

  return {
    update,
    trigger({ type, payload }) {
      if (disposed || !track || context.state !== 'running') return false;
      if (type === 'tornado-skim') {
        strike('skim', 0);
      } else if (type === 'tornado-core') {
        strike('debris', 0.85 * payload.spin, 0.9, 0, 1.25);
      } else if (type === 'tornado-debris') {
        const pitch =
          payload.kind === 'hay' ? 0.67 : payload.kind === 'roof' ? 1.2 : 0.9;
        strike('debris', -0.4, 1, 0, pitch);
      } else return false;
      return true;
    },
    audition: (id) => !disposed && voices.audition(id),
    stop,
    getPresentation: () => ({
      crosswind,
      warning,
      tornado,
      train,
      lastCue,
      triggerCount,
      activeVoices: voices.size,
    }),
    dispose() {
      if (disposed) return;
      disposed = true;
      stop();
      voices.dispose();
    },
  };
}
