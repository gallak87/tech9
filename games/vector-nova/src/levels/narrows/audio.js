import { MathUtils } from 'three';
import { createCircuitAudio } from '../../audio/circuit.js';
import { smooth } from '../../audio/propulsion.js';
import { trains } from './trains.js';
import { panelCue, panelLead } from './panels.js';

export const narrowsSamples = {
  approach: new URL(
    '../../../assets/audio/sfx/circuits/narrows-panel.wav',
    import.meta.url,
  ).href,
  transfer: new URL(
    '../../../assets/audio/sfx/circuits/narrows-transfer.wav',
    import.meta.url,
  ).href,
  lock: new URL(
    '../../../assets/audio/sfx/circuits/narrows-lock.wav',
    import.meta.url,
  ).href,
  draft: new URL(
    '../../../assets/audio/sfx/circuits/narrows-draft.wav',
    import.meta.url,
  ).href,
};

// A short pass through the wake for Sounds. In a race the ship's actual
// overlap drives the same loop continuously, including after a replay seek.
const draftSeconds = 1.36;
const curveSteps = Math.round(200 * draftSeconds);
const draftCurve = Float32Array.from({ length: curveSteps + 1 }, (_, i) => {
  const t = (i / curveSteps) * draftSeconds;
  const { smoothstep } = MathUtils;
  const dip = smoothstep(t, 0.59, 0.77) * (1 - smoothstep(t, 0.78, 0.94));
  return (
    smoothstep(t, 0, 0.145) *
    (1 - smoothstep(t, 1.12, draftSeconds)) *
    (1 - 0.38 * dip)
  );
});

export function narrowsAudio(context, bus, { track, fetchAudio }) {
  const m = track.landmarks;
  return createCircuitAudio(context, bus, {
    track,
    fetchAudio,
    createWorld: createNarrowsAudio,
    samples: narrowsSamples,
    flybys: [m.arcade, m.train, m.spiral],
  });
}

function voices(context) {
  const rate = Math.min(context.sampleRate, 24000);
  const { sin, exp, PI } = Math;
  const tau = PI * 2;
  let seed = 2951547145;
  function sound(seconds, sample) {
    const buffer = context.createBuffer(1, Math.round(seconds * rate), rate);
    const data = buffer.getChannelData(0);
    let low = 0,
      high = 0;
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1;
      low += (noise - low) * (1200 / rate);
      high += (noise - high) * (7400 / rate);
      const t = i / rate;
      data[i] =
        Math.min(1, t * 450, (seconds - t) * 22) * sample(t, high - low);
    }
    return buffer;
  }
  return {
    shock: sound(0.47, (t, air) => {
      const crackle = Math.max(0, sin(t * 340) * sin(t * 149));
      const drop = tau * (48 * t + 5.7 * (1 - exp(-32 * t)));
      return (
        (0.23 * air + 0.14 * sin(drop)) * exp(-9 * t) +
        crackle * air * 0.19 * exp(-3 * t)
      );
    }),
    // Paired axle joints, traction motor and air wash. Join on a quiet
    // patch between bogies so the short loop stays continuous.
    rail: sound(2, (t, air) => {
      const phase = tau * 81 * t;
      const joint = (t + 0.08) % 0.25;
      const clack = exp(-56 * joint) + exp(-56 * ((joint + 0.18) % 0.25));
      return (
        0.041 * sin(phase) +
        0.024 * sin(phase * 6 + 0.14 * sin(phase)) +
        0.012 * sin(phase * 9) +
        0.12 * air +
        clack * (0.13 * air + 0.066 * sin(phase * 2))
      );
    }),
  };
}

