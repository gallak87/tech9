import * as T from 'three';
import { finishUmbraAssets } from './materials.js';
import { loadUmbraSurface } from './surfaces.js';
import { loadLevelModel } from '../../../assets/level-model.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { UMBRA_ASSET_URL } from './constants.js';

export function collectUmbraAssets(scene, surfaceTexture = null) {
  scene.updateMatrixWorld(true);
  finishUmbraAssets(scene, surfaceTexture);
  const geometries = new Set(),
    materials = new Set();
  scene.traverse((node) => {
    if (node.geometry) geometries.add(node.geometry);
    for (const material of Array.isArray(node.material)
      ? node.material
      : [node.material])
      if (material) materials.add(material);
  });
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    surfaceTexture?.dispose();
  };
  const names = [
    'terrace',
    'gallery',
    'pier',
    'wall',
    'wall_solid',
    'wall_breach',
    'lens',
    'vault',
    'instrument',
    'rib',
    'event_stretched',
    'event_fragmented',
  ];
  // Validate the loaded kit before allocating merged copies. Failed selected
  // assets belong to this loader and must release their originals as well.
  for (const name of names) {
    if (!scene.getObjectByName(name)) {
      dispose();
      throw new Error(`Umbra architecture missing required ${name}`);
    }
  }
  function flatten(root) {
    const byMaterial = new Map();
    const inverse = root.matrixWorld.clone().invert();
    root.traverse((node) => {
      if (!node.isMesh) return;
      const geometry = node.geometry.clone();
      geometry.applyMatrix4(
        new T.Matrix4().multiplyMatrices(inverse, node.matrixWorld),
      );
      // Retain CPU-baked member contact occlusion through material batching.
      for (const key of Object.keys(geometry.attributes))
        if (!['position', 'normal', 'color', '_umbralight'].includes(key))
          geometry.deleteAttribute(key);
      const list = byMaterial.get(node.material) ?? [];
      // The Blender kit shares vertices within each authored batch. Preserve
      // those indices through both the static and deforming member copies.
      list.push(geometry);
      byMaterial.set(node.material, list);
    });
    return [...byMaterial].map(([material, entries]) => {
      const geometry = mergeGeometries(entries, false);
      entries.forEach((part) => part.dispose());
      geometry.computeBoundingSphere();
      geometries.add(geometry);
      return { geometry, material };
    });
  }
  const templates = {};
  const practicals = {};
  for (const name of names) {
    const root = scene.getObjectByName(name);
    if (!root) throw new Error(`Umbra architecture missing required ${name}`);
    templates[name] = flatten(root);
    const inverse = root.matrixWorld.clone().invert();
    practicals[name] = [];
    root.traverse((node) => {
      if (node.name.startsWith('practical_warm'))
        practicals[name].push(
          node.getWorldPosition(new T.Vector3()).applyMatrix4(inverse),
        );
    });
  }
  const instrument = scene.getObjectByName('instrument');
  const eventPieces = instrument.children.map((piece) => {
    const parts = flatten(piece);
    const bounds = new T.Box3();
    for (const { geometry } of parts) {
      geometry.computeBoundingBox();
      bounds.union(geometry.boundingBox);
    }
    const center = bounds.getCenter(new T.Vector3());
    for (const { geometry } of parts)
      geometry.translate(-center.x, -center.y, -center.z);
    return { center, parts };
  });
  return {
    templates,
    eventPieces,
    practicals,
    dispose,
  };
}

export async function loadUmbraAssets() {
  const asset = await loadLevelModel(UMBRA_ASSET_URL);
  // Collect first so a failed texture request can release the loaded kit.
  const assets = collectUmbraAssets(asset.scene);
  try {
    const surfaceTexture = await loadUmbraSurface();
    finishUmbraAssets(asset.scene, surfaceTexture);
    assets.surfaceTexture = surfaceTexture;
    const disposeKit = assets.dispose;
    let disposed = false;
    assets.dispose = () => {
      if (disposed) return;
      disposed = true;
      disposeKit();
      surfaceTexture.dispose();
    };
    return assets;
  } catch (error) {
    assets.dispose();
    throw error;
  }
}

export function assetGroup(parts, name) {
  const group = new T.Group();
  group.name = name;
  for (const { geometry, material } of parts) {
    const mesh = new T.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    group.add(mesh);
  }
  return group;
}

