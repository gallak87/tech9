import { createCircuitAudio } from '../../audio/circuit.js';
import { smooth } from '../../audio/propulsion.js';
import { BELFRY, sampleTowerEvent } from './environment/atmosphere.js';
import { belfryFoot, crossingFrame } from './environment/crossing-frame.js';
import { SPILLWAY, spillOpening } from './spillway.js';
import { basilicaClips } from './sound-bank.js';

export const zephyrAudio = (getTrack) => ({
  environment(context, bus, { fetchAudio } = {}) {
    const track = getTrack();
    return createCircuitAudio(context, bus, {
      track,
      createWorld: createZephyrAudio,
      fetchAudio,
      samples: {},
      flybys: track.jumps.map((jump) => jump.takeoff - 32),
    });
  },
});

const gain = {
  tower: 0.42,
  split: 0.33,
  cistern: 0.4,
  vane: 0.35,
  veil: 0.48,
  hit: 0.56,
};
const unit = (x) => Math.min(1, Math.max(0, x));

export function createZephyrAudio(context, bus, { track } = {}) {
  const clips = basilicaClips(context);
  const voices = new Set();
  const foot = track && belfryFoot(track);
  const tower = foot?.clone();
  const choir = track && crossingFrame(track, 1);
  const middle = (SPILLWAY.inside + SPILLWAY.outside) / 2;
  const basins = track && [
    crossingFrame(track, 0).point(
      0,
      SPILLWAY.veilBottom,
      track.curtains[0].offset,
    ),
    choir.point(middle, SPILLWAY.bottom, track.curtains[1].offset),
  ];
  let disposed = false,
    previous,
    level = 1,
    triggerCount = 0,
    lastCue = null;

  function play(id, scale = 1, origin, delay = 0) {
    if (voices.size >= 6 || !(scale > 0)) return false;
    const source = context.createBufferSource();
    const amp = context.createGain();
    const stereo = context.createStereoPanner();
    source.buffer = clips[id];
    amp.gain.value = gain[id] * level * scale;
    source.connect(amp).connect(stereo).connect(bus);
    const voice = { source, pan: stereo.pan, origin, release };
    function release() {
      source.onended = null;
      voices.delete(voice);
      source.disconnect();
      amp.disconnect();
      stereo.disconnect();
    }
    source.onended = release;
    voices.add(voice);
    source.start(context.currentTime + delay);
    triggerCount++;
    lastCue = id;
    return true;
  }

  function stop() {
    for (const voice of voices) {
      voice.source.stop();
      voice.release();
    }
    previous = undefined;
    lastCue = null;
    level = 1;
  }

  function trigger({ type, payload }) {
    if (disposed || context.state !== 'running') return false;
    if (type === 'zephyr-belfry') return play('tower', 1, tower);
    if (type !== 'zephyr-crossing') return false;
    // Contact is reported from the swept hull, including a partial wingtip
    // strike. The open slot and outer arch hear only the water far below.
    const veil = payload.id === 'falls-curtain';
    const start = track.zephyrPresentation?.towerStart;
    const rumble =
      (!veil || start == null || payload.time - start > BELFRY.impact + 2) &&
      play('cistern', 0.42, basins[veil ? 0 : 1]);
    return play(veil ? 'veil' : 'hit', unit(payload.exposure)) || rumble;
  }

  function update({ state, mode, ship, camera, cockpit, reset }) {
    if (disposed || context.state !== 'running' || mode !== 'racing')
      return stop();
    const { time, distance } = state;
    if (reset || time < previous?.time || time - previous?.time > 0.25) stop();
    level = cockpit ? 0.74 : 1;
    const start = track.zephyrPresentation?.towerStart;
    const x = spillOpening(time, SPILLWAY.height);
    const vane = Math.round((x - middle) / SPILLWAY.vanePitch);
    const last = previous;
    previous = { time, start, vane };
    if (last && time > last.time) {
      // Compare simulation epochs instead of queuing delayed impacts. Neither
      // pause nor seeking past the collapse can deliver its transients late.
      if (start != null && start === last.start) {
        const crossed = (age) => last.time < start + age && time >= start + age;
        if (crossed(BELFRY.split)) play('split', 1, tower);
        if (crossed(BELFRY.impact)) play('cistern', 1, tower);
      }
      // Progress freezes at release, so only use it to select the approach.
      // Follow the actual ship past the vanes, even with airborne boost.
      const ahead = track.jumps[1].takeoff - (distance % track.length);
      if (vane !== last.vane && ahead >= 0 && ahead <= 600) {
        const gate = choir.point(x, SPILLWAY.height, track.curtains[1].offset);
        const offset = gate.clone().sub(ship.group.position);
        if (offset.dot(choir.tangent) > 0)
          play('vane', 0.5 + 0.5 * unit(1 - offset.length() / 700), gate);
      }
    }

    if (start != null && voices.size)
      tower.y = foot.y - sampleTowerEvent(time - start).drop;
    const right = camera.matrixWorld.elements;
    for (const { origin, pan } of voices) {
      if (!origin) continue;
      const { x, y, z } = ship.group.position;
      const dx = origin.x - x,
        dy = origin.y - y,
        dz = origin.z - z;
      const side = dx * right[0] + dy * right[1] + dz * right[2];
      smooth(
        pan,
        (0.8 * side) / Math.max(1, Math.hypot(dx, dy, dz)),
        context.currentTime,
      );
    }
  }

  return {
    update,
    trigger,
    audition(id) {
      if (disposed || context.state !== 'running') return false;
      stop();
      if (id === 'belfry') {
        play('tower');
        play('split', 1, null, BELFRY.split);
        return play('cistern', 1, null, BELFRY.impact);
      }
      if (id === 'spillway') {
        play('vane');
        play('vane', 1, null, 1);
        play('cistern', 0.42, null, 2);
        return play('hit', 1, null, 2);
      }
      return Object.hasOwn(clips, id) && play(id);
    },
    getPresentation: () => ({
      activeVoices: voices.size,
      lastCue,
      triggerCount,
    }),
    stop,
    dispose() {
      disposed = true;
      stop();
    },
  };
}
