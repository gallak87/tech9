export { createSeracs } from '../modules/ice/src/seracs.js';
export {
  createGlacialIceMaterial,
  packSnow,
} from '../modules/ice/src/material.js';
export {
  finishIceMaterial,
  finishCrystalPane,
} from '../modules/ice/src/surface.js';
export { consolidateIceParts } from '../modules/ice/src/consolidate.js';
export const iceKitURL = new URL(
  '../modules/ice/assets/glasswake-environment-v5.glb.gz',
  import.meta.url,
).href;
export const glacierSurfaceURL = new URL(
  '../modules/ice/assets/ice-surface-v1.png',
  import.meta.url,
).href;
export const auroraSkyURL = new URL(
  '../modules/ice/assets/aurora-sky-v1.png',
  import.meta.url,
).href;

export {
  createIceBlade,
  createIceBladeSocket,
} from '../modules/ice/src/blade.js';
export { createCrystalDeckMaterials } from '../modules/ice/src/deck.js';
export { createAuroraMaterial } from '../modules/ice/src/aurora.js';
export { createIceFractureMaterial } from '../modules/ice/src/fracture.js';
