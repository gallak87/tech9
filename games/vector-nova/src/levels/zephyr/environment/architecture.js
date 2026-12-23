import * as T from 'three';
import {
  createCragBindings,
  createHaloDetails,
  createHangingGarden,
  createHangingGardenMaterial,
  finishHangingRock,
  createRoseTracery,
} from '@worldkit/environment/basilica';
import { breakRose } from './rose.js';
import { createAbbeyLanterns, createChapelPinnacles } from './details.js';

// Finish the source kit once, before cloning districts or building their LODs.
export function dressZephyrArchitecture(library, stoneTexture) {
  const ferrule = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.45,
    roughness: 0.37,
  });
  const leaf = createHangingGardenMaterial();
  const cliffs = new Set();
  for (const [name, radiusX, radiusZ, depth] of [
    ['grand', 143, 120, 215],
    ['shard', 57, 41, 139],
    ['terrace', 110, 78, 103],
  ]) {
    const island = library['island-' + name];
    let rock;
    island.traverse((o) => {
      if (!o.isMesh) return;
      if (/ancient grey strata/.test(o.material.name)) rock = o.geometry;
      if (/strata|underside/i.test(o.material.name)) cliffs.add(o.material);
    });
    const growth = new T.Mesh(
      createHangingGarden(rock, { radiusX, radiusZ, depth }),
      leaf,
    );
    growth.name = 'Zephyr / hanging garden';
    growth.userData.aoExclude = true;
    const bands = new T.Mesh(createCragBindings(radiusX, radiusZ), ferrule);
    bands.name = 'Zephyr / bolted bronze suspension caps';
    island.add(growth, bands);
  }
  cliffs.forEach(finishHangingRock);
  library['broken-halo'].add(createHaloDetails());
  const lanterns = createAbbeyLanterns(stoneTexture);
  library['abbey-quarter'].add(lanterns);
  library.chapel.add(createChapelPinnacles(lanterns.material));
  const tracery = new T.Mesh(
    createRoseTracery(),
    new T.MeshStandardMaterial({
      vertexColors: true,
      metalness: 0.42,
      roughness: 0.32,
    }),
  );
  tracery.name = 'Zephyr / gilt rose filigree';
  tracery.receiveShadow = true;
  library['cathedral-facade'].add(tracery);
  breakRose(library['cathedral-facade']);
  // Close the joint between the belfry plinth and the first stone course.
  const bearing = new T.Mesh(
    new T.BoxGeometry(45, 4.4, 45),
    new T.MeshStandardMaterial({
      color: '#5e4534',
      metalness: 0.31,
      roughness: 0.52,
    }),
  );
  bearing.position.y = 11.9;
  bearing.name = 'Zephyr / bronze belfry footing';
  library['falling-tower'].add(bearing);
  return tracery;
}
