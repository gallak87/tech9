import { inductionRings } from './rings.js';
import { createLaunchYard } from './launch.js';
import * as THREE from 'three';
import {
  createRouteClearance,
  groundFrame,
} from '../../../environment/placement.js';
import {
  dockingWheel,
  horizonArray,
  loadingArm,
  logisticsQuay,
  transferBerth,
} from './berth.js';
import { compileSite, partBounds } from './geometry.js';
import { createGantryParts } from './gantries.js';
import { createOrbitalMaterials } from './materials.js';
import { drydock, solarGarden, habitat, freightPort, relay } from './models.js';
import { fuelDepot, observatory, wheelStation } from './stations.js';

const UP = new THREE.Vector3(0, 1, 0);

function boxClears(clearance, box) {
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  return clearance.clears(
    center.x,
    center.z,
    size.x + 4,
    size.z + 4,
    box.max.y + 2,
    0,
    box.min.y - 2,
  );
}

// These are composed districts, not a random distribution. Large silhouettes
// alternate with open planet vistas. A site's COMPLETE manufactured assembly
// moves outward if its conservative bounds meet the rolled driving envelope;
// clearance never erases ribs or cuts holes into an authored vessel.
const SITES = [
  {
    name: 'Periapsis / thermal sails',
    distance: 570,
    offset: 222,
    height: 12,
    yaw: -0.46,
    roll: 0.7,
    build: () => solarGarden({ wings: 3, radiator: true }),
  },
  {
    name: 'Horizon / paired observatory',
    world: [584, 138, 692],
    yaw: 0.683,
    build: () => horizonArray(observatory()),
  },
  {
    name: 'Ocean / logistics quay',
    distance: 1980,
    offset: -132,
    height: -22,
    yaw: 0.13,
    build: () => logisticsQuay(freightPort()),
  },
  {
    name: 'Tug dock / cryogenic tanker',
    distance: 2290,
    offset: 190,
    height: -40,
    yaw: -0.25,
    build: transferBerth,
  },
  {
    name: 'Orbital / freight tug',
    distance: 4610,
    offset: -220,
    height: -82,
    yaw: -0.18,
    build: freightPort,
  },
  {
    name: 'Polar arc / construction',
    distance: 4930,
    offset: -282,
    height: -70,
    yaw: -0.25,
    build: () => drydock({ unfinished: true, scale: 1 }),
  },
  {
    name: 'Limb / solar array',
    distance: 5360,
    offset: 255,
    height: -115,
    yaw: 0.62,
    roll: 0.47,
    build: () => solarGarden({ wings: 4 }),
  },
  {
    name: 'Apex / navigation relay',
    distance: 5840,
    offset: 126,
    height: 40,
    yaw: 0.1,
    build: relay,
  },
  {
    name: 'Approach / pressurised berth',
    distance: 7630,
    offset: 246,
    height: 63,
    yaw: 0.14,
    build: () => drydock(),
  },
  {
    name: 'Keel / docking control',
    distance: 8220,
    offset: 128,
    height: 24,
    yaw: 0.12,
    build: () => loadingArm(habitat(), 18, 42, -18, 1),
  },
  {
    name: 'Far anchorage / station 02',
    world: [-1380, 177, -635],
    yaw: -0.52,
    roll: 0.32,
    scale: 4.65,
    build: () => dockingWheel(wheelStation()),
  },
  {
    name: 'Far anchorage / station 04',
    world: [1950, 120, -770],
    yaw: -0.5,
    scale: 2.5,
    build: observatory,
  },
  {
    name: 'Far anchorage / station 06',
    world: [1530, 540, 2330],
    yaw: 0.9,
    scale: 2.35,
    build: fuelDepot,
  },
];
export function createOrbitalEnvironment(track) {
  const group = new THREE.Group();
  group.name = 'Asterion / orbital assembly yards';
  const materials = createOrbitalMaterials();
  const yard = createLaunchYard(materials);
  group.add(yard.group);
  const clearance = createRouteClearance(track);
  const placements = [];
  const lodSites = [];
  let primitiveCount = 0;

  for (const definition of SITES) {
    const parts = definition.build();
    const frame = definition.world
      ? null
      : groundFrame(track, definition.distance);
    const position = definition.world
      ? new THREE.Vector3(...definition.world)
      : frame.position.clone();
    const yaw =
      (frame ? Math.atan2(frame.tangent.x, frame.tangent.z) : 0) +
      definition.yaw;
    const rotation = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
    if (definition.roll)
      rotation.multiply(
        new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 0, 1),
          definition.roll,
        ),
      );
    const scale = new THREE.Vector3().setScalar(definition.scale ?? 1);
    const transform = new THREE.Matrix4();
    let bounds;
    let chosenOffset = definition.offset ?? 0;
    let accepted = false;
    for (let attempt = 0; attempt <= 16; attempt += 1) {
      if (frame) {
        chosenOffset =
          definition.offset + Math.sign(definition.offset) * attempt * 24;
        position
          .copy(frame.position)
          .addScaledVector(frame.right, chosenOffset);
        position.y += definition.height;
      }
      transform.compose(position, rotation, scale);
      bounds = partBounds(parts, transform);
      if (bounds.every((box) => boxClears(clearance, box))) {
        accepted = true;
        break;
      }
      if (!frame) break;
    }
    if (!accepted) {
      parts.dispose();
      throw new Error(
        `Orbital assembly cannot clear the route: ${definition.name}`,
      );
    }
    const compiled = compileSite(parts, materials, transform, definition.name);
    group.add(compiled.group);
    const siteBounds = new THREE.Box3();
    for (const box of bounds) siteBounds.union(box);
    const sphere = siteBounds.getBoundingSphere(new THREE.Sphere());
    lodSites.push({
      details: compiled.details,
      centers: [sphere.center],
      radius: sphere.radius,
    });
    placements.push({
      name: definition.name,
      distance: definition.distance ?? null,
      position: position.toArray(),
      offset: chosenOffset,
      primitiveCount: parts.entries.length,
      bounds: bounds.map((box) => [box.min.toArray(), box.max.toArray()]),
    });
    primitiveCount += parts.entries.length;
    parts.dispose();
  }

  // These structures deliberately attach to the road. They are checked in
  // the local driving frame, separately from the free-floating shipyards.
  let attachedParts = 0;
  for (const [parts, name] of [
    [createGantryParts(track), 'transfer collars'],
    [inductionRings(track), 'induction rings'],
  ]) {
    const assembly = compileSite(
      parts,
      { ...materials, induction: materials.receiver },
      new THREE.Matrix4(),
      'Asterion / ' + name,
    );
    group.add(assembly.group);
    attachedParts += parts.entries.length;
    parts.dispose();
    if (assembly.details.length)
      lodSites.push({
        details: assembly.details,
        centers: track.jumps
          .flatMap((j) => [j.takeoff, j.landingStart])
          .map((s) => track.sample(s).position),
        radius: 70,
      });
  }
  primitiveCount += attachedParts;
  let triangleCount = 0,
    meshCount = 0;
  group.traverse((node) => {
    if (!node.isMesh) return;
    meshCount++;
    const g = node.geometry;
    triangleCount += (g.index?.count ?? g.attributes.position.count) / 3;
  });

  group.userData.metrics = {
    meshCount,
    triangleCount,
    primitiveCount,
    attachedParts,
    sites: SITES.length,
    textures: 2,
    strategy:
      'Merged material batches per district; distance-limited construction details',
  };
  group.userData.clearanceReport = {
    sampleCount: clearance.sampleCount,
    localVertical: clearance.localVertical,
    halfWidth: clearance.halfWidth,
    extraMargin: 2,
    collisions: 0,
    placements,
  };
  group.userData.update = (cameraPosition, frame) => {
    if (frame?.state) yard.update(frame);
    for (const site of lodSites) {
      const visible = site.centers.some(
        (center) => cameraPosition.distanceTo(center) - site.radius < 760,
      );
      for (const detail of site.details) detail.visible = visible;
    }
  };
  const borrowedTextures = new Set();
  group.userData.setReflection = (texture) => {
    borrowedTextures.add(texture);
    for (const material of Object.values(materials)) {
      material.envMap = texture;
      material.needsUpdate = true;
    }
  };
  let disposed = false;
  group.userData.dispose = () => {
    if (disposed) return;
    disposed = true;
    group.traverse((node) => {
      if (node.isMesh) node.geometry.dispose();
    });
    const textures = new Set();
    for (const material of Object.values(materials)) {
      for (const value of Object.values(material))
        if (value?.isTexture && !borrowedTextures.has(value))
          textures.add(value);
      material.dispose();
    }
    for (const texture of textures) texture.dispose();
  };
  return group;
}
