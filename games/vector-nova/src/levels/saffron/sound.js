import { createCircuitAudio } from '../../audio/circuit.js';
import { smooth } from '../../audio/propulsion.js';
import {
  grazerAge,
  sampleBurrower,
  GRAZER_TIMES,
  GRAZER_DIVE_END,
} from './grazer.js';
import { grazerTransect } from './environment/grazer-path.js';
import { getSandContacts, sandContact } from './track/sand.js';

export const saffronAudio = (getTrack) => ({
  environment: (context, bus, { fetchAudio }) =>
    createCircuitAudio(context, bus, {
      track: getTrack(),
      createWorld: createSaffronAudio,
      fetchAudio,
      samples: {},
      flybys: [340, 1290, 2050, 2730, 3510, 4860, 6480, 9500, 10760],
    }),
});

const unit = (x) => Math.max(0, Math.min(1, x));
// Two poles suppress the high edge of the granular friction. Individual
// grains drive a low hull resonance, with a slower pressure bed under the dune.
function bed(context, scrape) {
  const rate = Math.min(context.sampleRate, 22050);
  const n = Math.round(rate * 2.4),
    seam = Math.round(rate * 0.08);
  const buffer = context.createBuffer(1, n, rate);
  const data = buffer.getChannelData(0);
  let seed = scrape ? 7703 : 4901,
    a = 0,
    b = 0,
    sub = 0,
    grit = 0;
  const pole = 1 - Math.exp((-2 * Math.PI * (scrape ? 940 : 310)) / rate);
  for (let i = 0; i < n + seam; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const r = seed / 2147483648 - 1,
      t = i / rate;
    a += (r - a) * pole;
    b += (a - b) * pole;
    sub += (b - sub) * (360 / rate);
    grit = Math.max(grit * (1 - 130 / rate), r > 0.992 ? r : 0);
    const grain = Math.sin(490 * t + 1.8 * Math.sin(16 * t));
    const v = scrape
      ? (0.53 + 0.63 * grit) * b + sub * 1.24 + grit * grain * 0.09
      : 0.57 * b +
        sub * (2.5 + Math.sin(8 * t)) +
        0.09 * Math.sin(254 * t + 3 * Math.sin(5 * t));
    const j = i % n;
    if (i < n) data[i] = v;
    else data[j] = v + (data[j] - v) * (j / seam);
  }
  return buffer;
}

function weight(age) {
  const [rise, skim, dive, submerged] = GRAZER_TIMES;
  const pulse = (at, width) => Math.exp(-(((age - at) / width) ** 2));
  return (
    unit(age / 0.48) *
    unit((GRAZER_DIVE_END + 0.55 - age) / 1.7) *
    (0.22 +
      0.48 * pulse(rise + 0.45, 0.44) +
      0.26 * pulse(skim, 0.72) +
      0.38 * pulse(dive + 0.6, 0.68) +
      0.47 * pulse(submerged, 0.88))
  );
}

export function createSaffronAudio(context, bus, { track } = {}) {
  const path = track && grazerTransect(track);
  const scrape = bed(context, true),
    rumble = bed(context, false);
  const voices = new Map();
  let lastCue = null,
    triggerCount = 0,
    disposed = false;
  function voice(id, pan, loop) {
    const source = context.createBufferSource(),
      amp = context.createGain(),
      stereo = context.createStereoPanner();
    source.buffer = id === 'grazer' ? rumble : scrape;
    source.loop = loop;
    amp.gain.value = 0;
    stereo.pan.value = pan;
    source.connect(amp).connect(stereo).connect(bus);
    const release = () => {
      source.onended = null;
      source.disconnect();
      amp.disconnect();
      stereo.disconnect();
      voices.delete(id);
    };
    source.onended = release;
    const item = { source, gain: amp.gain, pan: stereo.pan, release };
    voices.set(id, item);
    source.start(context.currentTime, id === 'rivals' ? 0.78 : 0);
    lastCue = id;
    triggerCount++;
    return item;
  }
  function stop() {
    for (const item of voices.values()) {
      item.source.stop();
      item.release();
    }
    lastCue = null;
  }
  function mix(id, amount, pan, rate = 1) {
    const now = context.currentTime;
    const item = voices.get(id) ?? (amount > 0.001 && voice(id, pan, true));
    if (!item) return;
    if (amount <= 0.001) {
      if (item.end === undefined) {
        smooth(item.gain, 0, now, 0.01);
        item.end = now + 0.08;
      } else if (now >= item.end) {
        item.source.stop();
        item.release();
      }
      return;
    }
    item.end = undefined;
    smooth(item.gain, amount, now, id === 'grazer' ? 0.045 : 0.009);
    smooth(item.source.playbackRate, rate, now, 0.04);
    smooth(item.pan, pan, now);
  }
  return {
    update({ mode, state, motion, camera, reset }) {
      if (disposed || mode !== 'racing' || context.state !== 'running')
        return stop();
      if (reset) stop();
      const contact = sandContact(motion);
      const speed = unit(state.speed / 196);
      mix(
        'sand',
        contact * 0.44 * unit(state.speed / 20),
        0,
        0.7 + speed * 0.34,
      );
      let rivals = 0,
        side = 0;
      for (const other of getSandContacts(track)) {
        const dx = state.lateral - other.lateral;
        const d = Math.hypot(dx, state.distance - other.distance);
        const amount =
          other.sandExposure * unit(other.speed / 50) * unit(1 - d / 145) ** 2;
        rivals += amount;
        side += (amount * dx) / Math.max(1, d);
      }
      mix('rivals', unit(rivals) * 0.19, side / Math.max(0.01, rivals), 0.86);
      const age = grazerAge(
        (motion?.motion ?? motion)?.saffron?.grazer,
        state.time,
      );
      const event = sampleBurrower(age);
      let pan = 0;
      if (path && camera?.position && event.intensity) {
        const direction = path.start
          .clone()
          .addScaledVector(path.forward, event.traveling * path.length)
          .sub(camera.position)
          .normalize();
        const axis = camera.matrixWorld.elements;
        pan =
          0.85 *
          (axis[0] * direction.x +
            axis[1] * direction.y +
            axis[2] * direction.z);
      }
      mix('grazer', weight(age) * 0.72, pan, 0.84 + event.breach * 0.18);
    },
    trigger: () => false,
    audition(id) {
      if (disposed || !['sand', 'grazer'].includes(id)) return false;
      stop();
      const dune = id === 'grazer',
        now = context.currentTime,
        seconds = dune ? 8.55 : 1.6;
      const item = voice(id, dune ? 0.5 : 0, true);
      const curve = Float32Array.from({ length: 160 }, (_, i) => {
        const t = (seconds * i) / 159;
        return dune
          ? 0.72 * weight(t)
          : 0.44 * unit(t / 0.04) * unit((seconds - t) / 0.08);
      });
      item.gain.setValueCurveAtTime(curve, now, seconds);
      if (dune) item.pan.linearRampToValueAtTime(-0.36, now + seconds);
      item.source.stop(now + seconds);
      return true;
    },
    getPresentation: () => ({
      type: 'saffron',
      triggerCount,
      lastCue,
      activeVoices: voices.size,
      voices: [...voices.keys()],
    }),
    stop,
    dispose() {
      disposed = true;
      stop();
    },
  };
}