export function createNarrowsAudio(context, bus, { track, sample }) {
  const clips = voices(context);
  const active = new Map();
  let disposed = false,
    previousTime,
    previousDistance,
    rail,
    draft,
    quietSince,
    lastCue = null;
  function play(id, delay = 0, loop = false) {
    const key = id === 'rise' || id === 'fall' ? 'transfer' : id;
    const buffer = Object.hasOwn(clips, key) ? clips[key] : sample(key);
    if (!buffer || active.size >= 8) return;
    const source = context.createBufferSource();
    const level = context.createGain();
    const stereo = context.createStereoPanner();
    source.buffer = buffer;
    source.loop = loop;
    level.gain.value = loop ? 0 : 1;
    source.connect(level).connect(stereo).connect(bus);
    function release() {
      source.onended = null;
      source.disconnect();
      level.disconnect();
      stereo.disconnect();
      active.delete(source);
    }
    source.onended = release;
    active.set(source, release);
    const when = context.currentTime + delay;
    if (id === 'draft' && !loop)
      level.gain.setValueCurveAtTime(draftCurve, when, draftSeconds);
    source.start(when);
    if (!loop) lastCue = id;
    return { source, gain: level.gain, pan: stereo.pan };
  }
  function stop() {
    for (const [source, release] of active) {
      source.stop();
      release();
    }
    previousTime = previousDistance = rail = draft = quietSince = undefined;
    lastCue = null;
  }
  function followDraft(frame) {
    const { polarity, mode } = frame.motion ?? {};
    const strength =
      mode === 'magnetic' && polarity?.upper && !polarity.shift
        ? (polarity.draft ?? 0)
        : 0;
    const now = context.currentTime;
    if (strength > 0) {
      quietSince = undefined;
      if (!draft) {
        draft = play('draft', 0, true);
        if (draft) lastCue = 'draft';
      }
      if (draft) smooth(draft.gain, strength, now, 0.045);
    } else if (draft) {
      // A brief exit can reopen this same voice without stacking attacks.
      if (quietSince === undefined) {
        quietSince = now;
        smooth(draft.gain, 0, now, 0.035);
      } else if (now - quietSince > 0.25) {
        draft.source.stop();
        draft = undefined;
      }
    }
  }
  function train(frame) {
    const cars = trains.get(track);
    const p = frame.ship.group.position;
    let near = 335,
      closest;
    if (cars && !frame.settings.reducedMotion)
      for (const car of cars) {
        const range = car.distanceTo(p);
        if (range < near) {
          near = range;
          closest = car;
        }
      }
    if (!closest && !rail) return;
    rail ??= play('rail', 0, true);
    if (!rail) return;
    const now = context.currentTime;
    smooth(rail.gain, 1 - MathUtils.smoothstep(near, 36, 335), now, 0.075);
    if (closest) {
      // Camera right rolls with the player in a polarity change.
      const right = frame.camera.matrixWorld.elements;
      const dot =
        (closest.x - p.x) * right[0] +
        (closest.y - p.y) * right[1] +
        (closest.z - p.z) * right[2];
      smooth(rail.pan, (0.85 * dot) / Math.max(1, near), now, 0.055);
    }
  }
  return {
    update(frame) {
      if (disposed) return;
      if (frame.mode !== 'racing' || context.state !== 'running') return stop();
      if (frame.reset) stop();
      const { distance, speed, time } = frame.state;
      const dt = time - previousTime,
        delta = distance - previousDistance;
      if (dt > 0 && dt < 0.25 && delta > 0 && delta < speed * dt * 1.6 + 4) {
        const cue = panelCue(track, frame);
        if (cue && cue.ahead + delta > panelLead) play('approach');
      }
      previousTime = time;
      previousDistance = distance;
      train(frame);
      followDraft(frame);
    },
    trigger({ type, payload }) {
      if (
        disposed ||
        context.state !== 'running' ||
        typeof payload?.upper !== 'boolean'
      )
        return false;
      if (type === 'polarity-launch')
        return !!play(payload.upper ? 'rise' : 'fall');
      if (type === 'polarity-land') return !!play('lock');
      if (type === 'narrows-arc') return !!play('shock');
      return false;
    },
    audition(id) {
      if (disposed) return false;
      stop();
      if (id === 'sequence') {
        if (!Object.keys(narrowsSamples).every(sample)) return false;
        play('approach', 0.16);
        play('rise', 1.13);
        play('lock', 1.87);
        play('draft', 2.16);
        return true;
      }
      return !!play(id);
    },
    stop,
    getPresentation: () => ({ lastCue, activeVoices: active.size }),
    dispose() {
      disposed = true;
      stop();
    },
  };
}
