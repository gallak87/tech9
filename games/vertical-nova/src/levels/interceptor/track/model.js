import * as T from 'three';
import { createPursuitRoute, envelope } from './pursuit-route.js';

// The exchanger crest drops into a deep trench before the return reverses bank.
export function createInterceptorTrack() {
  const track = createPursuitRoute({
    planLength: 4300,
    checkpointCount: 12,
    checkpointPrefix: 'checkpoint-',
    approachSpeed: 100,
    source: [
      [0, 170, 0],
      [0, 185, 300],
      [200, 235, 620],
      [550, 260, 770],
      [920, 235, 650],
      [1130, 175, 360],
      [1120, 110, 0],
      [950, 90, -230],
      [660, 105, -370],
      [350, 150, -480],
      [0, 170, -300],
    ],
    districts: [
      ['dispatch', 'Dispatch apron', 0, 0.17, 0.09],
      ['exchanger', 'The exchanger crown', 0.17, 0.36, 0.26],
      ['undercroft', 'Under the hot works', 0.36, 0.55, 0.45],
      ['cooling', 'Cooling causeway', 0.55, 0.75, 0.65],
      ['return', 'The return manifold', 0.75, 1, 0.88],
    ],
    markers: [0, 0.2, 0.4, 0.6, 0.8],
    heightAt: (f) =>
      110 * envelope(f, 0.17, 0.28, 0.29, 0.51) -
      28 * envelope(f, 0.4, 0.51, 0.56, 0.66),
    rollAt: (f) =>
      T.MathUtils.degToRad(
        -65 * envelope(f, 0.62, 0.67, 0.71, 0.76) +
          65 * envelope(f, 0.76, 0.81, 0.85, 0.91),
      ),
    moments: [
      { id: 'exchanger-plunge', type: 'drop', start: 0.29, end: 0.56 },
      {
        id: 'manifold-bank-reversal',
        type: 'bank-reversal',
        start: 0.62,
        end: 0.91,
      },
    ],
  });
  return {
    ...track,
    width: 44,
    groundY: -50,
    id: 'crucible-dispatch-pursuit-v2',
    deviceProjection: 'rendered-surface',
    deviceOutlineSkirts: true,
    geometryVersion: 'crucible-dispatch-plunge-reversal-v2',
    name: 'Crucible Dispatch',
  };
}
