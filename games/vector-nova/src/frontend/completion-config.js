// Final production captures are rebuilt when this course, hull identity or
// duration changes. This module is deliberately independent of native physics.
// The longest Horizon run needs its full drift, a one-second hold and
// the credit fade. Playback still cuts on each hull's own stop.
export const COMPLETION_DURATION = 22;
export const COMPLETION_SHIPS = Object.freeze([
  'kestrel',
  'shrike',
  'bastion',
  'needle',
]);
export const COMPLETION_CAPTURE = Object.freeze({
  version: 9,
  course: 'shatterline',
  trackId: 'shatterline-mass-driver',
  geometryVersion: 'shatterline-ignition-v2',
  hullsId:
    'compound-v2-0ab5ab4cb84b4a4996890a08f64a4f5f74d928fd53e568d94f48a2b55b72c54f',
  step: 1 / 120,
  directory: 'assets/completion/shatterline-v1',
  maxManifestBytes: 64 * 1024,
  maxCompressedBytes: 2 * 1024 * 1024,
  maxRawBytes: 10 * 1024 * 1024,
});
