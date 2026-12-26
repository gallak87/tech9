import { finishNightweirConcrete, finishNightweirMetal } from './materials.js';
import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';
import * as T from 'three';
import {
  bindWardWindows,
  createDischargePier,
  createGeneratingBay,
  createIntakeHoist,
  createSurgeColumn,
} from '@worldkit/environment/industrial';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { indexedTriangles } from '../../../physics/collision-world.js';
import { powerhouse, spillwayGallery, liftGear } from './powerhouse.js';
import { hydraulics, plumb } from './hydraulics.js';
const finish = {
  concrete: 'stone',
  wall: 'stone',
  strip: 'sconce',
  steel: 'iron',
};
export function dischargeSources(track) {
  return hydraulics(track).falls.filter((f) => f.kind === 'spill');
}

// Physical openings, foundations, service galleries and gate guides share the
// production meshes. The water jets and impeller vanes remain non-driving.
// Below the last crest the player sees the whole downstream face again
// from the finish. Leave each sluice open down to the plunge pool.
function receivingDam(box, depth) {
  for (const side of [-1, 1]) {
    for (const x of [211, 322, 466, 531, 676, 790]) {
      const X = x * side;
      const h = x === 466 || x === 676 ? 86 : 42;
      box('stone', X, -depth * 0.5, 23, 36, depth, 52);
      // Progressively deeper footings transfer the load to the riverbed.
      for (let i = 1; i <= 3; i++) {
        const height = depth * (1 - 0.23 * i);
        box(
          'stone',
          X,
          height / 2 - depth,
          41 + i * 24,
          37 + 5 * i,
          height,
          34,
        );
        box('iron', X, height - depth, 42 + i * 24, 41 + 5 * i, 6, 36);
        box('workLight', X, height - depth - 5, 61 + i * 24, 23, 2.5, 3);
      }
      box('oxide', X, -depth * 0.108, 52, 11, depth * 0.218, 10);
      box('pressure', X, h * 0.5, 8, 40, h, 67);
      box('gallery', X, h - 14, 12, 49, 22, 73);
      box('workLight', X, h - 5, 50, 42, 3.5, 4);
      box('iron', X, h, 12, 56, 7, 82);
      box('oxide', X, h + 12, 8, 9, 18, 12);
      box('signal', X, h + 22, 8, 6, 3, 6);
    }
    // A lift house over each bank, with an elevated service gallery.
    box('pressure', side * 498, -depth * 0.45, 18, 58, depth * 0.91, 48);
    for (const y of [-38, -94, -150, -206, -262]) {
      box('gallery', side * 498, y, 41, 52, 32, 11);
      box('workLight', side * 498, y + 9, 48, 39, 3, 4);
    }
    box('iron', side * 489, 11, 9, 628, 13, 26);
    box('gallery', side * 489, 25, 9, 628, 17, 21);
    box('iron', side * 489, 35, 9, 630, 4, 28);
    for (let i = 0; i < 29; i++)
      box('workLight', side * (189 + 21 * i), 26, 20, 15, 4, 2);
  }
}

