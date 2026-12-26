import { createCollectors } from './solar.js';
import { createRegatta } from './regatta.js';
import { createHabitatPlantings } from './plantings.js';
import * as T from 'three';
import { createLifetime } from '../../../core/lifecycle.js';
import { createHabitatTerrain } from './habitat.js';
import { createHabitatStructure } from './structure.js';
import { createHabitatDistricts } from './districts.js';
import { createHabitatQuays } from './quays.js';
import { createOrielStoneMaps } from './stone-maps.js';
import { createPromenadeTerraces } from './promenades.js';
import { loadOrielGround } from './ground-loader.js';
import { createDistrictPaths } from './paths.js';
import { createGardenQuarter } from './garden-quarter.js';
import { createShoreQuarter } from './shore-quarter.js';
import { createGardenSector } from './garden-sector.js';
import { createHabitatLandUse } from './land-use.js';

export async function createOrielEnvironment({
  track,
  road,
  view,
  shape = false,
} = {}) {
  const lifetime = createLifetime();
  const group = new T.Group();
  group.name = 'Oriel / the inhabited inward world';
  lifetime.defer(() => group.clear());
  try {
    if (!shape) {
      const own = (resource) => lifetime.own(resource);
      const ground = lifetime.own(await loadOrielGround());
      const terrain = createHabitatTerrain(own, ground.geometries);
      const structure = createHabitatStructure(own, track);
      const quays = createHabitatQuays(own);
      const stoneMaps = view?.renderer
        ? await createOrielStoneMaps(view.renderer, lifetime)
        : null;
      const quarter = await createGardenQuarter({ track, lifetime, stoneMaps });
      const shore = await createShoreQuarter({ track, lifetime, stoneMaps });
      const sector = await createGardenSector({
        track,
        lifetime,
        stoneMaps,
        terrainMaterial: terrain.materials[0],
      });
      const authoredDistrict = {
        reservations: [
          quarter.reservation,
          shore.reservation,
          sector.reservation,
        ],
        plantingAnchors: [
          ...quarter.plantingAnchors,
          ...shore.plantingAnchors,
          ...sector.plantingAnchors,
        ],
        civicPlacements: sector.civicPlacements,
      };
      const landUse = createHabitatLandUse({
        track,
        own,
        reservations: authoredDistrict.reservations,
        terrainMaterial: terrain.materials[0],
      });
      const promenades = createPromenadeTerraces(
        track,
        own,
        stoneMaps,
        authoredDistrict,
      );
      const collectors = road && createCollectors(track, road, own);
      if (road)
        group.add(
          collectors.group,
          createRegatta(track, own),
          createHabitatPlantings({
            track,
            own,
            sector,
            beds: promenades.beds,
            reservations: authoredDistrict.reservations,
          }),
        );
      const districts = await createHabitatDistricts(
        track,
        lifetime,
        stoneMaps,
        promenades.fronts,
        promenades.trees,
        authoredDistrict,
      );
      const paths = createDistrictPaths(districts.parcels, {
        track,
        own,
        reservations: authoredDistrict.reservations,
      });
      const boundStone = new Set();
      road?.group.traverse((object) => {
        const material = object.material;
        if (
          !stoneMaps ||
          !object.isMesh ||
          material.name !== 'Oriel / satin mineral-composite running slab'
        )
          return;
        if (!boundStone.has(material)) {
          stoneMaps.apply(material);
          material.normalScale.set(0.34, 0.34);
          boundStone.add(material);
        }
        stoneMaps.coordinates(object.geometry);
        // Use a larger, square mineral cut on the deck without changing the
        // shared repeat used by masonry around the habitat.
        const uv = object.geometry.attributes.uv;
        for (let i = 0; i < uv.count; i++)
          uv.setXY(i, uv.getX(i) * 0.22, uv.getY(i) * 0.11);
      });
      group.add(
        terrain.group,
        landUse.group,
        structure.group,
        quays.group,
        promenades.group,
        districts.group,
        paths.group,
        quarter.group,
        shore.group,
        sector.group,
      );
      return {
        group,
        update({ state, ship, camera, mode }) {
          collectors?.update(state?.time ?? 0);
          if (!view?.sun) return;
          const target =
            mode === 'fly'
              ? camera.position
              : (ship?.group.position ?? track.sample(state.distance).position);
          // A fixed world-space sun would light the ceiling from below. This
          // level's real axial luminaire supplies the same raking key around
          // the entire inward-facing habitat, including the shadow camera.
          view.sun.position.set(0, 1000, target.z - 730);
          view.sun.target.position.copy(target);
          view.sun.shadow.camera.up.set(0, 0, 1);
          view.sun.target.updateMatrixWorld();
        },
        setReflection(texture) {
          for (const m of [
            ...terrain.materials,
            ...landUse.materials,
            ...structure.materials,
            ...quays.materials,
            ...promenades.materials,
            ...districts.materials,
            ...paths.materials,
            ...quarter.materials,
            ...shore.materials,
            ...sector.materials,
          ]) {
            m.envMap = texture;
            m.envMapIntensity =
              m.name === 'Oriel / sky canal water' ? 0.4 : 0.18;
            m.needsUpdate = true;
            if (m.userData.orielRadialBounce)
              m.userData.orielRadialBounce.value = 0.2;
          }
          terrain.water.envMapIntensity = 0.24;
        },
        dispose: () => lifetime.dispose(),
      };
    }
    return { group, dispose: () => lifetime.dispose() };
  } catch (error) {
    lifetime.dispose();
    throw error;
  }
}
