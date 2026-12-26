import { bindConvoyHull } from '@worldkit/environment/industrial';

/** The original Blender palette determines the working finish. Shared
 * prototype materials give both companion machines the same treatment. */
export function bindNomadArmourFinish(material) {
  const surface = /ivory/i.test(material.name)
    ? 'armour'
    : /oxide/i.test(material.name)
      ? 'freight'
      : /navy|machinery/i.test(material.name)
        ? 'machinery'
        : 'alloy';
  bindConvoyHull(material, surface);
}