function visitWorks(track, visit) {
  const { frames, bed, dams } = hydraulics(track);
  const translation = (x, y, z) => new T.Matrix4().makeTranslation(x, y, z);
  const sites = [
    ...frames,
    { kind: 'apron', s: track.length, matrix: plumb(track, track.length) },
  ];
  for (const jump of track.jumps) {
    sites.push({
      kind: 'release',
      s: jump.takeoff,
      matrix: plumb(track, jump.takeoff),
      jump,
    });
    sites.push({
      kind: 'arrival',
      s: jump.landingStart,
      matrix: plumb(track, jump.landingStart),
      jump,
    });
  }
  for (const c of track.curtains)
    sites.push({ kind: 'portal', s: c.s, matrix: plumb(track, c.s) });
  for (const [i, d] of dams.entries())
    sites.push({
      kind: 'dam',
      s: i,
      matrix: translation(d.x, d.y, d.z),
      depth: d.height + 15,
    });
  for (let s = 56; s < track.length; s += 128) {
    if (track.isGap(s)) continue;
    const f = track.sample(s);
    if (f.up.y < 0.72) continue;
    sites.push({
      kind: 'bridge',
      s,
      matrix: plumb(track, s),
      depth: Math.max(38, f.position.y - bed(f.position.z) + 35),
    });
  }
  for (const site of sites) {
    const { matrix, kind, depth } = site;
    function box(kind, x, y, z, w, h, d) {
      const g = new T.BoxGeometry(w, h, d);
      const geometry = g.toNonIndexed();
      g.dispose();
      place([{ kind, geometry }], x, y, z);
    }
    function place(parts, x = 0, y = 0, z = 0, scale = 1) {
      const local = matrix
        .clone()
        .multiply(new T.Matrix4().makeTranslation(x, y, z))
        .scale(new T.Vector3(scale, scale, scale));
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
    if (kind === 'apron') {
      // A freight apron receives the road after the full braking extension.
      // This is civil structure beyond the route, with no magnetic support.
      box('stone', 0, -38.2, 91, 296, 76, 182);
      box('iron', 0, -5, 4, 296, 4, 6);
      for (const side of [-1, 1]) {
        box('stone', side * 144, 2, 92, 8, 5, 180);
        for (let i = 0; i < 5; i++) {
          box('oxide', side * 139, 8, i * 37 + 8, 2, 16, 2);
          box('workLight', side * 139, 16, i * 37 + 8, 6, 2, 6);
        }
      }
      // The depot's stepped roof and deep loading bays stay visible from
      // the checkered line. Alternate light and dark rubber dock buffers.
      box('pressure', 0, 22, 160, 284, 46, 45);
      box('iron', 0, 47, 157, 288, 5, 59);
      box('gallery', 0, 55, 158, 264, 12, 45);
      box('pressure', 0, 62, 158, 267, 3, 47);
      for (let i = -4; i <= 4; i++) {
        const x = i * 31;
        box('stone', x, 19, 133, 30, 37, 13);
        box('seal', x, 13, 125, 25, 27, 6);
        box('iron', x, 12, 122, 23, 24, 2);
        for (let j = 1; j <= 4; j++)
          box('alloy', x, j * 5, 120.8, 23, 0.35, 0.8);
        box('oxide', x, 29, 121, 31, 3, 12);
        box('workLight', x, 27, 116, 21, 1.5, 3);
        box('gallery', x, 36, 125, 24, 8, 4);
        box('seal', x, 2, 95, 28, 4, 5);
        for (let j = -2; j <= 2; j++)
          box('amber', x + j * 6, 2, 92, 3, 2.2, 1.1);
      }
    }
    if (kind === 'release') {
      // Recessed amber bars frame open air. Nothing spans the gap.
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const z = -4 - i * 21;
          const y = -z * 0.11;
          const h = (4 - i) * (site.jump.hero ? 3.1 : 1.7);
          box('iron', side * 29, y + h * 0.5 - 1, z, 2.7, h + 3, 3.2);
          box('oxide', side * 29, y + h * 0.5, z, 3, h + 1, 2.4);
          box('amber', side * 29, y + h * 0.5, z - 1.7, 1.3, h, 0.48);
          box('amber', side * 29, y + h, z, 3.2, 0.68, 3.4);
        }
      }
    }
    if (kind === 'arrival') {
      // Survey rulers on either side of the headpond. The lighthouse crowns
      // can be seen across the break even below a cockpit's sightline.
      const { jump } = site;
      const height = jump.drop * 0.99 + 26;
      for (const side of [-1, 1]) {
        const x = side * (jump.hero ? 63 : 42);
        const y0 = new T.Vector3().setFromMatrixPosition(matrix);
        const foot = y0.y - bed(y0.z) + 16;
        const width = jump.hero ? 12 : 6;
        box('stone', x, (height - foot) / 2, 0, width, height + foot, width);
        box(
          'pressure',
          x,
          (height - foot) / 2,
          -width * 0.5,
          width * 0.71,
          height + foot,
          1.6,
        );
        for (const rib of [-1, 1])
          box(
            'oxide',
            x + rib * width * 0.49,
            height / 2,
            0,
            2.3,
            height,
            width + 3,
          );
        box('iron', x, height, 0, width + 8, 6, width + 8);
        box('ivory', x, height + 4, 0, width + 6, 2.5, width + 6);
        box('pressure', x, height + 9, 0, width + 3, 5, width + 3);
        for (let i = 8; i < height - 6; i += 21) {
          box('ivory', x, i, -width * 0.5 - 1.1, width * 0.59, 2, 1);
          box('alloy', x, i - 2, 0, width + 3, 1.5, width + 4);
        }
        box('iron', side * 43, -5, 5, 42, 5, 9);
        for (let i = 0; i < 9; i++) {
          box('ivory', side * 28, 1 - i * 3.85, 5 + i * 35, 1.2, 1.8, 9);
        }
      }
    }
    if (kind === 'bridge') {
      box('stone', 0, -depth / 2 - 12, 0, 7, depth, 11);
      box('iron', 0, -13, 0, 10, 5, 13);
      box('oxide', 0, -15, 0, 11, 1.5, 14);
      box('iron', 0, -8.5, 0, 3, 8, 3);
    }
    if (kind === 'dam') {
      if (site.s === 0) {
        // Intake screens and the emergency-lit service walk lead from
        // the drowned valve houses to the retaining walls of the crown.
        for (const side of [-1, 1]) {
          box('iron', side * 247, 4, -19, 389, 8, 32);
          box('pressure', side * 247, 10, -22, 389, 5, 20);
          box('stone', side * 248, -27, -32, 397, 45, 29);
          for (let i = 0; i < 17; i++) {
            const x = side * (61 + 23 * i);
            box('iron', x, 3, -33, 4, 28, 14);
            box('stone', x, -7, -42, 7, 32, 19);
            box('workLight', x, 11, -41, 2.6, 1.7, 2.4);
          }
        }
      }
      if (site.s === dams.length - 1) receivingDam(box, depth);
      box('stone', 0, -depth / 2, -12, 4200, depth, 24);
      for (const side of [-1, 1]) {
        for (const x of [69, 188]) {
          box('stone', side * x, -depth / 2, 6, 22, depth + 17, 34);
          box('pressure', side * x, 9, 6, 24, 8, 36);
          box('workLight', side * x, 9, 24.15, 21, 1, 0.6);
        }
      }
    }
    if (kind === 'portal') {
      for (const side of [-1, 1]) {
        box('stone', side * 43, 5, -12, 16, 214, 32);
        box('iron', side * 35, 62, -15, 6, 96, 13);
        box('oxide', side * 39, 53, -30, 4, 111, 6);
        box('pressure', side * 43, 95, -12, 20, 26, 37);
        for (let i = 0; i < 4; i++)
          box('workLight', side * 38, 11 + i * 22, -34, 3, 2.5, 1);
      }
      box('iron', 0, 107, -12, 106, 8, 26);
      box('oxide', 0, 112, -12, 110, 4, 28);
      box('gallery', 0, 119, -12, 86, 10, 21);
      box('iron', 0, 125, -12, 90, 2, 24);
    }
    if (kind === 'rise') {
      place(createSurgeColumn(site));
      // The surge drum flares into a tide-darkened footing at the basin
      // datum. The inspection lamps have matching glints in the wash.
      const water = 28 - depth;
      for (const [finish, r1, r2, h, y] of [
        ['iron', 38, 45, 33, 0],
        ['pressure', 38, 38, 8, 20],
        ['iron', 41, 41, 4, 26],
      ]) {
        const drum = new T.CylinderGeometry(r1, r2, h, 24);
        place([{ kind: finish, geometry: drum.toNonIndexed() }], 0, water + y);
        drum.dispose();
      }
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const x = Math.cos(a) * 39,
          z = Math.sin(a) * 39;
        box('workLight', x, water + 23, z, 4.5, 3, 4.5);
        box('iron', x, water + 10, z, 5, 18, 5);
      }
    }
    if (kind === 'spill' || kind === 'power') {
      const power = kind === 'power',
        radius = power ? 63 : 36;
      const water = 28 - depth;
      for (const side of [-1, 1]) {
        const run = power ? 112 : 73;
        box('iron', side * radius, water + 4, power ? 16 : 0, 8, 26, run);
        box(
          'pressure',
          side * radius,
          water + 18,
          power ? 16 : 0,
          10,
          5,
          run + 3,
        );
        for (let i = -1; i <= 1; i++)
          box('workLight', side * (radius + 5), water + 15, i * 28, 3, 2.5, 6);
      }
    }
    if (kind === 'spill') {
      if ([3100, 3360, 4500, 4680].includes(site.s)) spillwayGallery(box, site);
      place(createDischargePier(site));
      place(createIntakeHoist(), 0, 34, -3);
      liftGear(box, depth);
    }
    if (kind === 'power') {
      if (site.s === 11230 || site.s === 11600)
        powerhouse({ box, place }, site);
      box('stone', 0, 54 - depth / 2, 20, 122, depth + 125, 94);
      box('pressure', 0, 103, 20, 129, 35, 101);
      box('gallery', 0, 97, -32, 122, 10, 5);
      box('iron', 0, 123, 20, 132, 5, 104);
      for (const side of [-1, 1]) {
        box('stone', side * 56, 0, -37, 11, 204, 45);
        box('oxide', side * 46, 0, -45, 5, 180, 10);
        box('workLight', side * 46, 24, -50, 2, 55, 2);
        box('stone', side * 29, -92, -72, 4, 12, 78);
      }
      box('stone', 0, -99, -72, 62, 6, 82);
      box('iron', 0, -65, -29, 22, 15, 9);
      box('seal', 0, -65, -34, 18, 12, 1);
      place(createGeneratingBay(), 0, -55, 0, 2.2);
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
  const kit = hydraulics(track);
  const group = new T.Group();
  group.name = 'Nightweir / high-head works and container terminals';
  const palette = {
    concrete: '#596e74',
    stone: '#727f81',
    pressure: '#305557',
    seal: '#0c171e',
    iron: '#233444',
    alloy: '#adb9bb',
    oxide: '#a2442a',
    gallery: '#334550',
    sconce: '#f1ac66',
    workLight: '#ffce8e',
    amber: '#ff942b',
    ivory: '#cdedfa',
    signal: '#ff4821',
  };
  const materials = new Map(),
    buckets = new Map();
  visitWorks(track, (g, kind, { s }) => {
    if (!palette[kind]) throw Error('Unknown station finish ' + kind);
    const key = Math.floor(s / 2500) + '-' + kind;
    if (!buckets.has(key)) buckets.set(key, { kind, geometries: [] });
    buckets.get(key).geometries.push(g);
  });
  for (const { kind, geometries } of buckets.values()) {
    const g = mergeGeometries(geometries);
    for (const part of geometries) part.dispose();
    const luminous = ['workLight', 'signal', 'amber', 'ivory'].includes(kind);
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
