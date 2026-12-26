import { finishLimestone } from '@worldkit/environment/landscape';
import { bindAcceleratorHousing } from '@worldkit/environment/industrial';

export function finishShatterlineMaterial(material, { rockTexture } = {}) {
  if (rockTexture && /limestone|chalk/i.test(material.name))
    return finishLimestone(material, rockTexture);
  const ceramic = /ceramic|ivory/i.test(material.name);
  if (
    ceramic ||
    /titanium|graphite|copper|maintenance paint/i.test(material.name)
  )
    bindAcceleratorHousing(material, { ceramic });
}
