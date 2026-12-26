// Bronze modes come in slightly split pairs. Excite the high modes with
// the wooden striker, leaving the slower beating fundamental in the valley.
const pitch = { ichi: 1, ni: 2 ** (3 / 12), san: 2 ** (7 / 12) };
const tau = Math.PI * 2;
const { sin, exp } = Math;
function voices(context) {
  const rate = Math.min(context.sampleRate, 24000);
  function sound(seconds, sample, echo) {
    const count = Math.round(rate * seconds);
    const buffer = context.createBuffer(1, count, rate);
    const data = buffer.getChannelData(0);
    const delay = Math.round(rate * echo);
    for (let i = 0; i < count; i++) {
      const t = i / rate;
      const reflection = i < delay ? 0 : data[i - delay] * 0.19;
      data[i] =
        (sample(t) + reflection) * Math.min(1, t * 650, (seconds - t) * 12);
    }
    return buffer;
  }
  const bell = sound(
    3.9,
    (t) => {
      const w = tau * 146.832 * t;
      const hum = (sin(w) + 0.63 * sin(w * 1.004)) * 0.125 * exp(-1.14 * t);
      const body =
        (sin(w * 2.035) + 0.47 * sin(w * 2.049)) * 0.083 * exp(-1.91 * t);
      const crown =
        (0.057 * sin(w * 2.91) +
          0.044 * sin(w * 4.23) +
          0.031 * sin(w * 5.41)) *
        exp(-4.4 * t);
      const mallet =
        (0.188 * sin(w * 0.61 + 0.24 * sin(w * 7)) + 0.046 * sin(w * 8.92)) *
        exp(-38 * t);
      return mallet + (1 - exp(-156 * t)) * (hum + body + crown);
    },
    0.206,
  );
  const capture = sound(
    0.64,
    (t) => {
      const p = tau * (588 * t + 19 * (1 - exp(-23 * t)));
      return (
        exp(-9 * t) *
          (0.119 * sin(p) + 0.049 * sin(1.5 * p) + 0.055 * sin(0.25 * p)) +
        0.071 * sin(tau * 880 * t) * exp(-6 * t) * (1 - exp(-24 * t))
      );
    },
    0.097,
  );
  const accent = sound(
    1.06,
    (t) => {
      const p = tau * 440 * t;
      return (
        (0.084 * sin(p) + 0.065 * sin(p * 1.3333) + 0.034 * sin(p * 2.667)) *
        exp(-4 * t) *
        (1 - exp(-66 * t))
      );
    },
    0.132,
  );
  return { bell, capture, accent };
}

export function createMomijiAudio(context, bus) {
  const buffers = voices(context);
  const active = new Map();
  let disposed = false,
    lastCue = null;
  function play(id, pan, rate, gain, delay = 0) {
    if (active.size >= 12) return;
    const source = context.createBufferSource(),
      stereo = context.createStereoPanner();
    const level = context.createGain();
    source.buffer = buffers[id];
    source.playbackRate.value = rate;
    level.gain.value = gain;
    stereo.pan.value = pan;
    source.connect(level).connect(stereo).connect(bus);
    const release = () => {
      source.onended = null;
      source.disconnect();
      level.disconnect();
      stereo.disconnect();
      active.delete(source);
    };
    source.onended = release;
    active.set(source, release);
    source.start(context.currentTime + delay);
  }
  function stop() {
    for (const [source, release] of active) {
      source.stop();
      release();
    }
    lastCue = null;
  }
  function strike(id, pan, timed, delay = 0) {
    play('bell', pan, pitch[id], timed ? 0.84 : 0.55, delay);
    if (timed) play('accent', -pan * 0.61, pitch[id], 0.67, delay + 0.062);
    lastCue = id;
  }
  return {
    trigger({ type, payload }) {
      if (
        disposed ||
        context.state !== 'running' ||
        !Object.hasOwn(pitch, payload?.id)
      )
        return false;
      const pan = -payload.side * 0.52;
      if (type === 'momiji-capture') {
        play('capture', pan, pitch[payload.id], 0.85);
        lastCue = 'capture';
      } else if (type === 'momiji-release')
        strike(payload.id, pan, payload.timed);
      else return false;
      return true;
    },
    audition(id) {
      if (disposed) return false;
      stop();
      if (id === 'sequence') {
        for (const [i, name] of Object.keys(pitch).entries()) {
          const pan = i === 1 ? -0.52 : 0.52;
          play('capture', pan, pitch[name], 0.85, i * 1.68);
          strike(name, pan, true, i * 1.68 + 0.84);
        }
      } else if (Object.hasOwn(pitch, id))
        strike(id, id === 'ni' ? -0.52 : 0.52, false);
      else if (id === 'capture' || id === 'accent') play(id, 0, 1, 0.85);
      else return false;
      return true;
    },
    getPresentation: () => ({ activeVoices: active.size, lastCue }),
    update(frame) {
      if (frame.reset) stop();
    },
    stop,
    dispose() {
      disposed = true;
      stop();
    },
  };
}
