import { createFlightAudio } from './flight.js';
import { createSampleBank } from './sample-bank.js';

// Both courses mix their own world with the shared flight layer.
export function createCircuitAudio(
  context,
  bus,
  { createWorld, track, showTime, flybys, samples, fetchAudio },
) {
  const bank = createSampleBank(context, samples, { fetchAudio });
  const world = createWorld(context, bus, {
    track,
    showTime,
    sample: bank.get,
  });
  const flight = createFlightAudio(context, bus, { track, flybys });

  return {
    prepare: bank.prepare,
    update(frame) {
      world.update(frame);
      flight.update(frame);
    },
    onLanding: flight.trigger,
    trigger(event) {
      return event.type === 'jump-launch'
        ? flight.trigger(event)
        : world.trigger(event);
    },
    getPresentation: () => ({
      ...world.getPresentation(),
      loaded: bank.missing().length === 0,
      flight: flight.getPresentation(),
    }),
    stop() {
      world.stop();
      flight.stop();
    },
    dispose() {
      world.dispose();
      flight.dispose();
      bank.dispose();
    },
  };
}
