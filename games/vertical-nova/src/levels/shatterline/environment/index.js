import { createCondensation } from './condensation.js';
import { createIgnitionBanks } from './banks.js';
import { createTestSled } from './sled.js';
import { batchStaticWorld } from '../../../renderer/static-batches.js';
import {
  createPlantVisibility,
  placeShatterlineKit,
  disposeShatterlineGeometry,
} from '../batches.js';
import {
  createFoldedRange,
  createReservoirMaterial,
} from '@worldkit/environment/landscape';
import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';
import * as T from 'three';
import { loadLevelModel } from '../../../assets/level-model.js';
import { assetURL } from '../../../assets/url.js';
import { createShatterlineCradleGeometry } from './cradles.js';
import { shatterlinePlacements } from './placements.js';
import { createShatterlineTerrainGeometry } from './terrain.js';
import { createReceivingCampus } from './receiver.js';
import { finishShatterlineMaterial } from './materials.js';
import { createShatterlineDescentInfrastructure } from './descents.js';
import { createShatterlinePoleLights } from './pole-lights.js';

const FILES = [
  'crown-severed',
  'crown-broken',
  'crown-hero',
  'crown-terminal',
  'service-gallery',
  'load-foundation',
  'service-shelter',
  'receiving-tower',
  'fractured-cassette',
  'geology-bedded-ridge',
  'geology-eroded-bluff',
  'geology-distant-range',
  'receiver-process-hall',
  'receiver-command',
  'receiver-primary',
  'receiver-condenser',
];
export const shatterlineModels = FILES.map((name) =>
  assetURL(`assets/levels/shatterline/${name}.glb.gz`),
);
export async function createShatterlineEnvironment({
  track,
  shape = false,
  view,
  settings = {},
  loadAsset = loadLevelModel,
  loadTexture = (url) => new T.TextureLoader().loadAsync(url),
} = {}) {
  const group = new T.Group();
  group.name = 'Shatterline / fractured mountain mass driver';
  if (shape)
    return {
      group,
      dispose() {
        group.clear();
      },
    };
  const sourceGeometries = new Set(),
    materials = new Set(),
    ownedTextures = new Set();
  const releaseAsset = (scene) =>
    scene.traverse((o) => {
      if (o.geometry) sourceGeometries.add(o.geometry);
      for (const m of [o.material].flat().filter(Boolean)) {
        materials.add(m);
        for (const v of Object.values(m))
          if (v?.isTexture) ownedTextures.add(v);
      }
    });
  const loaded = await Promise.allSettled([
    ...shatterlineModels.map((url) => loadAsset(url)),
    loadTexture(assetURL('assets/levels/shatterline/limestone-v1.png')),
  ]);
  for (const result of loaded)
    if (result.status === 'fulfilled') {
      if (result.value.scene) releaseAsset(result.value.scene);
      else ownedTextures.add(result.value);
    }
  const failed = loaded.find((r) => r.status === 'rejected');
  if (failed) {
    sourceGeometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    ownedTextures.forEach((t) => t.dispose());
    throw new Error('Shatterline environment assets could not load.', {
      cause: failed.reason,
    });
  }
  const rockTexture = loaded.at(-1).value;
  rockTexture.colorSpace = T.SRGBColorSpace;
  rockTexture.wrapS = rockTexture.wrapT = T.RepeatWrapping;
  for (const material of materials)
    finishShatterlineMaterial(material, { rockTexture });
  const placements = shatterlinePlacements(track);
  placeShatterlineKit(
    group,
    FILES.map((asset, i) => [asset, loaded[i].value.scene]),
    placements,
  );
  const cradleGeometry = createShatterlineCradleGeometry(track, placements);
  const cradleMaterial = new T.MeshStandardMaterial({
    name: 'Shatterline / titanium load cradles',
    color: '#656a69',
    metalness: 0.55,
    roughness: 0.51,
  });
  materials.add(cradleMaterial);
  finishShatterlineMaterial(cradleMaterial);
  const cradle = new T.Mesh(cradleGeometry, cradleMaterial);
  cradle.name = 'Shatterline / joined road to foundation diagonal cradles';
  cradle.castShadow = true;
  cradle.receiveShadow = true;
  group.add(cradle);
  const tarnBed = new T.BufferGeometry();
  const terrainGeometry = createShatterlineTerrainGeometry(track, {
    water: tarnBed,
  });
  const terrainMaterial = new T.MeshStandardMaterial({
    name: 'Shatterline / pale limestone terrain',
    color: '#bdb9ab',
    vertexColors: true,
    roughness: 0.96,
    metalness: 0,
  });
  finishShatterlineMaterial(terrainMaterial, { rockTexture });
  materials.add(terrainMaterial);
  const terrain = new T.Mesh(terrainGeometry, terrainMaterial);
  terrain.name = 'Shatterline / continuous fractured ridge and basin';
  terrain.userData.aoExclude = true;
  terrain.receiveShadow = true;
  terrain.castShadow = true;
  group.add(terrain);

  const campus = createReceivingCampus(track, placements);
  group.add(campus);
  const poles = createShatterlinePoleLights(track);
  group.add(poles.group);
  const descents = createShatterlineDescentInfrastructure(track);
  group.add(descents);
  descents.traverse((o) => {
    for (const m of [o.material].flat().filter(Boolean)) {
      materials.add(m);
      finishShatterlineMaterial(m);
    }
  });
  campus.traverse((o) => {
    for (const m of [o.material].flat().filter(Boolean)) materials.add(m);
  });
  batchStaticWorld(group, { cellSize: 2600 });

  // The horizon is visible over the lower mountain from the launch deck.
  // Bury the skirts in the far terrain, outside the receiving apron.
  const outlet = track.sample(track.length).position;
  for (const [seed, x, y, z, width, height, depth, yaw] of [
    [42, 0, 0, 24900, 43300, 4070, 11200, 0.07],
    [65, -2200, -15, 20600, 33300, 2080, 6800, -0.09],
    [11, -7500, -60, 17800, 17600, 1080, 4400, 0.14],
    [94, 6500, -95, 17900, 12500, 1240, 5100, -0.2],
  ]) {
    const geometry = createFoldedRange({ seed, segments: 356, slopes: 22 });
    const positions = geometry.attributes.position;
    // A broad pass through the divide continues the axis of the driver.
    for (let i = 0; i < positions.count; i++) {
      const along = positions.getX(i) * width;
      const cleft = T.MathUtils.smoothstep(
        Math.abs(along + x + (z - 18000) * 0.22),
        450,
        6550,
      );
      const factor = z > 23000 ? 0.6 : 0.22;
      positions.setY(i, positions.getY(i) * (factor + (1 - factor) * cleft));
    }
    geometry.computeVertexNormals();
    const massif = new T.Mesh(geometry, terrainMaterial);
    massif.name = 'Shatterline / basin divide';
    massif.userData.aoExclude = true;
    massif.position.set(outlet.x + x, y, outlet.z + z - 11050);
    massif.rotation.y = yaw;
    massif.scale.set(width, height, depth);
    group.add(massif);
  }
  // The terminal valley floods below the runout, past the playable corridor.
  const tarnSurface = createReservoirMaterial(rockTexture);
  materials.add(tarnSurface);
  const tarn = new T.Mesh(tarnBed, tarnSurface);
  tarn.name = 'Shatterline / meltwater reservoir';
  group.add(tarn);

  fadeSunShadowEdges(group, { boundSpotLights: true });
  view?.registerStaticShadowCasters?.(group);
  // Sparse geometry-scale dust only near rock shoulders; it never blankets the road.
  const dustPositions = [];
  for (let i = 0; i < 220; i++) {
    const s = ((i * 0.61803398875) % 1) * track.length,
      f = track.sample(s),
      side = i % 3 ? 1 : -1;
    dustPositions.push(
      f.position.x + side * (90 + (i % 13) * 29),
      f.position.y - 48 - (i % 7) * 17,
      f.position.z,
    );
  }
  const dustGeometry = new T.BufferGeometry();
  dustGeometry.setAttribute(
    'position',
    new T.Float32BufferAttribute(dustPositions, 3),
  );
  const dustMaterial = new T.ShaderMaterial({
    name: 'Shatterline / restrained rock dust',
    transparent: true,
    depthWrite: false,
    uniforms: { clock: { value: 0 }, alpha: { value: 0.035 } },
    vertexShader:
      'uniform float clock;varying float seed;void main(){seed=position.z*.001;vec3 p=position;p.x+=sin(seed+clock*.025)*8.;p.y+=sin(seed*5.+clock*.1)*3.;vec4 v=modelViewMatrix*vec4(p,1.);gl_PointSize=min(100.,22000./max(100.,-v.z));gl_Position=projectionMatrix*v;}',
    fragmentShader:
      'uniform float alpha;varying float seed;void main(){float r=length(gl_PointCoord-.5)*2.;float a=(1.-smoothstep(.1,1.,r))*alpha;gl_FragColor=vec4(.69,.65,.54,a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  });
  materials.add(dustMaterial);
  const dust = new T.Points(dustGeometry, dustMaterial);
  dust.name = 'Shatterline / local mineral shedding';
  dust.userData.aoExclude = true;
  group.add(dust);
  const visibility = createPlantVisibility(group);
  const banks = createIgnitionBanks(track, materials);
  const sled = createTestSled(track, materials);
  const clouds = createCondensation(track, materials);
  group.add(banks.group, sled.group, clouds.group);
  let disposed = false;
  return {
    group,
    placements: placements.map((p) => ({
      id: p.id,
      asset: p.asset,
      s: p.s,
      lateral: p.lateral,
      position: p.position.toArray(),
    })),
    update({
      time = 0,
      settings: current = settings,
      state,
      motion,
      camera,
    } = {}) {
      visibility(camera);
      clouds.update(time, current.reducedMotion, camera);
      if (state) {
        banks.update(state, current.reducedMotion);
        sled.update(state, motion, current.reducedMotion);
      }
      poles.update({ state });
      dustMaterial.uniforms.clock.value = current.reducedMotion ? 0 : time;
      dust.visible = current.quality !== 'low';
    },
    setReflection(texture) {
      for (const material of materials)
        if (material.isMeshStandardMaterial) {
          material.envMap = texture;
          material.envMapIntensity = material === tarnSurface ? 0.73 : 0.48;
          material.needsUpdate = true;
        }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      poles.dispose();
      disposeShatterlineGeometry(group, sourceGeometries);
      materials.forEach((m) => m.dispose());
      ownedTextures.forEach((t) => t.dispose());
      group.clear();
    },
  };
}
