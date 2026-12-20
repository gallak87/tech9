export const orbitalAudio = { environment: createOrbitalAudio };

// Build each transient once. The latch carries two short, inharmonic steel
// resonances. Filtered pressure rather than a high air hiss follows the jaws.
function buildVoices(context) {
  let seed = 1743;
  const rate = context.sampleRate;
  function buffer(duration, cutoff, signal) {
    const clip = context.createBuffer(1, Math.ceil(rate * duration), rate);
    const data = clip.getChannelData(0);
    const pole = 1 - Math.exp((-2 * Math.PI * cutoff) / rate);
    let a = 0,
      b = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / rate;
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      a += pole * (seed / 2147483648 - 1 - a);
      b += pole * (a - b);
      data[i] = Math.min(1, t * 160, (duration - t) * 32) * signal(t, b);
    }
    return clip;
  }
  const wave = (cycles) => Math.sin(2 * Math.PI * cycles);
  return {
    latch: buffer(
      0.82,
      660,
      (t, noise) =>
        (noise * 1.48 + wave(151 * t) * 0.13) * Math.exp(-25 * t) +
        wave(55 * t + 2.2 * (1 - Math.exp(-26 * t))) *
          0.29 *
          Math.exp(-6.2 * t),
    ),
    vent: buffer(
      1.72,
      242,
      (t, noise) =>
        (noise * 2.1 + wave(36 * t + 4.1 * (1 - Math.exp(-3 * t))) * 0.15) *
        Math.min(1, t / 0.16) *
        Math.exp(-2.2 * t),
    ),
    tow: buffer(1.24, 325, (t, noise) => {
      const beat =
        Math.exp(-12 * t) + 0.75 * Math.exp(-18 * Math.abs(t - 0.21));
      const field = wave(51 * t + 15 * t * t);
      return (
        (noise * 1.22 + field * (0.08 + 0.15 * beat)) *
        Math.min(1, t / 0.04) *
        (1 - t / 1.24) ** 1.5
      );
    }),
  };
}

export function createOrbitalAudio(context, bus) {
  const clips = buildVoices(context);
  const active = new Map();
  let disposed = false,
    lastCue = null,
    lastTow = -Infinity;
  function play(id, offset = 0, pan = 0, rate = 1) {
    const source = context.createBufferSource();
    const stereo = context.createStereoPanner();
    source.buffer = clips[id];
    source.playbackRate.value = rate;
    stereo.pan.value = pan;
    source.connect(stereo).connect(bus);
    function disconnect() {
      source.onended = null;
      active.delete(source);
      source.disconnect();
      stereo.disconnect();
    }
    source.onended = disconnect;
    active.set(source, disconnect);
    source.start(context.currentTime + offset);
  }
  function playCue(id, side = 0) {
    if (disposed || context.state !== 'running' || active.size >= 4)
      return false;
    if (id === 'release') {
      play('latch', 0, -0.46);
      play('latch', 0.18, 0.46, 0.82);
      play('vent', 0.21);
    } else if (Object.hasOwn(clips, id)) play(id, 0, -side * 0.36);
    else return false;
    lastCue = id;
    return true;
  }
  function stop() {
    for (const [source, disconnect] of active) {
      source.stop();
      disconnect();
    }
    lastCue = null;
    lastTow = -Infinity;
  }
  return {
    trigger({ type, payload }) {
      if (type === 'orbital-release') return playCue('release');
      if (
        type !== 'orbital-tow' ||
        !payload?.active ||
        context.currentTime - lastTow < 0.55
      )
        return false;
      const fired = playCue('tow', payload.side);
      if (fired) lastTow = context.currentTime;
      return fired;
    },
    audition(id) {
      stop();
      return playCue(id);
    },
    getPresentation: () => ({ activeVoices: active.size, lastCue }),
    stop,
    dispose() {
      disposed = true;
      stop();
    },
  };
}
