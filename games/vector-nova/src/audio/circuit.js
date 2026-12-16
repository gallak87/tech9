import { createFlightAudio } from './flight.js';
import { createSampleBank } from './sample-bank.js';

// Only the two opted-in courses own these layers. A preview loads just the
// recording its selected voice needs, with no simulation or ambient loops.
export function createCircuitAudio(
  context,
  bus,
  { createWorld, track, showTime, flybys, samples, fetchAudio, preview },
) {
  const bank = createSampleBank(context, samples, { fetchAudio });
  const world = createWorld?.(context, bus, {
    track,
    showTime,
    sample: bank.get,
  });
  const flight =
    !preview || !world
      ? createFlightAudio(context, bus, { track, flybys })
      : null;

  return {
    prepare: bank.prepare,
    update(frame) {
      world?.update(frame);
      flight?.update(frame);
    },
    onLanding: (event) => flight?.trigger(event),
    trigger(event) {
      if (preview)
        return (
          event.type === 'circuit-audition' &&
          (world ?? flight).audition(preview)
        );
      return world?.trigger(event) || flight.trigger(event);
    },
    getPresentation: () => ({
      ...world?.getPresentation?.(),
      loaded: bank.missing().length === 0,
      ...(flight && { flight: flight.getPresentation() }),
    }),
    stop() {
      world?.stop();
      flight?.stop();
    },
    dispose() {
      world?.dispose();
      flight?.dispose();
      bank.dispose();
    },
  };
}
