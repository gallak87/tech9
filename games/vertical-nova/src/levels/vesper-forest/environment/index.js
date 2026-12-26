import { graftShoulder } from './abutments.js';
import { addSunlight } from './sunlight.js';
import { addRiverBanks } from './banks.js';
import { addSpill } from './spill.js';
import { addUnderstory } from './understory.js';
import { addHeartwood } from './heartwood.js';
import { finishVesperTrees, seatVesperCanopy } from './canopy.js';
import * as T from 'three';
import {
  createLivingForestKit,
  applyForestPatina,
  createHeartwoodMaterial,
  createWoodGeometry,
  createSlateGeometry,
  livingForestBarkURL,
  livingForestLeafURL,
} from '@worldkit/environment/living-forest';
import { loadSaplingForestKit } from '@worldkit/environment/living-forest/sapling';
import { createAncientOakBark } from '@worldkit/environment/living-forest/palette';
import { createRiverWaterLayer } from '@worldkit/environment/water';
import {
  createWeather,
  createFoliageWind,
} from '@worldkit/environment/weather';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createForestTerrain, randomSource } from './terrain.js';
import { createForestRouteClearance } from './clearance.js';
import { createLifetime } from '../../../core/lifecycle.js';
import { createVesperPresentationClock } from './presentation-clock.js';

const UP = new T.Vector3(0, 1, 0);
const DETAIL_DISTANCE = { high: 236, low: 120 };
const DRAW_DISTANCE = 1390;
const DETAIL_REFRESH_DISTANCE = 30;
const FOLIAGE_MOTION_MARGIN = 2.4;
function createBatches(parts, placements, name, group, lifetime) {
  const meshes = parts.map(({ geometry, material }) => {
    const mesh = lifetime.own(
      new T.InstancedMesh(geometry, material, Math.max(1, placements.length)),
    );
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    placements.forEach((p, i) => mesh.setMatrixAt(i, p.matrix));
    mesh.count = placements.length;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
    group.add(mesh);
    return mesh;
  });
  return meshes;
}
function placement(position, scale, yaw = 0) {
  return {
    position,
    scale,
    matrix: new T.Matrix4().compose(
      position,
      new T.Quaternion().setFromAxisAngle(UP, yaw),
      new T.Vector3(scale, scale, scale),
    ),
  };
}

/** Build one owned world; a failed build releases every acquired resource. */
export async function createVesperEnvironment(context = {}) {
  const lifetime = createLifetime();
  try {
    const textures = await loadTextures(lifetime);
    const forestKit = lifetime.own(
      await loadSaplingForestKit({ textures, includeCrown: false }),
    );
    forestKit.materials.wood.bumpScale = 0.75;
    forestKit.prototypes.forEach(seatVesperCanopy);
    return await buildEnvironment(
      { ...context, forestKit },
      textures,
      lifetime,
    );
  } catch (error) {
    const failures = [error];
    try {
      lifetime.dispose();
    } catch (cleanupError) {
      failures.push(cleanupError);
    }
    if (failures.length > 1) {
      throw new AggregateError(
        failures,
        'Living Forest construction and cleanup failed',
        { cause: error },
      );
    }
    throw error;
  }
}

async function loadTextures(lifetime) {
  const loader = new T.TextureLoader();
  let bark, foliage;
  try {
    bark = lifetime.own(await loader.loadAsync(livingForestBarkURL));
    foliage = lifetime.own(await loader.loadAsync(livingForestLeafURL));
  } catch (cause) {
    throw new Error('Living Forest art could not load. Reload to try again.', {
      cause,
    });
  }
  bark.colorSpace = foliage.colorSpace = T.SRGBColorSpace;
  bark.anisotropy = foliage.anisotropy = 8;
  bark.wrapS = bark.wrapT = T.RepeatWrapping;
  const relief = lifetime.own(bark.clone());
  relief.colorSpace = T.NoColorSpace;
  relief.needsUpdate = true;
  return { wood: { map: bark, bumpMap: relief }, leaf: { map: foliage } };
}

