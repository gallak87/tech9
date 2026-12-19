import { createEliminatorTrack } from '../../../events/eliminator-track.js';

export function createGlasswakeEliminatorTrack() {
  const track = createEliminatorTrack({
    id: 'eliminator-glasswake',
    name: 'Glasswake Fracture',
    pace: Object.freeze({ cruiseScale: 1.15, boostScale: 1.1 }),
    targetLength: 4900,
    width: 50,
    bankLimit: 0.44,
    bankScale: 105,
    points: [
      [0, 210, 0],
      [40, 235, 390],
      [380, 325, 740],
      [850, 300, 710],
      [1100, 180, 330],
      [950, 80, -230],
      [510, 105, -650],
      [100, 155, -600],
      [-300, 210, -240],
    ],
    sections: [
      'Rim station',
      'The split crown',
      'Fault descent',
      'The blue vault',
      'Ringfall return',
    ],
  });
  track.supportedRuns = [[0, track.length]];
  track.deviceProjection = 'rendered-surface';
  return track;
}
