// One filtered wind voice follows the same signed acceleration as the ship.
// The hiss starts upwind, with the strongest buffeting at peak pressure.
export function createWindAudio(context, bus, windAt) {
  const n = Math.ceil(context.sampleRate * 3),
    buffer = context.createBuffer(1, n, context.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 71,
    low = 0,
    high = 0;
  const bass = 1 - Math.exp((-2 * Math.PI * 115) / context.sampleRate),
    treble = 1 - Math.exp((-2 * Math.PI * 1640) / context.sampleRate);
  for (let i = 0; i < n; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const v = seed / 2147483648 - 1;
    low += (v - low) * bass;
    high += (v - high) * treble;
    data[i] = (low * 2.7 + high * 0.33) * Math.min(1, i / 512, (n - i) / 512);
  }
  let source,
    active = false;
  const gain = context.createGain(),
    pan = context.createStereoPanner();
  gain.connect(pan).connect(bus);
  function stop() {
    active = false;
    if (!source) return;
    source.stop();
    source.disconnect();
    source = null;
  }
  return {
    update({ state, mode }) {
      if (mode !== 'racing' || context.state !== 'running') return stop();
      const force = windAt(state.distance, state.time);
      if (!force && !active) return;
      const now = context.currentTime;
      if (!source) {
        source = context.createBufferSource();
        source.loop = true;
        source.buffer = buffer;
        gain.gain.value = 0;
        source.connect(gain);
        source.start();
      }
      active = !!force;
      if (active) pan.pan.value = 0.55 * Math.sign(force);
      gain.gain.setTargetAtTime((0.24 * Math.abs(force)) / 29, now, 0.065);
    },
    getPresentation: () => ({ crosswind: active }),
    stop,
    dispose() {
      stop();
      gain.disconnect();
      pan.disconnect();
    },
  };
}