async function buildEnvironment(
  { track, settings = {}, view, forestKit },
  textures,
  lifetime,
) {
  const group = new T.Group();
  group.name = 'Vesper Forest / Living Forest world';
  lifetime.defer(() => group.clear());
  const batches = (parts, placements, name, target) =>
    createBatches(parts, placements, name, target, lifetime);
  const terrain = lifetime.own(createForestTerrain(track));
  group.add(terrain.mesh);
  const kit = lifetime.own(
    createLivingForestKit({
      detail: 'high',
      textures,
      includeTrees: false,
      foliageWind: true,
      rockGeometryFactory: createSlateGeometry,
    }),
  );
  const hollowData = track.landmarks.hollow;
  const routeClearance = createForestRouteClearance(track);
  const foliageClearance = createForestRouteClearance(track, {
    margin: FOLIAGE_MOTION_MARGIN,
  });
  const ancientBark = await createAncientOakBark({
    loader: new T.TextureLoader(),
    lifetime,
    wood: forestKit.materials.wood,
  });
  const inner = lifetime.own(
    createHeartwoodMaterial({
      wood: kit.materials.wood,
      relief: ancientBark.bumpMap,
    }),
  );
  for (const material of [
    ancientBark,
    forestKit.materials.wood,
    kit.materials.wood,
  ])
    applyForestPatina(material, { trunk: material === ancientBark });
  for (const material of [forestKit.materials.leaf, kit.materials.leaf])
    applyForestPatina(material, { foliage: true });
  finishVesperTrees(forestKit, kit, ancientBark);
  const shared = {
    group,
    track,
    routeClearance,
    foliageClearance,
    forestKit,
    kit,
    ancientBark,
    inner,
    lifetime,
    terrain,
    batches,
  };
  const hollow = addHeartwood(shared);
  const spill = addSpill(shared);
  const sunlight = addSunlight(shared);
  kit.materials.wood.bumpScale = 0.75;
  const random = randomSource(37219),
    center = new T.Vector3(...hollowData.center);
  const stands = forestKit.prototypes.map(() => []);
  // Keep the moving front of the fall visible all the way to the river.
  const inVista = (x, z) => x > 840 && x < 1390 && z > -235 && z < 340;
  const accepted = [];
  function addTree(x, z, targetHeight, variant) {
    const ground = terrain.surfaceHeight(x, z) - 4;
    if (
      inVista(x, z) ||
      ground < terrain.river.level + 8 ||
      Math.hypot(x - center.x, z - center.z) < 565
    )
      return false;
    const proto = forestKit.prototypes[variant],
      scale = targetHeight / proto.height;
    const crownRadius = proto.radius * scale;
    const p = new T.Vector3(x, ground, z);
    if (accepted.some((a) => a.position.distanceToSquared(p) < 85 ** 2))
      return false;
    // Conservative trunk cylinder plus canopy ellipsoid protects the fixed road.
    for (const q of terrain.route) {
      const dx = q.x - x,
        dz = q.z - z,
        d = Math.hypot(dx, dz),
        h = q.y - ground;
      if (h > -10 && h < targetHeight * 0.8 && d < targetHeight * 0.105 + 22)
        return false;
      const vertical = (h - targetHeight * 0.76) / (targetHeight * 0.29 + 24);
      if ((d / (crownRadius + 24)) ** 2 + vertical ** 2 < 1) return false;
    }
    // Sink the low side of each leaning trunk into the terrace.
    const radius = targetHeight * 0.081;
    for (let a = 0; a < 6.28; a += 0.79)
      p.y = Math.min(
        p.y,
        terrain.surfaceHeight(
          x + radius * Math.sin(a),
          z + radius * Math.cos(a),
        ) - 2,
      );
    const item = placement(p, scale, random() * Math.PI * 2);
    // Conservative cylinders do not describe leaning limbs or broad buttresses.
    // Both rendered qualities must leave the complete driver/camera corridor clear.
    if (
      [proto.treeParts, proto.farParts].some((parts) =>
        parts.some(({ geometry }) =>
          (geometry.attributes.windAnchor
            ? foliageClearance
            : routeClearance
          ).intersectsGeometry(geometry, item.matrix),
        ),
      )
    )
      return false;
    item.height = targetHeight;
    item.detailCenter = p.clone().addScaledVector(UP, targetHeight * 0.6);
    stands[variant].push(item);
    accepted.push(item);
    return true;
  }
  // Compose roadside groves at the elevation of each district before filling distance.
  for (let s = 40; s < track.length; s += 84) {
    if (s > 760 && s < 6480) continue;
    const f = track.sample(s);
    for (const side of [-1, 1])
      for (const offset of [101, 142, 198]) {
        const p = f.position
          .clone()
          .addScaledVector(f.right, side * offset)
          .addScaledVector(f.tangent, random() * 45 - 22);
        const height = 138 + random() * 110;
        if (
          addTree(
            p.x,
            p.z,
            height * (0.94 + random() * 0.12),
            Math.floor(random() * forestKit.prototypes.length),
          )
        )
          break;
      }
  }
  for (let x = -1200; x <= 2750; x += 178)
    for (let z = -1100; z <= 2260; z += 178) {
      const px = x + (random() - 0.5) * 90,
        pz = z + (random() - 0.5) * 90;
      addTree(
        px,
        pz,
        (pz > 380 && px > 410 && px < 1650 && pz < 1500 ? 120 : 170) +
          random() * 118,
        Math.floor(random() * forestKit.prototypes.length),
      );
    }
  const treeLods = [];
  for (let v = 0; v < forestKit.prototypes.length; v++) {
    const prototype = forestKit.prototypes[v];
    const near = batches(
      prototype.treeParts,
      stands[v],
      `Living Forest / ${prototype.name} near`,
      group,
    );
    const far = batches(
      prototype.farParts,
      stands[v],
      `Living Forest / ${prototype.name} distant`,
      group,
    );
    near.forEach((m) => (m.count = 0));
    far.forEach((m) => (m.castShadow = false));
    treeLods.push({ entries: stands[v], near, far });
  }
  // Layer angular slate and young growth into actual banks, never empty air.
  const rocks = [[], [], []],
    shrubs = [];
  for (let i = 0; i < 950; i++) {
    const x = -560 + random() * 2570,
      z = -780 + random() * 2280,
      y = terrain.surfaceHeight(x, z);
    if (
      y < terrain.river.level + 5 ||
      Math.hypot(x - center.x, z - center.z) < 510
    )
      continue;
    const nearest = terrain.route.reduce(
      (best, p) => Math.min(best, (p.x - x) ** 2 + (p.z - z) ** 2),
      Infinity,
    );
    if (nearest > 450 ** 2) continue;
    const isRock = i % 3 === 0,
      scale = isRock ? 1.1 + random() * 3.2 : 1.1 + random() * 1.8;
    const radius = (isRock ? 12 : 14) * scale;
    const at = new T.Vector3(x, y + (isRock ? 2 : 8) * scale, z);
    if (terrain.route.some((p) => p.distanceToSquared(at) < (radius + 26) ** 2))
      continue;
    if (isRock)
      rocks[Math.floor(i / 3) % 3].push(
        placement(new T.Vector3(x, y - 3, z), scale, random() * 6.28),
      );
    else shrubs.push(placement(new T.Vector3(x, y, z), scale, random() * 6.28));
  }
  const ledges = await addRiverBanks({ ...shared, stands });
  const understory = await addUnderstory({
    ledges,
    stands,
    group,
    kit,
    terrain,
    rocks,
    routeClearance,
    foliageClearance,
    lifetime,
  });
  rocks.forEach((p, i) =>
    batches(
      [kit.rockParts[i]],
      p,
      'Living Forest / mossy slate outcrops',
      group,
    ),
  );
  const shrubMeshes = batches(
    kit.shrubParts,
    shrubs,
    'Living Forest / rooted understory',
    group,
  );
  // Cull concentrated shrub beds outside the current reach, including
  // their shadows. They occupy a few metres vertically, even at full scale.
  for (const m of shrubMeshes) m.castShadow = false;
  // Root the exterior spans in soil. The hollow and crown carry their own frames.
  const rootPieces = [],
    connections = [];
  // The pieces are temporary owners until their merged geometry is acquired.
  const releaseRootPieces = () =>
    rootPieces.splice(0).forEach((g) => g.dispose());
  lifetime.defer(releaseRootPieces);
  let rejectedRoots = 0;
  for (let s = 24; s < track.length; s += 130) {
    if (s > hollowData.entry && s < hollowData.exit) continue;
    if (s >= 3970 && s < 5010) continue;
    const f = track.sample(s);
    for (const side of [-1, 1]) {
      const top = f.position
        .clone()
        .addScaledVector(f.right, side * 11)
        .addScaledVector(f.up, -6.3);
      // Leave the deck beneath its edge before turning toward soil. A world-down
      // column alone crosses its owning lane when that lane rolls or inverts.
      const neck = top
        .clone()
        .addScaledVector(f.right, side * 12)
        .addScaledVector(f.up, -7);
      const shoulder = top
        .clone()
        .addScaledVector(f.right, side * 32)
        .addScaledVector(f.up, -18);
      let foot, geometry, fork, joint;
      {
        const outward = f.up
          .clone()
          .multiplyScalar(-1)
          .setY(0)
          .add(
            f.right
              .clone()
              .multiplyScalar(side * 0.65)
              .setY(0),
          );
        if (outward.lengthSq() < 0.1)
          outward.set(f.tangent.z, 0, -f.tangent.x).multiplyScalar(side);
        outward.normalize();
        foot = f.position
          .clone()
          .addScaledVector(outward, 78 + Math.cos(s * 0.134) * 24)
          .addScaledVector(f.tangent, -24 + 44 * Math.sin(s));
        // The full fluted base has to enter the hillside, including its
        // downhill edge. A contact at the centre can expose the bottom cap.
        const radius = s > 5010 && s < 7000 ? 36 : 27;
        foot.y = terrain.surfaceHeight(foot.x, foot.z) - 8;
        for (let i = 0; i < 16; i++) {
          const a = (i * Math.PI) / 8;
          foot.y = Math.min(
            foot.y,
            terrain.surfaceHeight(
              foot.x + radius * Math.cos(a),
              foot.z + radius * Math.sin(a),
            ) - 6,
          );
        }
        // Long bowed grain flows around the rolled section. A second shoot
        // parts from the base and grafts back into the neck below the deck.
        const bow = foot
          .clone()
          .lerp(shoulder, 0.52)
          .addScaledVector(outward, 11)
          .addScaledVector(f.tangent, Math.sin(s) * 12);
        const elbow = shoulder
          .clone()
          .lerp(bow, 0.26)
          .addScaledVector(outward, 4);
        const crown = elbow.clone().lerp(neck, 0.5).lerp(shoulder, 0.57);
        const flare = foot.clone().lerp(bow, 0.17);
        if (s > 5010 && s < 7000) joint = { elbow, crown, bow };
        geometry = createWoodGeometry(
          [foot, flare, bow, elbow, crown, neck, top],
          joint
            ? [27, 16, 10, 11, 9, 6, 2.9]
            : [20, 10.2, 7.8, 6.3, 5, 3.65, 2.55],
          { segments: 26, sides: 11, lobes: 5, fluting: 0.27, seed: s },
        );
        fork = [
          foot,
          bow
            .clone()
            .addScaledVector(outward, -22)
            .addScaledVector(f.tangent, 25),
          shoulder
            .clone()
            .addScaledVector(f.tangent, side * 7)
            .lerp(bow, 0.18),
          neck,
        ];
      }
      // Test the real fluted tube triangles against all road layers, not a
      // handful of centerline samples or an exemption around this attachment.
      if (routeClearance.intersectsGeometry(geometry)) {
        rejectedRoots++;
        geometry.dispose();
        continue;
      }
      rootPieces.push(geometry);
      if (joint)
        graftShoulder({
          track,
          s,
          side,
          ...joint,
          neck,
          routeClearance,
          rootPieces,
        });
      if (fork) {
        const shoot = createWoodGeometry(fork, [8.2, 4.3, 2.3, 1.65], {
          segments: 17,
          sides: 8,
          lobes: 4,
          seed: s,
        });
        if (routeClearance.intersectsGeometry(shoot)) shoot.dispose();
        else rootPieces.push(shoot);
      }
      connections.push({ distance: s, anchor: 'soil' });
    }
  }
  const rootsGeometry = rootPieces.length ? mergeGeometries(rootPieces) : null;
  if (rootPieces.length && !rootsGeometry)
    throw new Error('Living Forest root geometry could not merge');
  if (rootsGeometry) lifetime.own(rootsGeometry);
  releaseRootPieces();
  if (rootsGeometry) {
    const roots = new T.Mesh(rootsGeometry, kit.materials.wood);
    roots.name = 'Living Forest / rooted road foundations';
    roots.userData.attachments = connections;
    roots.receiveShadow = true;
    roots.castShadow = true;
    group.add(roots);
  }
  const water = lifetime.own(
    createRiverWaterLayer({
      id: 'Living Forest / reflective floodplain',
      ...terrain.river,
      quality: 'balanced',
      waterColor: '#107577',
      depthAt: (x, z) => terrain.river.level - terrain.surfaceHeight(x, z),
      distortionScale: 0.6,
      flowSpeed: 7,
      foamStrength: 0.5,
      normalSize: 128,
    }),
  );
  water.init({
    scene: group,
    definition: {
      environment: {
        sun: { position: [0.76, 0.52, 0.42], color: '#ffe1ae' },
      },
    },
  });
  const waterMesh = group.getObjectByName(
    'Living Forest / reflective floodplain',
  );
  const weather = lifetime.own(
    createWeather({
      settings: { wind: 0.65, windDirection: 35, transition: 0 },
      features: {
        rain: false,
        snowfall: false,
        wetness: false,
        snow: false,
        impacts: false,
        audio: false,
      },
      surfaceBounds: { minX: -1400, maxX: 2000, minZ: -1400, maxZ: 2550 },
      fieldResolution: 8,
    }),
  );
  weather.init({
    scene: group,
    camera: view?.camera ?? new T.PerspectiveCamera(),
  });
  const foliageWind = lifetime.own(
    createFoliageWind({ maxOffset: FOLIAGE_MOTION_MARGIN }),
  );
  group.traverse((mesh) => {
    if (mesh.isMesh && mesh.geometry.attributes.windAnchor) {
      // The AO override treats transparent corners of leaf cards as solid.
      // Trees and ledges already carry canopy and contact shade.
      mesh.userData.aoExclude = true;
      foliageWind.bind(mesh);
    }
  });
  // Select the same static phase even when motion starts disabled, so enabling
  // it later continues from this pose instead of snapping from unbent cards.
  foliageWind.update(weather.condition);
  const advancePresentation = createVesperPresentationClock();
  // The mirror belongs to the real scene when rendered; the layer may own a group.
  // Current normals use metre-scaled ripples; the body tint stays visible at grazing angles.
  const metrics = {
    recipe: track.revision,
    trees: accepted.length,
    treeForms: forestKit.prototypes.length,
    shrubs: shrubs.length,
    rocks: rocks.flat().length,
    hollow: hollow.metrics,
    spill: spill.metrics,
    connections: connections.length,
    rejectedRoots,
    oldAssetDependencies: 0,
    loadState: 'ready',
    motion: {
      time: 0,
      windMeshes: foliageWind.stats.meshes,
      maxOffset: FOLIAGE_MOTION_MARGIN,
    },
  };
  group.userData.metrics = metrics;
  let disposed = false,
    lastCamera = new T.Vector3(Infinity, Infinity, Infinity),
    lastQuality;
  const direction = new T.Vector3(),
    relative = new T.Vector3();
  const lastDirection = new T.Vector3();
  function configure(camera, quality) {
    if (!camera) return;
    quality = quality === 'low' ? 'low' : 'high';
    hollow.configure(camera, quality);
    const qualityChanged = lastQuality !== quality;
    camera.getWorldDirection(direction);
    // The upper lake conceals the entire river in the crown corridor.
    if (waterMesh)
      waterMesh.visible = !(
        camera.position.y > 453 &&
        camera.position.z > 750 &&
        camera.position.x > 410
      );
    spill.configure(camera, quality, !waterMesh?.visible);
    const changed =
      direction.dot(lastDirection) < 0.996 ||
      lastCamera.distanceToSquared(camera.position) >
        DETAIL_REFRESH_DISTANCE ** 2 ||
      qualityChanged;
    if (!changed) return;
    understory.configure(camera, quality);
    lastCamera.copy(camera.position);
    lastQuality = quality;
    lastDirection.copy(direction);
    for (const lod of treeLods) {
      let n = 0,
        f = 0;
      for (const item of lod.entries) {
        const distanceSquared = camera.position.distanceToSquared(
          item.detailCenter,
        );
        if (distanceSquared > DRAW_DISTANCE ** 2) continue;
        // Reject only whole crowns well behind the camera. Allow a generous
        // margin for canopy overhang, rearward light and river reflections.
        if (
          relative
            .subVectors(item.detailCenter, camera.position)
            .dot(direction) <
          -item.height * 0.75 - 110
        )
          continue;
        const meshes =
          distanceSquared < DETAIL_DISTANCE[quality] ** 2 ? lod.near : lod.far;
        const index = meshes === lod.near ? n++ : f++;
        meshes.forEach((m) => m.setMatrixAt(index, item.matrix));
      }
      lod.near.forEach((m) => {
        m.count = n;
        m.instanceMatrix.needsUpdate = true;
        m.computeBoundingSphere();
      });
      lod.far.forEach((m) => {
        m.count = f;
        m.instanceMatrix.needsUpdate = true;
        m.computeBoundingSphere();
      });
    }
    let visibleShrubs = 0;
    if (quality !== 'low') {
      for (const shrub of shrubs) {
        if (camera.position.distanceToSquared(shrub.position) > 490 ** 2)
          continue;
        for (const mesh of shrubMeshes)
          mesh.setMatrixAt(visibleShrubs, shrub.matrix);
        visibleShrubs++;
      }
    }
    for (const mesh of shrubMeshes) {
      mesh.visible = visibleShrubs > 0;
      mesh.count = visibleShrubs;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    if (waterMesh && qualityChanged) {
      waterMesh.reflectionStride = quality === 'low' ? 8 : 3;
      waterMesh.renderTarget.setSize(
        quality === 'low' ? 512 : 768,
        quality === 'low' ? 512 : 768,
      );
    }
  }
  configure(view?.camera, settings.quality);
  return {
    group,
    ready: Promise.resolve(),
    update(frame = {}) {
      if (disposed) return;
      const currentSettings = frame.settings ?? settings;
      configure(frame.camera ?? view?.camera, currentSettings.quality);
      const presentation = advancePresentation({
        ...frame,
        settings: currentSettings,
      });
      spill.update(frame, presentation);
      sunlight(presentation, currentSettings);
      weather.configure({ paused: presentation.paused });
      weather.update(presentation.dt);
      foliageWind.update(weather.condition, {
        reducedMotion: currentSettings.reducedMotion,
      });
      water.update(presentation.dt, {
        time: presentation.time,
        paused: presentation.paused,
        reducedMotion: currentSettings.reducedMotion,
      });
      metrics.motion.time = presentation.time;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      lifetime.dispose();
    },
  };
}
