// Level adapters pass a single AudioNode to their sound owners. Keep the
// matching direct output for player feedback without changing each adapter.
// Standalone auditions already receive the direct output.
const directOutputs = new WeakMap();
export const feedbackOutput = (bus) => directOutputs.get(bus) ?? bus;

// Compress the sum of weather, flybys and scenery before it joins propulsion.
// A fast attack catches stacked transients. Quiet beds stay near unity after
// compensating for the Web Audio compressor's automatic makeup gain.
export function createEnvironmentMix(context, destination) {
  const input = context.createDynamicsCompressor();
  input.threshold.value = -28;
  input.knee.value = 6;
  input.ratio.value = 5;
  input.attack.value = 0.003;
  input.release.value = 0.18;
  const trim = context.createGain();
  trim.gain.value = 10 ** (-12.5 / 20);
  input.connect(trim).connect(destination);
  directOutputs.set(input, destination);
  return {
    input,
    dispose() {
      directOutputs.delete(input);
      input.disconnect();
      trim.disconnect();
    },
  };
}
