import { vents } from './vents.js';

const audibleVents = vents.filter(({ cue }) => cue !== undefined);

// Coupled hull pressure. The same low register and
// filtered stereo turbulence serve the race and the Sounds auditions.
export function createGlasswakeAudio(context, bus, { track } = {}) {
  const rate = context.sampleRate;
  let seed = 13683;
  function pressure(seconds, attack, cutoff, rumble) {
    const clip = context.createBuffer(2, Math.ceil(seconds * rate), rate);
    for (let channel = 0; channel < 2; channel++) {
      const data = clip.getChannelData(channel);
      let a = 0,
        b = 0,
        sub = 0,
        phase = 0;
      for (let i = 0; i < data.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const t = i / rate,
          u = t / seconds;
        const env = Math.min(1, t / attack) * (1 - u) ** 1.35;
        const k =
          (1 - Math.exp((-6.283 * cutoff) / rate)) *
          (0.95 - 0.39 * u + 0.05 * Math.sin(t * 16));
        a += k * (seed / 2147483648 - 1 - a);
        b += k * (a - b);
        sub += Math.min(1, 590 / rate) * (b - sub);
        phase += (6.283 * (43 + 42 * Math.exp(-5 * t))) / rate;
        data[i] =
          env *
          (1.34 * b + 2.55 * sub + rumble * Math.sin(phase) * Math.exp(-4 * t));
      }
    }
    return clip;
  }
  const clips = {
    surf: pressure(1.8, 0.065, 442, 0.31),
    vent: pressure(2.2, 0.21, 303, 0.16),
    drop: pressure(1.35, 0.069, 235, 0.32),
  };
  const active = new Map();
  let disposed = false,
    lastCue = null,
    lastDistance = null,
    triggerCount = 0;
  function play(id, side, offset = 0) {
    if (
      disposed ||
      context.state !== 'running' ||
      active.size >= 5 ||
      !clips[id]
    )
      return false;
    const source = context.createBufferSource(),
      pan = context.createStereoPanner(),
      gain = context.createGain();
    source.buffer = clips[id];
    gain.gain.value = id === 'surf' ? 0.52 : 0.41;
    // In the +Z-forward road frame a positive lateral offset is pilot left.
    pan.pan.value = -side * 0.46;
    source.connect(gain).connect(pan).connect(bus);
    const disconnect = () => {
      source.onended = null;
      active.delete(source);
      source.disconnect();
      gain.disconnect();
      pan.disconnect();
    };
    source.onended = disconnect;
    active.set(source, disconnect);
    source.start(context.currentTime + offset);
    triggerCount++;
    lastCue = id;
    return true;
  }
  function stop() {
    for (const [source, release] of active) {
      source.stop();
      release();
    }
    lastCue = null;
    lastDistance = null;
  }
  return {
    update({ state, mode, reset }) {
      if (reset) stop();
      if (!state || mode !== 'racing') return;
      const d = state.distance % (track?.length ?? Infinity);
      if (lastDistance !== null && d > lastDistance && d - lastDistance < 70) {
        for (const { cue, side } of audibleVents) {
          if (lastDistance < cue && d >= cue) play('vent', side);
        }
      }
      lastDistance = d;
    },
    trigger({ type, payload }) {
      if (
        type === 'glasswake-surf' &&
        payload?.active &&
        lastCue !== payload.id
      ) {
        const fired = play('surf', payload.side);
        if (fired) lastCue = payload.id;
        return fired;
      }
      if (type === 'glasswake-surf' && !payload?.active) lastCue = null;
      if (type === 'jump-launch' && ['scar', 'breakaway'].includes(payload?.id))
        return play('drop', 0);
      return false;
    },
    audition(id) {
      stop();
      if (id === 'sequence') {
        play('surf', 1);
        play('vent', -1, 1.5);
        return play('drop', 0, 2.65);
      }
      return play(id, 0);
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
