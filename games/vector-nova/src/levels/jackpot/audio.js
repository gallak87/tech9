// Real-time paired pinball chimes. Each suit has a different strike pitch.
export function createChimes(context, bus) {
  const notes = new Map();
  function stop() {
    for (const osc of notes.keys()) osc.stop();
  }
  return {
    trigger({ type, payload }) {
      if (type !== 'jackpot-bumper' || context.state !== 'running') return;
      const now = context.currentTime;
      const fundamental = {
        spade: 523.25,
        heart: 659.25,
        diamond: 784,
        club: 880,
      }[payload.suit];
      for (const [multiple, delay, volume, release] of [
        [1, 0, 0.115, 0.54],
        [2.018, 0, 0.05, 0.24],
        [4.21, 0, 0.025, 0.092],
        [1.5, 0.058, 0.075, 0.56],
      ]) {
        const osc = context.createOscillator(),
          gain = context.createGain(),
          pan = context.createStereoPanner();
        const at = now + delay;
        pan.pan.value = -payload.side * 0.43;
        osc.frequency.value = multiple * fundamental;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(volume, at + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + release);
        osc.connect(gain).connect(pan).connect(bus);
        notes.set(osc, [gain, pan]);
        osc.onended = () => {
          osc.disconnect();
          gain.disconnect();
          pan.disconnect();
          notes.delete(osc);
        };
        osc.start(at);
        osc.stop(at + release + 0.01);
      }
    },
    getPresentation: () => null,
    stop,
    dispose() {
      stop();
      for (const [osc, [gain, pan]] of notes) {
        osc.disconnect();
        gain.disconnect();
        pan.disconnect();
      }
      notes.clear();
    },
  };
}
