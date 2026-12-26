import { MathUtils } from 'three';
import { smooth } from '../../audio/propulsion.js';
import { lift, span, split, ferryX } from './bridges.js';
import { createHarbourSounds } from './harbour-sounds.js';

const { clamp, smoothstep } = MathUtils;
const loops = ['hydraulics', 'gallery'];

export function createCostaAudio(context, bus, { track }) {
  const sounds = createHarbourSounds(context);
  const active = new Set();
  const beds = new Map();
  let disposed = false,
    lastTime,
    lastDistance,
    lastCue = null;

  function play(id, gain, pan, rate = 1, delay = 0) {
    if (active.size >= 8) return;
    const source = context.createBufferSource();
    const level = context.createGain();
    const stereo = context.createStereoPanner();
    source.buffer = sounds[id];
    source.playbackRate.value = rate;
    source.loop = loops.includes(id);
    if (source.loop) source.loopStart = 0.064;
    level.gain.value = gain;
    stereo.pan.value = pan;
    source.connect(level).connect(stereo).connect(bus);
    const voice = { source, gain: level.gain, pan: stereo.pan, release };
    function release() {
      source.onended = null;
      source.disconnect();
      level.disconnect();
      stereo.disconnect();
      active.delete(voice);
    }
    source.onended = release;
    active.add(voice);
    source.start(context.currentTime + delay);
    if (!source.loop) lastCue = id;
    return voice;
  }

  function follow(id, gain, pan, rate) {
    const now = context.currentTime;
    let voice = beds.get(id);
    if (gain < 0.001) {
      if (voice) {
        smooth(voice.gain, 0, now, 0.035);
        voice.source.stop(now + 0.2);
        beds.delete(id);
      }
      return;
    }
    if (!voice) {
      voice = play(id, 0, pan, rate);
      if (!voice) return;
      beds.set(id, voice);
    }
    smooth(voice.gain, gain, now, 0.042);
    smooth(voice.pan, pan, now, 0.06);
    smooth(voice.source.playbackRate, rate, now, 0.072);
  }

  function stop() {
    for (const voice of active) {
      voice.source.stop();
      voice.release();
    }
    beds.clear();
    lastTime = lastDistance = undefined;
    lastCue = null;
  }

  function update({ mode, state, cockpit }) {
    if (disposed) return;
    if (mode !== 'racing' || context.state !== 'running') return stop();
    const { distance, time, lateral, speed } = state;
    const dt = time - lastTime;
    const ds = distance - lastDistance;
    if (dt < 0 || dt > 0.3 || Math.abs(ds) > speed * dt * 1.6 + 5) stop();
    const moving = lastTime !== undefined && dt > 0 && ds > 0;
    lastTime = time;
    lastDistance = distance;
    const here = distance % track.length;
    const jump = track.bridges.find(
      (j) => here > j.takeoff - 250 && here < j.landingStart + 48,
    );
    if (!jump) {
      for (const id of loops) follow(id, 0);
      return;
    }
    const d = here - jump.takeoff;
    const crossed = (station) => moving && d >= station && d - ds < station;
    const level = cockpit ? 0.66 : 1;
    const raised = lift(jump, time);
    const bypass = lateral >= split;
    const side = clamp((lateral + 6) / 24, -0.8, 0.8);

    // The leaf's motor peaks at the hinge. Both lanes can hear it, but
    // only the outer, covered quay gets the reflections of the gallery.
    const hinge = 1 - smoothstep(Math.abs(d + span), 14, 131);
    follow(
      'hydraulics',
      level * hinge * (0.44 + 0.31 * raised),
      side,
      0.83 + 0.39 * raised,
    );
    const coverage =
      smoothstep(d, -span, -span + 35) *
      (1 - smoothstep(here, jump.landingStart - 30, jump.landingStart + 14));
    const pace = clamp(speed / 155, 0, 1.48);
    follow(
      'gallery',
      bypass ? level * coverage * Math.min(1, pace) : 0,
      -0.18,
      0.48 + 0.52 * pace,
    );

    if (crossed(-span - 92)) play('bell', level * 0.58, side, 1);
    if (crossed(-span - 43)) play('bell', level * 0.78, side, 1.008);
    // The yacht at Porto has no liner horn. At Regina the ship crosses
    // from +X to -X, which is left to right looking down the straight.
    if (jump.id === 'regina' && crossed(-38)) {
      const x = ferryX(jump, 0, time);
      const audible =
        smoothstep(245 - x, 0, 94) * (1 - smoothstep(Math.abs(x), 150, 820));
      if (audible > 0.02)
        play(
          'horn',
          level * audible * 0.63,
          clamp((lateral - x) / 180, -0.78, 0.78),
        );
    }
  }

  function audition(id) {
    if (disposed || !Object.hasOwn(sounds, id)) return false;
    stop();
    if (id === 'bell') {
      play(id, 0.58, 0.25);
      play(id, 0.78, 0.25, 1.008, 0.32);
    } else if (id === 'horn') play(id, 0.63, -0.14);
    else {
      const now = context.currentTime;
      const voice = play(id, 0, 0);
      voice.gain.setValueAtTime(0, now);
      const peak = id === 'gallery' ? 1 : 0.75;
      voice.gain.linearRampToValueAtTime(peak, now + 0.42);
      voice.gain.setValueAtTime(peak, now + 1.24);
      voice.gain.linearRampToValueAtTime(0, now + 1.82);
      voice.source.playbackRate.linearRampToValueAtTime(1.2, now + 1.8);
      voice.source.stop(now + 1.83);
    }
    return true;
  }

  return {
    update,
    audition,
    trigger: () => false,
    getPresentation: () => ({
      activeVoices: active.size,
      activeLoops: [...beds.keys()],
      lastCue,
    }),
    stop,
    dispose() {
      disposed = true;
      stop();
    },
  };
}
