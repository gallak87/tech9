import * as T from 'three';
import {
  bindWardWindows,
  createTerracedWard,
  createDischargePier,
  createGeneratingBay,
  createIntakeHoist,
  createQuayDerrick,
  createSurgeColumn,
} from '@worldkit/environment/industrial';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { indexedTriangles } from '../../../physics/collision-world.js';
import kit from '../../../../assets/levels/nightweir/water-kit.json' with { type: 'json' };
import { finishNightweirMetal, finishNightweirConcrete } from './materials.js';
import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';

// Station, horizontal offset, gallery height relative to the road and bed
// elevation, then riser height where applicable. The plumb construction
// does not inherit the bank of the road. Crane booms face into the basin.
const sites = [
  ['rise', 900, -155, 4, 3710, 74],
  ['spill', 4140, -127, 60, 1700],
  ['spill', 4230, 147, 146, 1680],
  ['spill', 4710, -104, 74, 1690],
  ['spill', 4810, -104, 98, 1690],
  ['spill', 5000, 125, 60, 1690],
  ['rise', 7530, -120, -28, 530, 118],
  ['rise', 7650, 155, 18, 530, 165],
  ['rise', 7910, 102, -14, 530, 121],
  ['rise', 8030, 102, -14, 530, 94],
  ['crane', 11770, 164, 4, -80],
  ['crane', 11940, -172, 56, -80],
  ['crane', 12425, -160, 0, -80],
  ['crane', 12610, -160, -5, -80],
  ['crane', 12890, 170, -12, -80],
];

// Hand-picked rock benches outside the flight corridor. Each ward's
// deep retaining wall keys into its own cut in the exported terrain.
// Local district id, gallery centre in world metres, aspect in radians.
const wards = [
  [0, 32, 4004, -635, 1.99],
  [1, 293, 3983, -604, 1.99],
  [2, 489, 3974, -495, 1.99],
  [3, 178, 4008, -750, 1.99],
  [650, 558, 3724, 282, -0.12],
  [1260, -452, 3681, 204, -1.32],
  [1261, -493, 3662, 401, -1.32],
  [1262, -626, 3757, 250, -1.32],
  [1263, -791, 3790, 153, -1.32],
  [2140, -262, 3189, 1428, 0.07],
  [2400, -744, 3387, 612, -1.01],
  [2401, -849, 3380, 784, -1.01],
  [3140, -557, 3214, 1249, -0.29],
  [3141, -729, 3275, 1197, -0.29],
  [3142, -565, 3259, 1434, -0.29],
  [4720, 1597, 2469, 1543, 0.96],
  [4721, 1494, 2413, 1691, 0.96],
  [4722, 1079, 2356, 2444, 0.96],
  [5220, 1588, 2404, 1866, 0.96],
  [5221, 1621, 2378, 2054, 0.96],
  [5222, 1264, 2365, 2409, 0.96],
  [5800, 743, 2297, 2468, -0.67],
  [5801, 912, 2366, 2544, -0.67],
  [5802, 596, 2275, 2582, -0.67],
  [6150, 631, 2226, 1909, -1.67],
  [6151, 447, 2206, 1936, -1.67],
  [6152, 272, 2144, 1874, -1.67],
  [8240, -575, 1620, 3530, -0.3],
  [8241, -486, 1613, 3699, -0.3],
  [8243, -743, 1652, 3619, -0.3],
  [9000, 253, 1459, 3004, 2.27],
  [9001, 403, 1519, 3112, 2.27],
  [9002, 420, 1518, 2922, 2.27],
  [9840, 455, 1129, 3341, 0.73],
  [9841, 676, 1163, 3385, 0.73],
  [9842, 830, 1125, 3488, 0.73],
  [10320, 737, 1048, 3645, 0.97],
  [10321, 835, 1039, 3821, 0.97],
  [12830, 444, 115, 6118, 0.15],
  [12831, -90, 105, 6197, 0.15],
  [13400, -675, 144, 5595, -1.12],
  [13401, -282, 139, 6504, -1.12],
  [13402, -856, 111, 5633, -1.12],
  [13403, -1018, 105, 5712, -1.12],
  [13720, -998, 84, 6107, -1.39],
  [13722, -1140, 141, 5981, -1.39],
];
const up = new T.Vector3(0, 1, 0);
const finish = {
  wall: 'concrete',
  roof: 'iron',
  strip: 'sconce',
  pipe: 'iron',
};

function frames(track) {
  return sites.map(([kind, s, side, offset, bed, height]) => {
    const frame = track.sample(s);
    const forward = frame.tangent.clone().setY(0).normalize();
    const right = up.clone().cross(forward);
    const position = frame.position.clone().addScaledVector(right, side);
    position.y += offset;
    const yaw =
      kind === 'crane'
        ? side < 0
          ? -0.29
          : Math.PI + 0.29
        : kind === 'spill'
          ? Math.sign(side) * 0.95
          : 0;
    const matrix = new T.Matrix4()
      .makeBasis(right, up, forward)
      .multiply(new T.Matrix4().makeRotationY(yaw))
      .setPosition(position);
    return { kind, s, depth: position.y - bed, height, matrix };
  });
}

export function dischargeSources(track) {
  return frames(track)
    .filter((site) => site.kind === 'spill')
    .map(({ matrix, s }, i) => {
      const top = new T.Vector3(0, 2, -36).applyMatrix4(matrix);
      return {
        kind: 'spill',
        top: top.toArray(),
        right: new T.Vector3(1, 0, 0).transformDirection(matrix).toArray(),
        width: 34,
        seed: 15.33 + i * 1.68,
        distance: s,
      };
    });
}

