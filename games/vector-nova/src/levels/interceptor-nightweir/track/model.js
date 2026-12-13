import {
  createPursuitRoute,
  envelope,
  smooth,
} from '../../interceptor/track/pursuit-route.js';

// The outboard generating reach rises clear of the occupied basin before a
// complete connected corkscrew. Its far side plunges back to the tailrace;
// the original reservoir and return-water districts retain their footprint.
export function createNightweirLockdownTrack() {
  const track = createPursuitRoute({
    planLength: 4700,
    checkpointCount: 14,
    checkpointPrefix: 'lockdown-check-',
    approachSpeed: 80,
    source: [
      [0, 120, 0],
      [80, 126, 290],
      [340, 150, 550],
      [660, 165, 660],
      [990, 149, 470],
      [1120, 105, 170],
      [1070, 78, -180],
      [820, 72, -350],
      [650, 100, -250],
      [420, 112, -420],
      [170, 116, -320],
      [-80, 120, -160],
    ],
    districts: [
      ['lock-apron', 'Lock control apron', 0, 0.18, 0.075],
      ['reservoir', 'Reservoir ward', 0.18, 0.37, 0.275],
      ['generating', 'The generating terraces', 0.37, 0.57, 0.47],
      ['tailrace', 'Tailrace crescent', 0.57, 0.79, 0.68],
      ['upper-weir', 'The upper weir return', 0.79, 1, 0.89],
    ],
    markers: [0, 0.2, 0.4, 0.6, 0.8],
    heightAt: (f) => 140 * envelope(f, 0.365, 0.445, 0.61, 0.745),
    rollAt: (f) => Math.PI * 2 * smooth((f - 0.43) / 0.22),
    moments: [
      { id: 'generating-corkscrew', type: 'corkscrew', start: 0.43, end: 0.65 },
      { id: 'tailrace-plunge', type: 'drop', start: 0.61, end: 0.745 },
    ],
  });
  return {
    ...track,
    name: 'Nightweir Lockdown',
    width: 44,
    groundY: -30,
    curtains: [],
    isGap: () => false,
    id: 'nightweir-lockdown-pursuit-v2',
    deviceProjection: 'rendered-surface',
    deviceOutlineSkirts: true,
    geometryVersion: 'nightweir-basin-corkscrew-plunge-v2',
    inversions: track.routeMoments.filter(
      (moment) => moment.type === 'corkscrew',
    ),
  };
}
