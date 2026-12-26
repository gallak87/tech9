import { finishVeinedObsidian } from '@worldkit/environment/landscape';
import { finishZephyrMaterial } from '../../zephyr/environment/materials.js';

// The race and Track Workshop use the same Blender material slots.
export function finishWorldspireMineral(material, grain, exposure) {
  if (/bronze|pale portal/i.test(material.name)) finishZephyrMaterial(material);
  if (/mineral light inclusions|amber core inclusions/i.test(material.name)) {
    const warm = /amber core/i.test(material.name);
    material.map = material.emissiveMap = exposure;
    material.emissiveIntensity = warm ? 52 : 60;
    material.color.set(warm ? '#e8b780' : '#9cd0c7');
    material.roughness = 0.42;
    material.metalness = 0.09;
    material.needsUpdate = true;
  }
  if (
    /obsidian|fracture|calm exposed|calm cavity|rough root|weathered mineral/i.test(
      material.name,
    )
  )
    finishVeinedObsidian(material, grain, exposure, {
      sheltered: /cavity/.test(material.name),
      copper: /copper/.test(material.name),
      weathered: /rough root|weathered mineral/.test(material.name),
    });
}
