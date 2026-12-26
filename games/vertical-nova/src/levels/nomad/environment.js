import { fitReceiverWorks } from './receiver-works.js';
import * as T from 'three';
import { loadLevelModel } from '../../assets/level-model.js';
import { beamTransform } from '../../track/geometry.js';
import { collectRoadSurfaces } from '../../pickups/device-mount.js';
import { assetURL } from '../../assets/url.js';
import { sampleCarrierMotion, NOMAD_MOTION_RULES } from './motion.js';
import { createNomadDust } from './dust.js';
import { createNomadDistricts } from './districts.js';
import { createNomadGuidance } from './guidance.js';
import { createNomadAirGuidance } from './air-guidance.js';
import { createNomadFleetBatches } from './fleet-batches.js';
import { createNomadCompanions } from './companions.js';
import { bindNomadArmourFinish } from './armour-finish.js';
import { createNomadWheelContacts } from './wheel-contact.js';
import { createNomadHallMachinery } from './hall-machinery.js';
import { createNomadTerrain } from './terrain.js';
import {
  bindConvoyPart,
  createConvoyPortalGeometry,
  createConvoyPortalMaterial,
  finishSaltPlain,
  createSaltWakes,
  createBasinRanges,
} from '@worldkit/environment/industrial';
import kitManifest from '../../../assets/levels/nomad/blender/carrier-kit-provenance.json' with { type: 'json' };

