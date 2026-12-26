import { createCircuitAudio } from '../../audio/circuit.js';
import { smooth } from '../../audio/propulsion.js';
import { blackstartClips } from './sound-bank.js';
import { POWER, physicalDistance } from './stations.js';
import {
  trainOffset,
  ferryOffset,
  FERRY_STATION,
} from './environment/landmarks-motion.js';

export const nightweirAudio = (getTrack) => ({
  environment(context, bus, { fetchAudio } = {}) {
    const track = getTrack();
    return createCircuitAudio(context, bus, {
      track,
      createWorld: createNightweirAudio,
      fetchAudio,
      samples: {},
      flybys: track.jumps.map((jump) => jump.takeoff - 36),
    });
  },
});

const gain = {
  breaker: 0.42,
  rotor: 0.34,
  water: 0.4,
  wheels: 0.51,
  horn: 0.37,
};
const trainLead = 330;
const crossingSpeed = trainLead / 1.4;

export function createNightweirAudio(context, bus, { track } = {}) {
  const clips = blackstartClips(context);
  const active = new Set();
  const station = track?.sample(POWER.station).position;
  const quay = track?.sample(FERRY_STATION).position;
  let previous,
    disposed = false,
    lastCue = null,
    triggerCount = 0;

  function play(id, pan = 0, scale = 1, delay = 0, rate = 1) {
    if (active.size >= 5) return false;
    const source = context.createBufferSource();
    const level = context.createGain();
    const stereo = context.createStereoPanner();
    const start = context.currentTime + delay;
    source.buffer = clips[id];
    source.playbackRate.value = rate;
    level.gain.value = gain[id] * scale;
    stereo.pan.setValueAtTime(pan, start);
    source.connect(level).connect(stereo).connect(bus);
    const voice = { source, id, pan: stereo.pan, release };
    function release() {
      source.onended = null;
      active.delete(voice);
      source.disconnect();
      level.disconnect();
      stereo.disconnect();
    }
    active.add(voice);
    source.onended = release;
    source.start(start);
    lastCue = id;
    triggerCount++;
    return true;
  }

  function stop() {
    for (const voice of active) {
      voice.source.stop();
      voice.release();
    }
    previous = undefined;
    lastCue = null;
  }

  function startPlant(scale) {
    play('breaker', -0.38, scale);
    play('water', 0.26, scale, 0.19);
    return play('rotor', 0.34, scale, 0.36);
  }

  function update({ state, mode, ship, camera, settings, reset, cockpit }) {
    if (disposed || context.state !== 'running' || mode !== 'racing')
      return stop();
    if (reset) stop();
    const position = ship.group.position;
    const { speed, time } = state;
    // Both harbor cues can fall inside the same long jump. The city and
    // the sound mix follow the hull while race distance stays at the lip.
    const here = physicalDistance(track, state.distance, position);
    const last = previous;
    if (last) {
      const dt = time - last.time;
      const ds = here - last.here;
      if (dt === 0 && ds === 0) return;
      if (
        dt <= 0 ||
        dt > 0.25 ||
        Math.abs(ds) > 5 + 2 * dt * Math.max(speed, last.speed)
      )
        stop();
    }
    // A small reversal at touchdown cannot throw the same switch twice.
    const from = previous?.furthest ?? here;
    previous = { time, here, speed, furthest: Math.max(here, from) };
    const crossed = (s) => from < s && here >= s;
    const level = cockpit ? 0.74 : 1;
    if (crossed(POWER.first)) startPlant(level);
    if (crossed(POWER.train)) {
      play('breaker', 0.42, level * 0.76);
      play('wheels', 0.3, level * 0.36, 0.26, 0.78);
    }
    if (crossed(POWER.station - trainLead)) {
      const rate = Math.max(0.72, Math.min(1.32, speed / crossingSpeed));
      play('wheels', 0.24, level, 0, rate);
    }
    if (crossed(POWER.station)) play('breaker', -0.46, level * 0.76);
    if (crossed(POWER.works)) startPlant(level * 0.87);
    if (crossed(POWER.turbine)) {
      play('water', -0.34, level);
      play('rotor', -0.25, level, 0, 1.08);
    }
    if (crossed(POWER.locks)) {
      play('breaker', 0.39, level);
      play('water', 0.33, level, 0.23, 0.88);
    }
    if (crossed(POWER.harbor)) {
      play('breaker', -0.54, level * 0.74);
      play('breaker', 0.5, level * 0.61, 0.51, 0.86);
    }
    if (crossed(POWER.ferry)) play('horn', 0.28, level);

    // Project the moving railcars and ferry onto the listener's right
    // axis, including lateral offsets and the camera pitch in flight.
    for (const voice of active) {
      const rail = voice.id === 'wheels';
      if (!rail && voice.id !== 'horn') continue;
      const reduced = settings?.reducedMotion;
      const origin = rail ? station : quay;
      // The carriage two cars aft of centre crosses the vault as the
      // driver goes beneath it. The leading cars have already passed.
      const offset = rail
        ? trainOffset(here, reduced) - 72
        : ferryOffset(here, reduced);
      const dx = origin.x + offset - position.x;
      const dy = (rail ? origin.y + 44 : 0) - position.y;
      const dz = origin.z - position.z;
      const right = camera.matrixWorld.elements;
      const pan =
        (0.79 * (right[0] * dx + right[1] * dy + right[2] * dz)) /
        Math.max(1, Math.hypot(dx, dy, dz));
      smooth(voice.pan, pan, context.currentTime);
    }
  }

  return {
    update,
    trigger: () => false,
    audition(id) {
      if (disposed || context.state !== 'running') return false;
      stop();
      if (id === 'blackstart') return startPlant(1);
      if (id === 'station') {
        play('wheels', 0.35);
        for (const { pan } of active)
          pan.linearRampToValueAtTime(-0.6, context.currentTime + 1.65);
        return play('breaker', -0.46, 0.76, trainLead / crossingSpeed);
      }
      return Object.hasOwn(clips, id) && play(id);
    },
    getPresentation: () => ({
      activeVoices: active.size,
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
