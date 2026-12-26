import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';
import { declareCollisionSolid } from '../../../physics/solid-metadata.js';
import { framePoint } from '../../../track/frames.js';
import {
  sweepGeometry,
  boxProfile,
  beamTransform,
} from '../../../track/geometry.js';
import {
  createHelionCeramicMaps,
  setCeramicCoordinates,
} from './ceramic-maps.js';
import { helionVisibility } from './visibility.js';
import { finishHelionDeck } from './finish.js';
import { addRadiatorHardware } from './hardware.js';
import { finishThermalMaterial } from '../environment/materials.js';
import { addHelionCanopies } from '../environment/canopy.js';
export { createHelionTrack } from './model.js';

function runs(track) {
  const half = track.width / 2;
  const ranges = [];
  let cursor = 0;
  for (const jump of track.jumps) {
    ranges.push({ start: cursor, end: jump.takeoff, min: -half, max: half });
    ranges.push({
      start: jump.takeoff,
      end: jump.landingStart,
      min: -half,
      max: 0,
    });
    cursor = jump.landingStart;
  }
  ranges.push({ start: cursor, end: track.length, min: -half, max: half });
  return ranges;
}

// Leave room above the road edge for a wing rolling upright after a
// Jump Drive landing. The foot stays on the deck seam. The divider at
// x = 0 keeps its vertical face beside the open branch.
function curbProfile(x, sign) {
  const profile = boxProfile(x + sign * 0.51, 0.41, 1.02, 1.04);
  if (x !== 0)
    for (const point of profile)
      if (point[1] > 0 && Math.abs(point[0] - x) < 0.001)
        point[0] += sign * 0.35;
  return profile;
}

