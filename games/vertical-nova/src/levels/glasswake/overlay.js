import { createGlasswakeScreen } from './weather/screen.js';

export function createGlasswakeOverlay({ host, track }) {
  const screen = createGlasswakeScreen({ host, track });
  let presentation = {};
  return {
    update(frame) {
      screen.update(frame);
      const motion = frame.motion?.motion ?? frame.motion;
      presentation = {
        glasswake: {
          weather: screen.snapshot(),
          flightMode: motion?.mode,
          surf: motion?.surf ?? null,
        },
      };
    },
    getPresentation: () => presentation,
    reset() {
      screen.reset();
      presentation = {};
    },
    dispose() {
      screen.dispose();
    },
  };
}