/** Ground-going procession with attached working districts and salt wakes. */
export function createNomadEnvironment({
  track,
  shape = false,
  road = null,
  prototypeOnly = false,
  settings = {},
  loadAsset = loadLevelModel,
}) {
  const group = new T.Group();
  group.name = 'Nomad / the salt procession';
  const geometries = new Set(),
    materials = new Set(),
    instances = new Set();
  const carrierRoots = new Map(),
    freight = [];
  const clock = { value: 0 };
  const visualCarriers = [...track.carriers, ...createNomadCompanions(track)];
  const axleSites = kitManifest.prototypes
    .find((p) => p.name === 'nomad_carrier')
    .anchors.filter((a) => a.kind === 'wheel');
  const halfTrack = Math.max(...axleSites.map((a) => Math.abs(a.position[0])));
  const wheelbase = Math.max(...axleSites.map((a) => Math.abs(a.position[2])));
  const fleetFootprints = visualCarriers.map(
    (c) =>
      new T.Vector4(
        c.origin.x,
        c.origin.z,
        halfTrack * c.scale.x,
        wheelbase *
          c.scale.z *
          new T.Vector3(0, 0, 1).applyQuaternion(c.quaternion).z,
      ),
  );
  const salt = finishSaltPlain(
    new T.MeshStandardMaterial({
      color: '#d7d9d3',
      roughness: 0.94,
      metalness: 0,
    }),
    { travel: clock, fleet: shape ? [] : fleetFootprints },
  );
  materials.add(salt);
  const districts = createNomadDistricts({
    track,
    finish: road?.finish,
    shape,
  });
  const hall = createNomadHallMachinery({ track, finish: road?.finish, shape });
  const terrain = createNomadTerrain({
    track,
    shape,
    floorMaterial: salt,
    travel: clock,
    loadAsset,
  });

  const visualTrack = Object.create(track);
  visualTrack.carriers = visualCarriers;
  const dust = shape ? null : createNomadDust({ track: visualTrack, settings });
  const rim = shape
    ? null
    : createBasinRanges({
        grade: track.saltPlane.grade,
        edges: [-1, 1].map((side) => {
          const edge =
            (side < 0 ? track.bounds.min.x : track.bounds.max.x) + side * 2250;
          return { edge, side, base: track.groundHeightAt(edge, 0) };
        }),
      });
  if (rim) group.add(rim.group);
  const wakes = dust
    ? createSaltWakes({
        fleet: fleetFootprints,
        texture: dust.texture,
        grade: track.saltPlane.grade,
      })
    : null;
  if (wakes) group.add(wakes.mesh);
  const contacts = shape
    ? null
    : createNomadWheelContacts({ track, carriers: visualCarriers });
  const guidance = road
    ? createNomadGuidance({ track, surfaces: collectRoadSurfaces(road.group) })
    : null;
  const airGuidance = createNomadAirGuidance({ track, shape });
  group.add(districts.group);
  group.add(hall.group);
  group.add(terrain.group);
  if (dust) group.add(dust.group);
  if (contacts) group.add(contacts.group);
  if (guidance) group.add(guidance.group);
  group.add(airGuidance.group);
  const hullGrey = new T.MeshStandardMaterial({
    color: '#a29a88',
    roughness: 0.8,
    metalness: 0.15,
  });
  materials.add(hullGrey);
  const greyGeometry = new T.BoxGeometry(1, 1, 1);
  geometries.add(greyGeometry);
  for (const carrier of visualCarriers) {
    const root = new T.Group();
    root.name = carrier.name;
    root.position.copy(carrier.origin);
    root.quaternion.copy(carrier.quaternion);
    root.scale.copy(carrier.scale);
    carrierRoots.set(carrier.id, root);
    group.add(root);
    if (shape || (prototypeOnly && ![0, 5, 6].includes(carrier.index))) {
      for (const side of [-1, 1]) {
        const shoulder = new T.Mesh(greyGeometry, hullGrey);
        shoulder.position.set(side * 74, 78, 0);
        shoulder.scale.set(24, 98, 740);
        shoulder.castShadow = true;
        shoulder.receiveShadow = true;
        root.add(shoulder);
      }
    }
  }
  if (!shape && !prototypeOnly) {
    fitReceiverWorks(track, carrierRoots, geometries, materials, road?.finish);
    const doors = createConvoyPortalMaterial({ finish: road?.finish });
    materials.add(doors);
    for (const { id, portalRole: role, index } of track.carriers) {
      if (!role) continue;
      const geometry = createConvoyPortalGeometry({ bay: index + 1, role });
      geometries.add(geometry);
      const entrance = new T.Mesh(geometry, doors);
      entrance.name = 'Loading gear / ' + id;
      entrance.receiveShadow = true;
      carrierRoots.get(id).add(entrance);
    }
  }
  const wheelOrigins = visualCarriers.map(
    (c) => carrierRoots.get(c.id).position,
  );
  let source = null,
    fleet = null,
    disposed = false,
    failed = false;
  const sources = new Set();
  const disposeModels = (scenes) => {
    const gs = new Set(),
      ms = new Set(),
      ts = new Set();
    for (const scene of scenes)
      scene.traverse((object) => {
        if (object.geometry) gs.add(object.geometry);
        for (const material of Array.isArray(object.material)
          ? object.material
          : [object.material]) {
          if (!material) continue;
          ms.add(material);
          for (const value of Object.values(material))
            if (value?.isTexture) ts.add(value);
        }
      });
    for (const geometry of gs) geometry.dispose();
    for (const material of ms) material.dispose();
    for (const texture of ts)
      if (!road?.finish?.ownedTextures.has(texture)) texture.dispose();
  };
  const releaseSource = () => {
    disposeModels(sources);
    sources.clear();
    source = null;
  };
  const ownedLoad = (path) =>
    Promise.resolve()
      .then(() => loadAsset(assetURL(path)))
      .then(({ scene }) => {
        if (disposed || failed) {
          disposeModels([scene]);
          return null;
        }
        sources.add(scene);
        return scene;
      });
  const modelsReady = shape
    ? Promise.resolve()
    : Promise.all([
        ownedLoad('assets/levels/nomad/carrier-kit.glb.gz'),
        ownedLoad('assets/levels/nomad/route-supports.glb.gz'),
        ownedLoad('assets/levels/nomad/receiver-crown.glb.gz'),
        ownedLoad('assets/levels/nomad/interior-freight.glb.gz'),
        ownedLoad('assets/levels/nomad/companion-armour.glb.gz'),
        ownedLoad('assets/levels/nomad/saltwind-gallery.glb.gz'),
        ownedLoad('assets/levels/nomad/wallride-service.glb.gz'),
      ])
        .then(
          ([
            scene,
            supportScene,
            crownScene,
            interiorScene,
            armourScene,
            saltwindScene,
            wallrideScene,
          ]) => {
            source = scene;
            if (disposed) {
              releaseSource();
              return;
            }
            const hull = source.getObjectByName('nomad_carrier');
            const wheel = source.getObjectByName('nomad_wheel');
            const cargo = source.getObjectByName('nomad_freight');
            if (!hull || !wheel || !cargo)
              throw new Error(
                'Nomad carrier kit is missing a required prototype.',
              );
            source.updateMatrixWorld(true);
            const baseMaterials = new Map();
            source.traverse((mesh) => {
              if (mesh.isMesh)
                for (const material of Array.isArray(mesh.material)
                  ? mesh.material
                  : [mesh.material])
                  baseMaterials.set(material.name, material);
            });
            const discarded = new Set();
            for (const extra of [
              supportScene,
              crownScene,
              interiorScene,
              armourScene,
              saltwindScene,
              wallrideScene,
            ])
              extra.traverse((mesh) => {
                if (!mesh.isMesh) return;
                const aliases = (material) => {
                  const alias = baseMaterials.get(material.name);
                  if (alias && alias !== material) discarded.add(material);
                  return alias ?? material;
                };
                mesh.material = Array.isArray(mesh.material)
                  ? mesh.material.map(aliases)
                  : aliases(mesh.material);
              });
            for (const material of discarded) material.dispose();
            const finishedMaterials = new Set();
            for (const scene of [
              source,
              supportScene,
              crownScene,
              interiorScene,
              armourScene,
              saltwindScene,
              wallrideScene,
            ])
              scene.traverse((mesh) => {
                if (!mesh.isMesh) return;
                mesh.geometry.setAttribute(
                  'industrialCoord',
                  mesh.geometry.attributes.position.clone(),
                );
                for (const material of Array.isArray(mesh.material)
                  ? mesh.material
                  : [mesh.material]) {
                  if (
                    finishedMaterials.has(material) ||
                    /rubber|amber|glazing/.test(material.name)
                  )
                    continue;
                  finishedMaterials.add(material);
                  const kind = /ivory|oxide/.test(material.name)
                    ? 'shell'
                    : /navy|machinery/.test(material.name)
                      ? 'dark'
                      : 'steel';
                  const finish = road?.finish;
                  bindConvoyPart(material, finish, kind);
                  if (finish) bindNomadArmourFinish(material);
                }
              });
            const anchors = kitManifest.prototypes.find(
              (part) => part.name === 'nomad_carrier',
            ).anchors;
            fleet = createNomadFleetBatches({
              track,
              settings,
              source,
              excludeHullIds: saltwindScene.getObjectByName(
                'nomad_saltwind_hull',
              )
                ? ['nomad-saltwind']
                : [],
              carriers: visualCarriers.filter(
                (carrier) =>
                  !prototypeOnly || [0, 5, 6].includes(carrier.index),
              ),
            });
            group.add(fleet.group);
            if (!prototypeOnly) {
              const sourceArmour = armourScene.getObjectByName(
                'nomad_companion_armour',
              );
              if (!sourceArmour)
                throw new Error('Nomad companion armour is missing.');
              for (const id of [
                'nomad-companion-starboard-heavy',
                'nomad-companion-port-tender',
              ]) {
                const armour = sourceArmour.clone(true);
                // Both inward shoulders retain the same fitted source sockets.
                if (id.endsWith('port-tender')) armour.scale.x = -1;
                armour.traverse((mesh) => {
                  if (mesh.isMesh) {
                    mesh.castShadow = true;
                    mesh.receiveShadow = true;
                  }
                });
                carrierRoots.get(id).add(armour);
              }
            }
            for (const carrier of track.carriers) {
              if (prototypeOnly && ![0, 5, 6].includes(carrier.index)) continue;
              const root = carrierRoots.get(carrier.id);
              if (carrier.id === 'nomad-portside-dive') {
                const sourceWall = wallrideScene.getObjectByName(
                  'nomad_wallride_service',
                );
                if (!sourceWall)
                  throw new Error('Nomad Portside service belt is missing.');
                const wall = sourceWall.clone(true);
                wall.traverse((mesh) => {
                  if (mesh.isMesh) {
                    mesh.castShadow = true;
                    mesh.receiveShadow = true;
                  }
                });
                root.add(wall);
              }
              if (carrier.id === 'nomad-saltwind') {
                const sourceHull = saltwindScene.getObjectByName(
                  'nomad_saltwind_hull',
                );
                if (sourceHull) {
                  const hull = sourceHull.clone(true);
                  hull.traverse((mesh) => {
                    if (mesh.isMesh) {
                      mesh.castShadow = true;
                      mesh.receiveShadow = true;
                    }
                  });
                  root.add(hull);
                }
                const sourceGallery = saltwindScene.getObjectByName(
                  'nomad_saltwind_gallery',
                );
                if (!sourceGallery)
                  throw new Error('Nomad Saltwind service wing is missing.');
                const gallery = sourceGallery.clone(true);
                gallery.traverse((mesh) => {
                  if (mesh.isMesh) {
                    mesh.castShadow = true;
                    mesh.receiveShadow = true;
                  }
                });
                root.add(gallery);
              }
              if (carrier.id === 'nomad-freight-cathedral') {
                const sourceInterior = interiorScene.getObjectByName(
                  'nomad_interior_freight',
                );
                if (!sourceInterior)
                  throw new Error('Nomad freight installation is missing.');
                const interior = sourceInterior.clone(true);
                interior.traverse((mesh) => {
                  if (mesh.isMesh) {
                    mesh.castShadow = true;
                    mesh.receiveShadow = true;
                  }
                });
                root.add(interior);
              }
              if (carrier.id === 'nomad-passing-deck') {
                const sourceCrown = crownScene.getObjectByName(
                  'nomad_receiver_crown',
                );
                if (!sourceCrown)
                  throw new Error('Nomad receiving cargo crown is missing.');
                const crown = sourceCrown.clone(true);
                crown.traverse((mesh) => {
                  if (mesh.isMesh) {
                    mesh.castShadow = true;
                    mesh.receiveShadow = true;
                  }
                });
                root.add(crown);
              }
              const sourceSupports = supportScene.getObjectByName(carrier.id);
              if (sourceSupports) {
                const supports = sourceSupports.clone(true);
                supports.traverse((mesh) => {
                  if (mesh.isMesh) {
                    mesh.castShadow = true;
                    mesh.receiveShadow = true;
                  }
                });
                root.add(supports);
              }
              for (const anchor of anchors.filter(
                (entry) => entry.kind === 'freight-hook',
              )) {
                const container = cargo.clone(true);
                container.position.fromArray(anchor.safeLoadCentre);
                container.traverse((mesh) => {
                  if (mesh.isMesh) {
                    mesh.castShadow = true;
                    mesh.receiveShadow = true;
                  }
                });
                root.add(container);
                const cableGeometry = new T.CylinderGeometry(0.28, 0.28, 1, 6);
                geometries.add(cableGeometry);
                const cables = new T.InstancedMesh(
                  cableGeometry,
                  baseMaterials.get('Nomad / navy structural steel'),
                  4,
                );
                cables.name = 'Nomad / crane hook and suspended load stays';
                cables.castShadow = true;
                instances.add(cables);
                root.add(cables);
                freight.push({ container, carrier, anchor, cables });
              }
            }
            update();
          },
        )
        .catch((cause) => {
          failed = true;
          dispose();
          throw new Error(
            'The Nomad carrier kit could not load. Reload to try again.',
            { cause },
          );
        });
  const ready = Promise.all([modelsReady, terrain.ready]).catch((cause) => {
    failed = true;
    terrain.dispose();
    rim?.dispose();
    releaseSource();
    throw cause;
  });
  const eyeSpace = new T.Matrix4(),
    eyePoint = new T.Vector3();
  function update(frame = {}) {
    if (disposed) return;
    const camera = frame.camera;
    if (camera) {
      group.updateWorldMatrix(true, false);
      eyeSpace.multiplyMatrices(camera.matrixWorldInverse, group.matrixWorld);
    }
    const time = track.presentationTime;
    clock.value = time * NOMAD_MOTION_RULES.convoySpeed;
    for (const carrier of visualCarriers) {
      const root = carrierRoots.get(carrier.id);
      root.position
        .copy(carrier.origin)
        .add(sampleCarrierMotion(carrier, time).translation);
      // At 14 km the exponential salt fog leaves less than 1% contrast.
      // Allow another 2 km for the long bow and outriggers. Use view depth
      // just like the shader so the edges of the wide-angle view stay intact.
      root.visible =
        !camera ||
        eyePoint.copy(root.position).applyMatrix4(eyeSpace).z > -16000;
      const run = road?.owners?.get(carrier.id);
      if (run) run.visible = root.visible;
    }
    for (const [index, c] of visualCarriers.entries()) {
      const p = carrierRoots.get(c.id).position;
      fleetFootprints[index].x = p.x;
      fleetFootprints[index].y = p.z;
    }
    for (const district of districts.group.children) {
      const hull = carrierRoots.get(district.userData.carrierId);
      if (hull) district.visible = hull.visible;
    }
    fleet?.update(frame);
    const matrix = new T.Matrix4();
    for (const { container, carrier, anchor, cables } of freight) {
      const sway =
        Math.sin(
          ((frame.settings?.reducedMotion ?? settings.reducedMotion)
            ? 0
            : time * 0.48) +
            carrier.index * 0.7,
        ) * 2;
      container.position
        .fromArray(anchor.safeLoadCentre)
        .add(new T.Vector3(sway, 0, 0));
      container.rotation.z = sway * 0.012;
      const hook = new T.Vector3().fromArray(anchor.position);
      for (let index = 0; index < 4; index++) {
        const corner = new T.Vector3(
          index & 1 ? 10 : -10,
          10.3,
          index & 2 ? 15 : -15,
        )
          .applyEuler(container.rotation)
          .add(container.position);
        const transform = beamTransform(hook, corner, 0.55);
        matrix.compose(
          transform.position,
          transform.quaternion,
          transform.scale,
        );
        cables.setMatrixAt(index, matrix);
      }
      cables.instanceMatrix.needsUpdate = true;
      if (!cables.boundingSphere) {
        cables.computeBoundingSphere();
        cables.boundingSphere.radius += 4;
      }
    }
    districts.update(frame);
    hall.update(frame);
    terrain.update(frame);
    rim?.update({
      cameraZ: frame.camera?.position.z ?? 0,
      travel: clock.value,
    });
    dust?.update(frame);
    wakes?.update(
      wheelOrigins,
      (frame.settings ?? settings).reducedMotion ? 0 : time,
    );
    contacts?.update(frame);
    guidance?.update(frame);
    airGuidance.update(frame);
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    group.removeFromParent();
    group.clear();
    districts.dispose();
    hall.dispose();
    terrain.dispose();
    rim?.dispose();
    wakes?.dispose();
    dust?.dispose();
    contacts?.dispose();
    guidance?.dispose();
    airGuidance.dispose();
    fleet?.dispose();
    for (const instance of instances) instance.dispose();
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    releaseSource();
  }
  return { group, ready, carrierRoots, update, dispose };
}