// Use the identical formed parts and transforms for the city and Rapier.
function visitWorks(track, visit) {
  const city = wards.map(([s, x, y, z, yaw]) => ({
    kind: 'ward',
    s,
    matrix: new T.Matrix4().makeRotationY(yaw).setPosition(x, y, z),
  }));
  for (const site of [...frames(track), ...city]) {
    const { matrix, kind } = site;
    function place(parts, x = 0, y = 0, z = 0) {
      const local = matrix
        .clone()
        .multiply(new T.Matrix4().makeTranslation(x, y, z));
      for (const part of parts) {
        const g = part.geometry;
        if (['concrete', 'wall', 'stone', 'gallery'].includes(part.kind)) {
          // The ward/pier moulds use normalized face UVs. Keep physical
          // panel and window spacing consistent across deck and cut faces.
          const { uv, position, normal } = g.attributes;
          for (let i = 0; i < position.count; i++) {
            const nx = Math.abs(normal.getX(i)),
              nz = Math.abs(normal.getZ(i));
            const vertical = nx + nz > 0.5;
            uv.setXY(
              i,
              nx > nz ? position.getZ(i) : position.getX(i),
              vertical ? position.getY(i) : position.getZ(i),
            );
          }
        }
        g.applyMatrix4(local);
        visit(g, finish[part.kind] ?? part.kind, site);
      }
    }
    if (kind === 'ward')
      place(createTerracedWard((site.s + 2) % 7, { serviceWalk: true }));
    if (kind === 'crane') place(createQuayDerrick(site));
    if (kind === 'rise') place(createSurgeColumn(site));
    if (kind === 'spill') {
      place(createDischargePier(site));
      place(createIntakeHoist(), 0, 34, -3);
      place(createGeneratingBay({ rotor: false }), 0, -82, -2);
    }
  }
}
export function createWorksSolids(track, targets = []) {
  const bounds = new Map();
  const result = [];
  visitWorks(track, (g, _kind, site) => {
    const id = 'nightweir-' + site.kind + '-' + site.s;
    if (!bounds.has(id)) bounds.set(id, new T.Box3());
    g.computeBoundingBox();
    bounds.get(id).union(g.boundingBox);
    const p = g.attributes.position;
    const indices = Array.from({ length: p.count }, (_, i) => i);
    const faces = indexedTriangles(p.array, indices, { kind: 'structure', id });
    for (const t of faces) result.push(t);
    g.dispose();
  });
  for (const [id, box] of bounds)
    targets.push({
      id,
      name: id,
      kind: 'structure',
      min: box.min.toArray(),
      max: box.max.toArray(),
    });
  return result;
}

export function createDistrictWorks(track, front) {
  const group = new T.Group();
  group.name = 'Nightweir / high-head works and container terminals';
  const palette = {
    concrete: '#596e74',
    stone: '#97978d',
    pressure: '#305557',
    seal: '#0c171e',
    iron: '#233444',
    alloy: '#adb9bb',
    oxide: '#a2442a',
    gallery: '#334550',
    sconce: '#f1ac66',
    workLight: '#ffce8e',
    signal: '#ff4821',
  };
  const materials = new Map(),
    buckets = new Map();
  visitWorks(track, (g, kind, { s }) => {
    if (!palette[kind]) throw Error('Unknown station finish ' + kind);
    const key = (s < 2000 ? 0 : s < 5500 ? 1 : s < 9000 ? 2 : 3) + '-' + kind;
    if (!buckets.has(key)) buckets.set(key, { kind, geometries: [] });
    buckets.get(key).geometries.push(g);
  });
  for (const { kind, geometries } of buckets.values()) {
    const g = mergeGeometries(geometries);
    for (const part of geometries) part.dispose();
    const luminous = ['workLight', 'signal'].includes(kind);
    if (!materials.has(kind)) {
      const paint = ['pressure', 'iron', 'oxide', 'alloy'].includes(kind);
      const m = new T.MeshStandardMaterial({
        name: 'Nightweir / civil works / ' + kind,
        color: palette[kind],
        metalness: paint ? 0.4 : 0.08,
        roughness: paint ? 0.36 : 0.69,
        emissive: luminous || kind === 'sconce' ? palette[kind] : 0,
        emissiveIntensity: kind === 'sconce' ? 0.36 : 3.4,
      });
      if (kind === 'concrete' || kind === 'stone')
        finishNightweirConcrete(m, kit.basins);
      if (paint) finishNightweirMetal(m);
      if (kind === 'gallery') bindWardWindows(m, { front });
      materials.set(kind, m);
    }
    const mesh = new T.Mesh(g, materials.get(kind));
    mesh.name = 'Nightweir / hydraulic district / ' + kind;
    mesh.receiveShadow = mesh.castShadow = !luminous;
    group.add(mesh);
  }
  fadeSunShadowEdges(group, { boundPointLights: true });
  return {
    group,
    setReflection(texture) {
      for (const m of materials.values()) {
        m.envMap = texture;
        m.envMapIntensity = 0.78;
        m.needsUpdate = true;
      }
    },
    dispose() {
      for (const mesh of group.children) mesh.geometry.dispose();
      for (const m of materials.values()) m.dispose();
      materials.clear();
      group.clear();
    },
  };
}