// Far masonry occupies a fraction of the view. Collapse bevels and the
// contact-light subdivisions on a common grid, retaining hard-edge normals,
// the atlas coordinates, and the original light strips at both resolutions.
function distantMasonry(source, step) {
  const { position } = source.attributes;
  const snapped = new Int32Array(position.count * 3);
  const ids = new Int32Array(position.count);
  for (let i = 0; i < snapped.length; i++)
    snapped[i] = Math.round(position.array[i] / step);
  for (let i = 0; i < ids.length; i++)
    ids[i] =
      snapped[i * 3] * 65536 + snapped[i * 3 + 1] * 256 + snapped[i * 3 + 2];
  const faces = source.index.array;
  const remap = new Int32Array(position.count).fill(-1);
  const indices = [];
  let count = 0;
  for (let i = 0; i < faces.length; i += 3) {
    const a = ids[faces[i]],
      b = ids[faces[i + 1]],
      c = ids[faces[i + 2]];
    if (a === b || b === c || c === a) continue;
    for (let k = i; k < i + 3; k++) {
      const v = faces[k];
      if (remap[v] < 0) remap[v] = count++;
      indices.push(remap[v]);
    }
  }
  const geometry = new T.BufferGeometry();
  for (const [name, attr] of Object.entries(source.attributes)) {
    const size = attr.itemSize;
    const compact = new attr.array.constructor(count * size);
    for (let i = 0; i < remap.length; i++) {
      if (remap[i] < 0) continue;
      for (let k = 0; k < size; k++) {
        const j = i * size + k;
        compact[remap[i] * size + k] =
          name === 'position' ? snapped[j] * step : attr.array[j];
      }
    }
    geometry.setAttribute(
      name,
      new T.BufferAttribute(compact, size, attr.normalized),
    );
  }
  geometry.setIndex(indices);
  return geometry;
}

export function createAssetInstances(templates, layout) {
  const group = new T.Group();
  group.name = 'Umbra / masonry and fractured galleries';
  const batches = new Map();
  const buildings = layout.map(({ matrix, scale }) => ({
    matrix,
    scale,
    center: new T.Vector3().setFromMatrixPosition(matrix),
    members: [],
    distant: false,
  }));
  for (const type of new Set(layout.map((entry) => entry.type))) {
    const instances = buildings.filter((_, i) => layout[i].type === type);
    for (const { geometry, material } of templates[type]) {
      const batch = batches.get(material) ?? [];
      batch.push({ geometry, instances });
      batches.set(material, batch);
    }
  }
  for (const [material, batch] of batches) {
    let vertices = 0,
      indices = 0,
      count = 0;
    for (const entry of batch) {
      const { geometry, instances } = entry;
      if (geometry.index.count > 5000)
        entry.coarse = distantMasonry(geometry, 2.4);
      vertices +=
        geometry.attributes.position.count +
        (entry.coarse?.attributes.position.count ?? 0);
      indices += geometry.index.count + (entry.coarse?.index.count ?? 0);
      count += instances.length;
    }
    const mesh = new T.BatchedMesh(count, vertices, indices, material);
    mesh.name = 'Observatory / ' + material.name;
    mesh.receiveShadow = mesh.castShadow = material.emissive.getHex() === 0;
    mesh.sortObjects = false;
    for (const { geometry, coarse, instances } of batch) {
      const nearId = mesh.addGeometry(geometry);
      const farId = coarse ? mesh.addGeometry(coarse) : nearId;
      for (const building of instances) {
        const id = mesh.addInstance(nearId);
        mesh.setMatrixAt(id, building.matrix);
        if (coarse) building.members.push({ mesh, id, nearId, farId });
      }
      coarse?.dispose();
    }
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  return {
    group,
    update(eye, low) {
      for (const building of buildings) {
        const range =
          (low ? 485 : 580) * building.scale * (building.distant ? 0.91 : 1);
        const distant = eye.distanceToSquared(building.center) > range * range;
        if (distant === building.distant) continue;
        building.distant = distant;
        for (const { mesh, id, nearId, farId } of building.members)
          mesh.setGeometryIdAt(id, distant ? farId : nearId);
      }
    },
  };
}
