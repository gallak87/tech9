import { finishHabitatMaterial } from '../oriel/environment/habitat.js';

/** This private copy borrows the inhabited world, not the old circuit's
 * unsupported road-specific piers/coils. Belts, endcaps and sun stay intact. */
export function finishSunvaultShell(group, lifetime, civicKit, maps) {
  const materials = new Set(),
    farMaterials = new Map();
  function farMaterial(original) {
    if (farMaterials.has(original.name)) return farMaterials.get(original.name);
    const material = lifetime.own(original.clone());
    if (/limestone/.test(material.name)) {
      maps.apply(material);
      material.color.set('#b6b49e');
      material.normalScale.set(0.16, 0.16);
    } else {
      material.color.set('#35595c');
      material.roughness = 0.68;
      material.metalness = 0.15;
    }
    finishHabitatMaterial(material, { bounce: 0.1 });
    material.envMapIntensity = 0.14;
    farMaterials.set(original.name, material);
    return material;
  }
  group.traverse((object) => {
    if (!object.isMesh) return;
    // The source's proximity tiers were selected for its original circuit.
    // At this course's5× world scale those detailed window/trim meshes alias.
    // Keep their actual placements, using the canonical coarse civic bodies.
    const category =
      /^Oriel \/ (gardenCourt|waterfront|tower) civic streets$/.exec(
        object.name,
      )?.[1];
    if (category && object.isInstancedMesh) {
      const role = /warm cut limestone/.test(object.material.name)
        ? 'stone'
        : /patinated titanium roof/.test(object.material.name)
          ? 'roof'
          : null;
      const part =
        role &&
        civicKit.prototypes[`${category}Far`].find((entry) =>
          role === 'stone'
            ? /warm cut limestone/.test(entry.material.name)
            : /patinated titanium roof/.test(entry.material.name),
        );
      if (!part) {
        object.visible = false;
        return;
      }
      object.geometry = part.geometry;
      object.material = farMaterial(part.material);
      object.userData.sunvaultFarLOD = `${category}Far/${role}`;
      object.computeBoundingBox();
      object.computeBoundingSphere();
    }
    for (const material of [object.material].flat()) materials.add(material);
    if (object.parent?.name !== 'Oriel / axial sun and habitat foundations')
      return;
    const source = object.geometry,
      p = source.attributes.position,
      index = source.index;
    const retained = [];
    const worldMember = (id) => {
      const r = Math.hypot(p.getX(id), p.getY(id) - 1000);
      return Math.abs(p.getZ(id)) > 2280 || r > 962 || r < 40;
    };
    for (let i = 0; i < (index?.count ?? p.count); i += 3) {
      const ids = [0, 1, 2].map((offset) =>
        index ? index.getX(i + offset) : i + offset,
      );
      if (ids.every(worldMember)) retained.push(...ids);
    }
    if (!retained.length) {
      object.visible = false;
      return;
    }
    const geometry = lifetime.own(source.clone());
    geometry.setIndex(retained);
    object.geometry = geometry;
  });
  for (const material of materials) {
    if (material.userData.orielFoliage) {
      material.color.set('#74916a');
      material.emissiveIntensity = 0.015;
      material.alphaToCoverage = false;
      material.needsUpdate = true;
    }
    if (material.name === 'Oriel / deep teal formed endcap shutters')
      material.color.set('#25444b');
    // Keep the five-times enlarged shell cooler and quieter behind the courts.
    if (material.userData.landscapeTint)
      material.userData.landscapeTint.value.setRGB(0.74, 0.86, 0.89);
  }
  return {
    materials: [...farMaterials.values()],
    settleBounce() {
      for (const material of materials)
        if (material.userData.orielRadialBounce)
          material.userData.orielRadialBounce.value = material.name.includes(
            'landscape',
          )
            ? 0.08
            : 0.12;
    },
  };
}
