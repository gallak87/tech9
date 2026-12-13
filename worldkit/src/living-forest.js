/** Original cloud-forest art; no legacy forest assets or renderer ownership. */
export {
  createLivingForestKit,
  createLivingForestMaterials,
  createWoodGeometry,
  createLeafGeometry,
  createRockGeometry,
} from '../modules/living-forest/src/index.js';
export { createLivingHollow } from '../modules/living-forest/src/hollow.js';

/** Canonical generated bark color image; consumers own loading and texture lifetime. */
export const livingForestBarkURL = new URL(
  '../modules/living-forest/assets/silver-bark-color-v1.png',
  import.meta.url,
).href;

/** Original generated RGBA spray with genuine transparent cutout gaps. */
export const livingForestLeafURL = new URL(
  '../modules/living-forest/assets/leaf-spray-v1.png',
  import.meta.url,
).href;

export {
  createResinMaterials,
  createResinClampGeometry,
} from '../modules/living-forest/src/resin.js';
export {
  createSapMaterial,
  createSapCoatingMaterial,
  createSapPoolMaterial,
} from '../modules/living-forest/src/sap-fx.js';
export {
  createHeartwoodMaterial,
  bakeFoxfire,
} from '../modules/living-forest/src/heartwood.js';
export {
  createBracketGeometry,
  createBracketMaterial,
} from '../modules/living-forest/src/brackets.js';
export { applyForestPatina } from '../modules/living-forest/src/grove.js';
export {
  createSlateGeometry,
  createForestUnderstory,
  createForestBankMaterial,
} from '../modules/living-forest/src/understory.js';
