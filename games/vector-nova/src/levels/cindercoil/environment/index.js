import { createFountains } from './fountains.js';
import { createClinker, addOverflow } from './lake.js';
import { addRim, heatBasalt } from './rim.js';
import { createAmbientClock } from '../../../presentation/ambient-clock.js';
import { lakeHeight, createIsland, createRuptureSpray } from './drawdown.js';
import { addFaultLedges, addScree } from './joints.js';
import * as T from 'three';
import { loadLevelModel } from '../../../assets/level-model.js';
import {
  createRouteClearance,
  groundFrame,
} from '../../../environment/placement.js';
import { sampleCindercoilEvent } from '../mechanics.js';
import { spillAnchors, createSpillGeometry } from '../spill.js';
import { createCindercoilAtmosphere } from '../atmosphere.js';
import {
  createEruption,
  createLavaBank,
  calderaKitURL,
  basaltURL,
  createVolcanicHighlands,
  createVolcanicMaterials,
  createLavaPool,
  volcanicRandom,
  finishVolcanicKit,
} from '@worldkit/environment/volcanic';
import {
  createCalderaTerrain,
  createCalderaHeight,
  disposeOwned,
} from './geometry.js';

const UP = new T.Vector3(0, 1, 0);

function instantiateModule(template, placements, name) {
  const group = new T.Group();
  group.name = name;
  const matrix = new T.Matrix4(),
    transform = new T.Matrix4();
  group.userData.batches = [];
  template.updateMatrixWorld(true);
  template.traverse((node) => {
    if (!node.isMesh) return;
    const instances = new T.InstancedMesh(
      node.geometry,
      node.material,
      placements.length,
    );
    instances.name = `${name} / ${node.name}`;
    instances.receiveShadow = true;
    for (let i = 0; i < placements.length; i += 1) {
      const p = placements[i];
      transform.compose(p.position, p.quaternion, p.scale);
      matrix.multiplyMatrices(transform, node.matrixWorld);
      instances.setMatrixAt(i, matrix);
    }
    instances.computeBoundingSphere();
    group.add(instances);
    group.userData.batches.push({
      mesh: instances,
      sourceMatrix: node.matrixWorld.clone(),
    });
  });
  return group;
}

