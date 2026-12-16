// Final production captures are rebuilt when this course, hull identity or
// duration changes. This module is deliberately independent of native physics.
export const COMPLETION_DURATION = 20;
export const COMPLETION_SHIPS = Object.freeze([
  'kestrel',
  'shrike',
  'bastion',
  'needle',
]);
export const COMPLETION_CAPTURE = Object.freeze({
  version: 8,
  course: 'shatterline',
  trackId: 'shatterline-mass-driver',
  geometryVersion: 'shatterline-tube-weave-v2',
  hullsId:
    'compound-v2-0ab5ab4cb84b4a4996890a08f64a4f5f74d928fd53e568d94f48a2b55b72c54f',
  step: 1 / 120,
  directory: 'assets/completion/shatterline-v1',
  maxManifestBytes: 64 * 1024,
  maxCompressedBytes: 2 * 1024 * 1024,
  maxRawBytes: 10 * 1024 * 1024,
});
