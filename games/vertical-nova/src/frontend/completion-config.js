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
  version: 10,
  course: 'shatterline',
  trackId: 'shatterline-mass-driver',
  geometryVersion: 'shatterline-ignition-v2',
  hullsId:
    'compound-v2-ef6d151439edb42ec6f279295525803b7afe5fef89f29b0b41bd9683f283ac35',
  step: 1 / 120,
  directory: 'assets/completion/shatterline-v1',
  maxManifestBytes: 64 * 1024,
  maxCompressedBytes: 2 * 1024 * 1024,
  maxRawBytes: 10 * 1024 * 1024,
});