/** Local world ownership: no cached GLB, shared scene edits or wall-clock animation. */
export function createCindercoilEnvironment({
  track,
  shape = false,
  settings = {},
  loadAsset,
  loadTexture,
} = {}) {
  const ambient = createAmbientClock();
  const group = new T.Group();
  group.name = shape
    ? 'Cindercoil / neutral shape floor'
    : 'Cindercoil / natural caldera';
  if (shape) {
    const floor = new T.Mesh(
      new T.CircleGeometry(2500, 64).rotateX(-Math.PI / 2),
      new T.MeshStandardMaterial({ color: '#37414c', roughness: 1 }),
    );
    floor.position.y = track.groundY - 5;
    group.add(floor);
    return {
      group,
      dispose() {
        disposeOwned(group);
      },
    };
  }
  const fallbackRock = new T.DataTexture(
    new Uint8Array([115, 115, 115, 255]),
    1,
    1,
  );
  fallbackRock.colorSpace = T.SRGBColorSpace;
  fallbackRock.needsUpdate = true;
  const rockTexture = { value: fallbackRock };
  const materials = createVolcanicMaterials({ rockTexture });
  materials.lava.dispose();
  materials.lava = createClinker(rockTexture);
  heatBasalt(materials.basalt, materials.lava.uniforms.time);
  const random = volcanicRandom();
  const clearance = createRouteClearance(track, {
    spacing: 6,
    sidePadding: 17,
    localVertical: [-22, 34],
  });
  const heightAt = createCalderaHeight(track);
  const terrain = createCalderaTerrain(track, materials.basalt, heightAt);
  group.add(terrain);
  addRim(
    group,
    materials.basalt,
    materials.lava.uniforms.time,
    rockTexture,
    heightAt,
    clearance,
  );
  for (const [radius, height, seed, haze] of [
    [1980, 815, 31, '#867985'],
    [2850, 1275, 14, '#99858a'],
  ]) {
    const peaks = createVolcanicHighlands({
      rockTexture,
      radius,
      height,
      seed,
      sunDirection: new T.Vector3(-0.4, 0.63, -0.48),
      haze,
    });
    peaks.userData.aoExclude = true;
    track.bounds.getCenter(peaks.position);
    peaks.position.y = -50;
    group.add(peaks);
  }
  const basin = track.landmarks.basin;
  const lake = createLavaPool(
    basin.radius * 0.73,
    basin.radius * 0.73,
    materials.lava,
  );
  lake.position.set(...basin.center);
  lake.name = 'Cindercoil / falling lava lake';
  lake.position.y = lakeHeight(track, 0);
  const overflow = addOverflow(lake, lake.position.y - basin.lakeY + 17);
  lake.userData.aoExclude = true;
  const eruption = createRuptureSpray(
    track,
    materials.lava.uniforms.time,
    rockTexture,
  );
  group.add(lake, createIsland(track, materials.basalt), eruption.group);
  const floor = createLavaPool(592, 558, materials.lava, 6);
  floor.position.set(basin.center[0], basin.lakeY - 3, basin.center[2]);
  const furnace = createLavaPool(695, 686, materials.lava, 73);
  // Clear the low shoulder of the dip after the spill and the keel below it.
  furnace.name = 'Cindercoil / furnace pool';
  furnace.position.set(-811, -353, 111);
  // The eastern edges hang above the spill trench. Extend each flow
  // down past the deepest exposed cut, following the actual molten lip.
  addOverflow(furnace, 182);
  addOverflow(floor, 132);
  furnace.userData.aoExclude = floor.userData.aoExclude = true;
  group.add(furnace, floor);
  const ruptureLocation = track.landmarks.rupture;
  const wall = new T.Group();
  wall.name = 'Cindercoil / rupture and volumetric channels';
  wall.position.set(
    ruptureLocation.position[0],
    basin.lakeY,
    ruptureLocation.position[2],
  );
  wall.rotation.y = Math.atan2(
    ruptureLocation.direction[0],
    ruptureLocation.direction[2],
  );
  wall.scale.set(0.75, 1.43, 0.8);
  group.add(wall);
  const plungePool = createLavaPool(340, 230, materials.lava, 16);
  plungePool.position.set(0, 1, 100);
  wall.add(plungePool);
  const launch = track.landmarks.launch;
  const ventPosition = new T.Vector3()
    .fromArray(launch.takeoff)
    .lerp(new T.Vector3().fromArray(launch.landing), 0.52);
  ventPosition.y -= 140;
  const lip = track.sample(track.jumps[0].takeoff);
  const ventPool = createLavaPool(43, 32, materials.lava, 31);
  ventPool.position.copy(ventPosition);
  group.add(ventPool);
  const { fountain, ventRim, spatter, ventMaterial } = createEruption({
    time: materials.lava.uniforms.time,
    rockTexture,
  });
  fountain.add(createFountains(rockTexture, materials.lava.uniforms.time));
  fountain.position.copy(ventPosition);
  ventRim.position.copy(ventPosition);
  ventRim.position.y -= 1;
  const ventYaw = Math.atan2(-lip.tangent.z, lip.tangent.x);
  ventRim.rotation.y = ventYaw;
  fountain.rotation.y = ventYaw;
  group.add(fountain, ventRim, spatter);
  const spatterMatrix = new T.Matrix4();
  const spatterPosition = new T.Vector3(),
    spatterScale = new T.Vector3();
  const spatterRotation = new T.Quaternion();
  const atmosphere = createCindercoilAtmosphere(track, ventPosition);
  group.add(atmosphere.group);
  const lights = Array.from({ length: 3 }, () => {
    const light = new T.PointLight('#ff772b', 0, 270, 2);
    light.name = 'Cindercoil / motivated molten bounce';
    group.add(light);
    return light;
  });
  const lightAnchors = [
    new T.Vector3(...basin.center).add(new T.Vector3(0, 35, 0)),
    new T.Vector3(
      ruptureLocation.position[0] + ruptureLocation.direction[0] * 85,
      -214,
      ruptureLocation.position[2] + ruptureLocation.direction[2] * 85,
    ),
    ventPosition.clone().add(new T.Vector3(0, 72, 0)),
  ];
  const poses = [],
    raftPlacements = [],
    animated = [];
  let rafts = null,
    fallingCrust = null;
  const fallingPlacements = [];
  const raftMatrix = new T.Matrix4(),
    raftTransform = new T.Matrix4(),
    raftPosition = new T.Vector3();
  let assetScene = null,
    disposed = false,
    loaded = false,
    overview = false;
  let leftPanel = null,
    rightPanel = null;
  const metrics = {
    assetBytes: 1447244,
    sourceTriangles: 85013,
    textures: 0,
    additionalRenderPasses: 0,
    localLights: 4,
  };
  group.userData.metrics = metrics;
  const placements = [];
  group.userData.clearanceReport = {
    sampleCount: clearance.sampleCount,
    halfWidth: clearance.halfWidth,
    localVertical: clearance.localVertical,
    placements,
  };
  group.userData.setOverview = (active) => {
    overview = Boolean(active);
    group.visible = !overview;
  };

  function accept(gltf) {
    if (disposed) {
      disposeOwned(gltf.scene);
      return;
    }
    assetScene = gltf.scene;
    finishVolcanicKit(assetScene, materials.lava.uniforms.time, rockTexture);
    const template = (name) => {
      const node = assetScene.getObjectByName(name);
      if (!node) throw new Error(`Cindercoil hero kit is missing ${name}`);
      return node;
    };
    for (const name of [
      'rupture_wall',
      'rupture_left',
      'rupture_right',
      'cascade_0',
      'cascade_1',
      'cascade_2',
    ]) {
      const object = template(name).clone(true);
      wall.add(object);
      if (name === 'rupture_left') leftPanel = object;
      if (name === 'rupture_right') rightPanel = object;
      if (name.startsWith('cascade_')) animated.push(object);
    }
    addFaultLedges(wall, materials.basalt, 41, clearance);
    // A separate, permanently flowing rim feeds the Ember basin. The northern
    // fault remains the active rupture, ahead of normal Curtain Reach views.
    const curtains = new T.Group();
    curtains.name = 'Cindercoil / southern layered lava curtains';
    curtains.position.set(-442, -195, 1935);
    curtains.rotation.y = Math.PI - 0.2;
    curtains.scale.set(1.07, 1.56, 1.07);
    for (const name of ['rupture_wall', 'cascade_0', 'cascade_1', 'cascade_2'])
      curtains.add(template(name).clone(true));
    const southernPool = createLavaPool(160, 90, materials.lava, 23);
    southernPool.position.set(0, 1, 92);
    curtains.add(southernPool);
    addFaultLedges(curtains, materials.basalt, 91, clearance);
    group.add(curtains);
    // Cover the deep eroded cut even where the lava surface is exposed
    // through a banked turn. The spill apron already rests on the terrain.
    for (const pool of [plungePool, southernPool, ventPool]) {
      pool.add(createLavaBank(pool.geometry, materials.basalt, 78));
      pool.userData.aoExclude = true;
    }
    const spillZone = track.surgeZones.find((z) => z.kind === 'spill');
    const anchors = spillAnchors(track, spillZone);
    const crater = template('spill_crater').clone(true);
    crater.name = 'Cindercoil / hollow roadside spill crater';
    crater.position.copy(anchors.source);
    crater.rotation.y = anchors.yaw;
    const base = heightAt(anchors.source.x, anchors.source.z) - 3;
    crater.traverse((node) => {
      if (!node.isMesh) return;
      node.geometry = node.geometry.clone();
      const position = node.geometry.attributes.position;
      for (let i = 0; i < position.count; i++) {
        const y = position.getY(i);
        if (y < -16)
          position.setY(
            i,
            -16 + ((y + 16) * (anchors.source.y - base - 16)) / 56,
          );
      }
      position.needsUpdate = true;
      node.geometry.computeVertexNormals();
      node.geometry.computeBoundingBox();
      node.geometry.computeBoundingSphere();
    });
    // The mouth retains its original dimensions; only the lower cone reaches terrain.
    group.add(crater);
    const spillGeometry = createSpillGeometry(track, spillZone, heightAt);
    spillGeometry.flow.dispose();
    const bed = new T.Mesh(spillGeometry.bed, materials.basalt);
    bed.name = 'Cindercoil / rooted crater spill apron';
    bed.receiveShadow = true;
    group.add(bed);
    const spillPool = createLavaPool(26, 20, materials.lava, 81);
    spillPool.position.copy(spillGeometry.outfall);
    group.add(spillPool);
    const spillLight = new T.PointLight('#ff7938', 180, 65, 2);
    spillLight.position
      .copy(anchors.entry.position)
      .addScaledVector(anchors.entry.right, spillZone.side * 20);
    spillLight.position.y += 7;
    group.add(spillLight);
    const coil = track.landmarks.coil;
    const tower = template('hollow_tower').clone(true);
    const towerBounds = new T.Box3().setFromObject(template('hollow_tower'));
    const towerBase = Math.min(coil.baseY, track.groundY - 40);
    const sy =
      (coil.topY - towerBase) / (towerBounds.max.y - towerBounds.min.y);
    tower.position.set(
      coil.center[0],
      towerBase - towerBounds.min.y * sy,
      coil.center[2],
    );
    let towerRadius = 0;
    const towerVertex = new T.Vector3();
    template('hollow_tower').traverse((node) => {
      if (!node.isMesh) return;
      for (let i = 0; i < node.geometry.attributes.position.count; i += 1) {
        towerVertex.fromBufferAttribute(node.geometry.attributes.position, i);
        towerRadius = Math.max(
          towerRadius,
          Math.hypot(towerVertex.x, towerVertex.z),
        );
      }
    });
    tower.scale.set(
      (coil.towerRadius - 1) / towerRadius,
      sy,
      (coil.towerRadius - 1) / towerRadius,
    );
    group.add(tower);
    // Real launch geometry belongs to the road. These broken external braces
    // stay beyond the entire flight/camera corridor and root into basalt feet.
    const jumpFrame = track.sample(track.jumps[0].takeoff);
    const yaw = Math.atan2(jumpFrame.tangent.x, jumpFrame.tangent.z);
    for (const side of [-1, 1]) {
      const pylon = template('broken_launch_pylon').clone(true);
      pylon.position
        .fromArray(launch.takeoff)
        .addScaledVector(jumpFrame.right, side * 72);
      pylon.position.y -= 31;
      pylon.scale.set(
        0.75,
        (pylon.position.y - heightAt(pylon.position.x, pylon.position.z) + 18) /
          70,
        0.95,
      );
      pylon.rotation.y = yaw;
      group.add(pylon);
    }
    // Basalt clusters are composed along every district, with conservative
    // route-space rejection that also protects the fully inverted climb.
    const rock = template('basalt_cluster');
    const clusterBounds = new T.Box3().setFromObject(rock);
    const clusterWidth =
      2 *
      Math.hypot(
        Math.max(Math.abs(clusterBounds.min.x), Math.abs(clusterBounds.max.x)),
        Math.max(Math.abs(clusterBounds.min.z), Math.abs(clusterBounds.max.z)),
      );
    for (let s = 15; s < track.length; s += 162) {
      const frame = groundFrame(track, s);
      for (const side of [-1, 1]) {
        const scale = 0.48 + random() * 1.13;
        const heightScale = scale * (1.3 + random() * 1.05);
        let position,
          accepted = false;
        for (let attempt = 0; attempt < 7; attempt += 1) {
          position = frame.position
            .clone()
            .addScaledVector(
              frame.right,
              side * (98 + attempt * 22 + random() * 12),
            );
          const toe = 20 * scale;
          position.y =
            Math.min(
              heightAt(position.x, position.z),
              heightAt(position.x + toe, position.z),
              heightAt(position.x - toe, position.z),
              heightAt(position.x, position.z + toe),
              heightAt(position.x, position.z - toe),
            ) - 9;
          const top = position.y + clusterBounds.max.y * heightScale;
          if (
            clearance.clears(
              position.x,
              position.z,
              clusterWidth * scale,
              clusterWidth * scale,
              top,
              0,
              position.y + clusterBounds.min.y * heightScale,
            )
          ) {
            accepted = true;
            break;
          }
        }
        if (!accepted) continue;
        if (
          Math.hypot(
            position.x - basin.center[0],
            position.z - basin.center[2],
          ) < 190
        )
          continue;
        const faultDelta = position
          .clone()
          .sub(new T.Vector3(...ruptureLocation.position));
        const faultAcross =
          faultDelta.x * ruptureLocation.direction[2] -
          faultDelta.z * ruptureLocation.direction[0];
        const faultForward =
          faultDelta.x * ruptureLocation.direction[0] +
          faultDelta.z * ruptureLocation.direction[2];
        // Keep the active fault and its plunge basin open to Curtain Reach.
        if (
          Math.abs(faultAcross) < 185 &&
          faultForward > 0 &&
          faultForward < 310
        )
          continue;
        const quaternion = new T.Quaternion().setFromAxisAngle(
          UP,
          random() * Math.PI * 2,
        );
        poses.push({
          position,
          quaternion,
          scale: new T.Vector3(scale, heightScale, scale),
        });

        placements.push({
          type: 'basalt_cluster',
          s,
          position: position.toArray(),
          scale,
          heightScale,
          width: clusterWidth * scale,
          top: position.y + clusterBounds.max.y * heightScale,
          bottom: position.y + clusterBounds.min.y * heightScale,
        });
      }
    }
    // Reserve the detailed sculpted cluster for exposed high ground.
    // The lower placements use only the rooted jointed columns.
    const caps = poses.filter((p, i) => p.position.y > -140 && i % 2);
    group.add(
      instantiateModule(rock, caps, 'Cindercoil / ordinary basalt_cluster'),
    );
    addScree(group, poses, heightAt, materials.basalt, clearance, coil);
    // Thick plates sit above both main lake and cascade plunge basin.
    for (let i = 0; i < 96; i += 1) {
      const onRupture = i >= 60;
      const angle = random() * Math.PI * 2,
        radius = onRupture
          ? Math.sqrt(random()) * 0.88
          : 0.54 + random() * 0.33;
      const position = new T.Vector3(
        Math.cos(angle) * radius * (onRupture ? 173 : basin.radius * 0.718),
        1.5 + random() * 1.4,
        Math.sin(angle) * radius * (onRupture ? 85 : basin.radius * 0.73),
      );
      if (onRupture) {
        position.z += 102;
        position
          .multiply(wall.scale)
          .applyAxisAngle(UP, wall.rotation.y)
          .add(wall.position);
      } else position.add(new T.Vector3(...basin.center));
      const scale = 0.64 + random() * 0.74;
      raftPlacements.push({
        position,
        quaternion: new T.Quaternion().setFromAxisAngle(
          UP,
          random() * Math.PI * 2,
        ),
        scale: new T.Vector3(
          scale,
          0.5 + random() * 0.7,
          scale * (0.55 + random() * 0.7),
        ),
      });
    }
    rafts = instantiateModule(
      template('crust_raft'),
      raftPlacements,
      'Cindercoil / fractured cooling crust rafts',
    );
    for (const { mesh } of rafts.userData.batches) mesh.frustumCulled = false;
    group.add(rafts);
    for (let i = 0; i < 16; i++) {
      fallingPlacements.push({
        position: new T.Vector3(),
        quaternion: new T.Quaternion().setFromAxisAngle(UP, i * 2.4),
        scale: new T.Vector3(
          0.11 + (i % 4) * 0.025,
          0.1,
          0.11 + (i % 4) * 0.025,
        ),
      });
    }
    fallingCrust = instantiateModule(
      template('crust_raft'),
      fallingPlacements,
      'Cindercoil / breaking and falling fault crust',
    );
    fallingCrust.position.copy(wall.position);
    fallingCrust.rotation.copy(wall.rotation);
    fallingCrust.scale.copy(wall.scale);
    group.add(fallingCrust);
    let meshes = 0,
      triangles = 0;
    group.traverse((node) => {
      if (!node.isMesh) return;
      meshes += 1;
      triangles +=
        ((node.geometry.index?.count ??
          node.geometry.attributes.position.count) /
          3) *
        (node.isInstancedMesh ? node.count : 1);
    });
    Object.assign(metrics, {
      meshCount: meshes,
      triangleCount: triangles,
      basaltClusters: poses.length,
      crustRafts: raftPlacements.length,
    });
    loaded = true;
  }
  let ready = Promise.resolve(false);
  if (
    loadAsset ||
    (typeof document !== 'undefined' && typeof location !== 'undefined')
  ) {
    ready = Promise.resolve()
      .then(() => (loadAsset ?? loadLevelModel)(calderaKitURL))
      .then(async (gltf) => {
        accept(gltf);
        if (
          !disposed &&
          (loadTexture ||
            (typeof document !== 'undefined' &&
              typeof location !== 'undefined'))
        ) {
          const texture = await Promise.resolve()
            .then(() =>
              (loadTexture ?? ((url) => new T.TextureLoader().loadAsync(url)))(
                basaltURL,
              ),
            )
            .catch((cause) => {
              throw new Error(
                'The Cindercoil basalt surface could not load. Reload to try again.',
                { cause },
              );
            });
          if (disposed) {
            texture.dispose();
            return false;
          }
          texture.colorSpace = T.SRGBColorSpace;
          texture.wrapS = texture.wrapT = T.RepeatWrapping;
          texture.anisotropy = 8;
          rockTexture.value = texture;
          const bind = (material) => {
            if (material.map === fallbackRock) {
              material.map = texture;
              material.needsUpdate = true;
            }
          };
          bind(materials.basalt);
          assetScene.traverse((node) => {
            for (const material of [node.material].flat().filter(Boolean))
              bind(material);
          });
          fallbackRock.dispose();
          metrics.textures = 1;
        }
        return !disposed;
      })
      .catch((error) => {
        if (!disposed)
          disposeOwned(group, [assetScene], Object.values(materials));
        disposed = true;
        throw error;
      });
  }
  function update(frame = {}) {
    const {
      time = 0,
      state,
      camera,
      settings: currentSettings = settings,
    } = frame;
    if (disposed) return;
    const event = sampleCindercoilEvent(time);
    const motionTime = currentSettings.reducedMotion ? 0 : ambient(frame);
    lake.position.y = lakeHeight(track, time);
    overflow.visible = lake.position.y > basin.lakeY + 1;
    materials.lava.uniforms.time.value = motionTime;
    eruption.update(event.rupture, currentSettings.quality);
    materials.lava.uniforms.pulse.value = event.rupture;
    fountain.scale.y =
      0.025 + event.vent * 0.975 + (event.ventWarning ? 0.54 : 0);
    fountain.rotation.y = ventYaw + Math.sin(motionTime * 0.35) * 0.06;
    ventMaterial.emissiveIntensity = 0.7 + event.vent * 0.45;
    spatter.visible = event.vent > 0.02;
    spatter.count = !spatter.visible
      ? 0
      : currentSettings.reducedMotion
        ? 52
        : currentSettings.quality === 'low'
          ? 182
          : spatter.instanceMatrix.count;
    for (let i = 0; i < spatter.count; i++) {
      // Fragmented fountains flank the gap. At the flight height their
      // inner edges stay outboard of the beacon line, even at peak vent.
      const age =
        (motionTime * (0.19 + (i % 5) * 0.014) + i * 0.61803398875) % 1;
      const side = i % 2 ? 1 : -1;
      const height =
        4 *
        age *
        (1 - age) *
        (launch.takeoff[1] - ventPosition.y + 12 + (i % 11) * 4.4);
      const spread = age * (42 + 15 * Math.sin(i * 13.452));
      const scatter = Math.sin(i * 87.31);
      const across = side * (32 + spread * 0.65);
      spatterPosition
        .copy(ventPosition)
        .addScaledVector(lip.tangent, scatter * (3 + 12 * age))
        .addScaledVector(lip.right, across);
      spatterPosition.y += height * event.vent;
      const size = 0.22 + 1.13 * ((i % 13) / 12) ** 2;
      spatterScale.set(size, size * (1.3 + 7 * Math.abs(0.5 - age)), size);
      spatterRotation.setFromAxisAngle(UP, age * 6 + i);
      spatterMatrix.compose(spatterPosition, spatterRotation, spatterScale);
      spatter.setMatrixAt(i, spatterMatrix);
    }
    spatter.instanceMatrix.needsUpdate = true;
    if (rafts) {
      for (const { mesh, sourceMatrix } of rafts.userData.batches) {
        for (let i = 0; i < raftPlacements.length; i += 1) {
          const p = raftPlacements[i];
          raftPosition.copy(p.position);
          if (i < 60) raftPosition.y += lake.position.y - basin.lakeY;
          const expansion = event.rupture * (i >= 60 ? 5.2 : 1.8);
          raftPosition.x += Math.sin(i * 2.4) * expansion;
          raftPosition.z += Math.cos(i * 2.4) * expansion;
          if (!currentSettings.reducedMotion)
            raftPosition.y += Math.sin(motionTime * 0.38 + i) * 0.38;
          raftTransform.compose(raftPosition, p.quaternion, p.scale);
          raftMatrix.multiplyMatrices(raftTransform, sourceMatrix);
          mesh.setMatrixAt(i, raftMatrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    if (fallingCrust) {
      fallingCrust.visible = event.rupture > 0.02;
      for (const { mesh, sourceMatrix } of fallingCrust.userData.batches) {
        mesh.count = currentSettings.quality === 'low' ? 8 : 16;
        for (let i = 0; i < mesh.count; i++) {
          const p = fallingPlacements[i];
          const age = (motionTime * 0.13 + i * 0.61803398875) % 1;
          const lane = ((i % 3) - 1) * 103;
          raftPosition.set(
            lane + Math.sin(i * 2.3) * 7,
            258 - age * 250,
            48 + age * age * 63,
          );
          raftTransform.compose(
            raftPosition,
            p.quaternion,
            p.scale.clone().multiplyScalar(Math.max(0.001, event.rupture)),
          );
          raftMatrix.multiplyMatrices(raftTransform, sourceMatrix);
          mesh.setMatrixAt(i, raftMatrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    atmosphere.update({
      state,
      time,
      camera,
      settings: currentSettings,
      motion: frame.motion,
    });
    if (leftPanel) leftPanel.position.x = -event.rupture * 32;
    if (rightPanel) rightPanel.position.x = event.rupture * 32;
    for (const [index, channel] of animated.entries()) {
      channel.scale.z =
        index === 1 ? 0.08 + event.rupture * 1.12 : 0.85 + event.rupture * 0.26;
      channel.position.y = currentSettings.reducedMotion
        ? 0
        : Math.sin(motionTime * 0.47 + index) * 0.55;
    }
    if (camera?.position) {
      const anchors = lightAnchors
        .map((position, index) => ({
          position,
          index,
          distance: position.distanceTo(camera.position),
        }))
        .sort((a, b) => a.distance - b.distance);
      for (const [index, light] of lights.entries()) {
        const anchor = anchors[index];
        light.position.copy(anchor.position);
        if (anchor.index === 0) light.position.y = lake.position.y + 14;
        const strength =
          anchor.index === 1
            ? 1 + event.rupture * 0.5
            : anchor.index === 2
              ? 1 + event.vent * 0.35
              : 1;
        if (anchor.index === 2)
          light.position.y = ventPosition.y + 72 + event.vent * 75;
        light.intensity = overview
          ? 0
          : (anchor.index === 2 ? 52200 : 10500) *
            strength *
            (anchor.index === 1
              ? 1
              : 1 - T.MathUtils.smoothstep(anchor.distance, 260, 560));
      }
    }
    group.userData.presentation = {
      loaded,
      lakeY: lake.position.y,
      rupture: event.rupture,
      vent: event.vent,
      time,
      reducedMotion: Boolean(currentSettings.reducedMotion),
      quality: currentSettings.quality ?? 'high',
    };
  }
  return {
    group,
    ready,
    update,
    reset() {
      update({ time: 0, settings });
    },
    setReflection(texture) {
      for (const material of Object.values(materials))
        if (material.isMeshStandardMaterial) {
          material.envMap = texture;
          material.needsUpdate = true;
        }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      loaded = false;
      disposeOwned(group, [assetScene], Object.values(materials));
      poses.length = 0;
      raftPlacements.length = 0;
      animated.length = 0;
    },
  };
}