// Keep the top, curbs and real divider on the same rows, even on the
// detours. The right half continues to the receiver while the left is open.
export function buildHelionRoad(
  track,
  { shape = false, settings = {}, renderer = null, solids = false } = {},
) {
  const group = new T.Group();
  group.name = 'Helion / bifurcated radiator deck';
  const half = track.width / 2;
  const ranges = runs(track);
  const geometries = new Set();
  const materials = new Set();
  const ceramic = new T.MeshPhysicalMaterial({
    color: shape ? 0x929c9f : 0xe9e2cc,
    roughness: 0.83,
    metalness: 0.03,
    clearcoat: 0.19,
    clearcoatRoughness: 0.5,
    normalScale: new T.Vector2(0.48, 0.48),
    clearcoatNormalScale: new T.Vector2(0.22, 0.22),
  });
  ceramic.name = 'Ivory ceramic / fired tiles';
  materials.add(ceramic);
  const maps =
    !shape && !solids ? createHelionCeramicMaps(renderer, [ceramic]) : null;
  function material(kind, color, roughness, metalness) {
    const m = new T.MeshStandardMaterial({ color, roughness, metalness });
    m.name = 'Helion / ' + kind;
    if (!shape && !solids) finishThermalMaterial(m, kind);
    materials.add(m);
    return m;
  }
  const graphite = material('graphite', 0x2b343f, 0.62, 0.36);
  const copper = material('copper', 0xc97a46, 0.34, 0.65);
  const alloy = material('ceramic', 0xbeb8a5, 0.77, 0.12);
  function lamp(color) {
    const m = new T.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.9,
    });
    materials.add(m);
    return m;
  }
  const amber = lamp(0xffad5f),
    mint = lamp(0x71fce8);
  const filter = new T.MeshPhysicalMaterial({
    name: 'Helion / smoked radiation filter',
    color: '#193945',
    roughness: 0.33,
    metalness: 0.2,
    side: T.DoubleSide,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  materials.add(filter);
  const colors = { graphite, copper, alloy, amber, mint, filter };
  const routeCoordinates = { attribute: 'roadCoord', distance: 0, lateral: 1 };
  function attach(mesh, name, id, kind = 'structure') {
    mesh.name = name;
    geometries.add(mesh.geometry);
    mesh.receiveShadow = true;
    group.add(mesh);
    if (id)
      declareCollisionSolid(mesh, {
        id,
        kind,
        ...(kind === 'structure' ? {} : { routeCoordinates }),
        ...(kind === 'rail' ? { roadBoundary: true } : {}),
      });
    return mesh;
  }
  function skin(name, parts, m, id, kind) {
    const geometry = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    return attach(new T.Mesh(geometry, m), name, id, kind);
  }
  const tops = [],
    edges = [],
    bases = [],
    keels = [];
  for (const { start, end, min, max } of ranges) {
    const sweep = (profile, transverseStep) =>
      sweepGeometry(track, profile, { start, end, step: 3, transverseStep });
    tops.push(
      sweep(
        [
          [min, 0],
          [max, 0],
        ],
        4,
      ),
    );
    bases.push(
      sweep([
        [max, 0],
        [max, -2.8],
        [min, -2.8],
        [min, 0],
      ]),
    );
    for (const sign of [-1, 1]) {
      const x = sign < 0 ? min : max;
      edges.push(sweep(curbProfile(x, sign)));
      keels.push(sweep(boxProfile(x - sign * 4.4, -4.6, 2.8, 4.2)));
    }
  }
  const deck = skin(
    'Fired ceramic running surface',
    tops,
    ceramic,
    'helion-deck',
    'deck',
  );
  if (!solids) setCeramicCoordinates(deck.geometry);
  if (!shape && !solids) finishHelionDeck(track, deck);
  deck.userData.drivingSurface = true;
  deck.userData.roadSurface = true;
  skin(
    'Graphite curbs and open gap divider',
    edges,
    graphite,
    'helion-curbs',
    'rail',
  );
  skin('Mineral slab sides and underside', bases, alloy, 'helion-slab');
  skin('Twin graphite keels', keels, graphite, 'helion-keel');

  const boxes = new Map();
  const unit = new T.BoxGeometry();
  geometries.add(unit);
  function instance(name, m, matrix, id, geometry = unit) {
    if (solids && !id) return;
    if (!boxes.has(name)) boxes.set(name, { m, geometry, id, matrices: [] });
    boxes.get(name).matrices.push(matrix);
  }
  function box(name, m, frame, position, size, id) {
    instance(
      name,
      m,
      new T.Matrix4().compose(
        framePoint(frame, ...position),
        frame.quaternion,
        new T.Vector3(...size),
      ),
      id,
    );
  }
  function beam(name, m, a, b, width, depth, id) {
    const { position, quaternion, scale } = beamTransform(a, b, width, depth);
    instance(name, m, new T.Matrix4().compose(position, quaternion, scale), id);
  }

  for (const jump of track.jumps) {
    for (const [s, sign] of [
      [jump.takeoff, -1],
      [jump.landingStart, 1],
    ]) {
      const frame = track.sample(s);
      box(
        'Vault abutment',
        alloy,
        frame,
        [half / 2, -1.52, sign * 0.9],
        [half, 2.52, 1.8],
        'helion-abutment',
      );
      box(
        'Vault sill',
        copper,
        frame,
        [half / 2, -0.13, 0],
        [half, 0.26, 0.036],
        'helion-vault-sill',
      );
      for (let i = 0; i < 3; i++) {
        const marker = track.sample(s + sign * (4 + i * 19));
        box(
          'Ceramic vault guide',
          alloy,
          marker,
          [half + 2, 3.6, 0],
          [2.1, 8.2, 3.6],
          'helion-beacon',
        );
        const tint = sign < 0 ? amber : mint;
        box(
          'Beacon gasket',
          graphite,
          marker,
          [half + 2, 4, 0],
          [2.32, 6.52, 3.74],
        );
        box(
          'Vault marker / ' + (sign < 0 ? 'lip' : 'receiver'),
          tint,
          marker,
          [half + 2, 4, -1.9],
          [1.35, 5.7, 0.16],
        );
        box(
          'Beacon tongue / ' + sign,
          tint,
          marker,
          [half + 0.8, 4, 0],
          [0.24, 5.7, 1.5],
        );
        box(
          'Guide footing',
          graphite,
          marker,
          [half + 1.2, -1.1, 0],
          [3.6, 2.7, 5.8],
        );
      }
    }
  }
  if (!solids && !shape)
    addRadiatorHardware({ track, colors, box, beam, instance, settings });
  addHelionCanopies({ track, colors, box, beam, skin, solids });
  for (const [name, { m, geometry, id, matrices }] of boxes) {
    const mesh = attach(
      new T.InstancedMesh(geometry, m, matrices.length),
      name,
      id,
    );
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.computeBoundingSphere();
  }
  if (!solids && !shape) fadeSunShadowEdges(group, { boundPointLights: true });
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    maps?.dispose();
    group.traverse((object) => {
      if (object.isInstancedMesh) object.dispose();
    });
    for (const geometry of geometries) geometry.dispose();
    for (const m of materials) m.dispose();
    group.clear();
  }
  group.userData.reviewKind = shape ? 'bare-track' : 'production';
  group.userData.dispose = dispose;
  group.userData.surfaceRanges = ranges;
  return {
    group,
    ready: maps?.ready,
    dispose,
    update: renderer ? helionVisibility(group) : undefined,
    setReflection(texture) {
      for (const m of materials) {
        m.envMap = texture;
        m.needsUpdate = true;
      }
    },
  };
}
