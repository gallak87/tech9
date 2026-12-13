import {
  createArcadeDetails,
  createArcadeGateTrim,
  finishArcadeGlazing,
} from '@worldkit/environment/habitat';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { replaceShader } from '../../../renderer/shader-patch.js';
import * as T from 'three';
import { SimplifyModifier } from 'three/addons/modifiers/SimplifyModifier.js';
import {
  createLivingForestKit,
  livingForestBarkURL,
  livingForestLeafURL,
} from '@worldkit/environment/living-forest';
import { createCivicKit } from './civic-kit.js';
import { boroughAt } from './land-use.js';
import { orielIslandEdge, orielIslandWeight } from '../hazards.js';
import {
  shellPoint,
  shellMatrix,
  terrainHeight,
  groundSlope,
  lakeAt,
  routeClearance,
  finishHabitatMaterial,
  randomSource,
  TAU,
  hubGateDistances,
  civicExcluded,
} from './habitat.js';

function batchParts(parts, placements, name, group, own, shadows = false) {
  if (!placements.length) return;
  for (const part of parts) {
    const mesh = own(
      new T.InstancedMesh(part.geometry, part.material, placements.length),
    );
    mesh.name = name;
    placements.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
    mesh.castShadow = shadows;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}

function finishCivicStone(material) {
  if (!/limestone|cornice/.test(material.name)) return;
  const base = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    shader.vertexShader =
      'varying vec3 civicLocal;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        '#include <begin_vertex>\ncivicLocal=position;',
      );
    shader.fragmentShader =
      'varying vec3 civicLocal;\n' +
      replaceShader(
        replaceShader(
          shader.fragmentShader,
          '#include <color_fragment>',
          `#include <color_fragment>
      float row=floor(civicLocal.y/3.2);
      vec2 block=vec2(civicLocal.x+civicLocal.z+mod(row,2.)*3.1,civicLocal.y);
      float edgeY=abs(mod(block.y+1.6,3.2)-1.6);
      float edgeX=abs(mod(block.x+3.1,6.2)-3.1);
      float footprint=max(fwidth(block.x),fwidth(block.y));
      float joint=1.-smoothstep(.015,.04+footprint,min(edgeX,edgeY));
      float course=sin(floor(block.x/6.2)*4.8+row*3.9)*.035;
      diffuseColor.rgb*=1.+course;
      diffuseColor.rgb*=1.-joint*.16;
    `,
        ),
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+sin(civicLocal.x*2.1)*sin(civicLocal.y*1.7)*.035,.3,.92);`,
      );
  };
  material.customProgramCacheKey = () => key + ':oriel-civic-cut-block-v1';
}

// The canopy anchors follow the existing Blender bay pitch and capitals.
// Stay inside each retained foundation, even at the free edge of the cloth.
function arcadeBays(own, materials) {
  const brass = own(
    finishHabitatMaterial(
      new T.MeshStandardMaterial({
        name: 'Oriel / promenade canvas and bronze fittings',
        vertexColors: true,
        side: T.DoubleSide,
        roughness: 0.79,
      }),
      { bounce: 0.19 },
    ),
  );
  materials.add(brass);
  const cloth = (bays) => ({
    geometry: own(createArcadeDetails(bays)),
    material: brass,
  });
  const pitch = 142 / 11;
  const banner = (origin, width, height, yaw = 0, color = '#9e3133') => ({
    kind: 'banner',
    origin,
    width,
    height,
    yaw,
    color,
  });
  const waterfront = cloth([
    banner([59, 62.5, -5], 4.1, 13.15),
    banner([-70.5, 48.7, -12], 4.2, 8.4, -Math.PI / 2),
    ...[-1, 1].map((side) =>
      banner([73 * side, 16.55, -9], 3.8, 10, (side * Math.PI) / 2),
    ),
    ...[-4, -3, 0, 2, 4].map((i, k) => ({
      origin: [i * pitch, 10.35, 28.06],
      width: pitch - 0.55,
      depth: 4.2,
      color: ['#b9684a', '#c78158', '#d5a875', '#477972', '#477972'][k],
    })),
  ]);
  const gardenCourt = cloth([
    ...[-1, 1].map((side) =>
      banner([47.5 * side, side < 0 ? 21 : 15.6, 36], 3.45, 10, 0, '#176059'),
    ),
    ...[-1, 1].flatMap((side) =>
      [-1.5, 0.5].map((i) => ({
        origin: [side * 26.12, side < 0 ? 13.8 : 17.05, 4 + (i * 62) / 6],
        yaw: (-side * Math.PI) / 2,
        width: 9.85,
        depth: 3.6,
        color: side < 0 ? '#b66746' : '#dba875',
      })),
    ),
    ...[-2, 0, 1].map((i) => ({
      origin: [(i * 98) / 10, 5.95, -16.13],
      width: 9.42,
      depth: 3.8,
      color: '#a45237',
    })),
  ]);
  return { waterfront, gardenCourt };
}

function civicBlock(parts, distant, placements, category, group, own) {
  // The camera can see the opposite side of the cylinder. Use the retained
  // low-detail masses there and keep the actual arches on nearby streets.
  const lod = new T.LOD();
  const centre = new T.Box3()
    .setFromPoints(
      placements.map((m) => new T.Vector3().setFromMatrixPosition(m)),
    )
    .getCenter(lod.position);
  const high = new T.Group(),
    low = new T.Group();
  high.position.copy(centre).negate();
  low.position.copy(high.position);
  batchParts(
    parts,
    placements,
    'Oriel / ' + category + ' civic streets',
    high,
    own,
    true,
  );
  batchParts(
    distant,
    placements,
    'Oriel / ' + category + 'Far civic streets',
    low,
    own,
  );
  lod.addLevel(high, 0);
  lod.addLevel(low, 1100, 0.08);
  low.visible = false;
  group.add(lod);
}

export async function createHabitatDistricts(
  track,
  lifetime,
  stoneMaps,
  promenadeFronts = [],
  promenadeTrees = [],
  { reservations = [], plantingAnchors = [], civicPlacements = [] } = {},
) {
  const own = (resource) => lifetime.own(resource);
  const group = new T.Group();
  group.name = 'Oriel / inhabited terraces and Worldkit gardens';
  const kit = own(await createCivicKit());
  const loader = new T.TextureLoader();
  const bark = own(await loader.loadAsync(livingForestBarkURL));
  const leaves = own(await loader.loadAsync(livingForestLeafURL));
  bark.colorSpace = leaves.colorSpace = T.SRGBColorSpace;
  bark.wrapS = bark.wrapT = T.RepeatWrapping;
  bark.anisotropy = leaves.anisotropy = 4;
  const forest = own(
    createLivingForestKit({
      detail: 'low',
      textures: { wood: { map: bark }, leaf: { map: leaves } },
    }),
  );
  const treeParts = forest.prototypes[1].treeParts.map((part) => ({ ...part }));
  treeParts[0].geometry = own(
    await new SimplifyModifier().modify(
      treeParts[0].geometry,
      Math.floor(treeParts[0].geometry.attributes.position.count * 0.72),
    ),
  );
  for (const material of [forest.materials.wood, forest.materials.leaf])
    finishHabitatMaterial(material, { bounce: 0.14 });
  forest.materials.leaf.color.set('#d5e0d0');
  forest.materials.leaf.emissive.set('#99bc80');
  forest.materials.leaf.emissiveIntensity = 0.16;
  forest.materials.leaf.emissiveMap = leaves;
  forest.materials.leaf.userData.orielFoliage = true;
  const materials = new Set(
    Object.values(kit.prototypes)
      .flat()
      .flatMap((p) => (Array.isArray(p.material) ? p.material : [p.material])),
  );
  materials.forEach((material) => {
    finishHabitatMaterial(material, { bounce: 0.25 });
    finishCivicStone(material);
    if (/glazing/.test(material.name)) finishArcadeGlazing(material);
  });
  for (const parts of Object.values(kit.prototypes))
    for (const part of parts) {
      if (/limestone|cornice/.test(part.material.name)) {
        stoneMaps?.apply(part.material);
        stoneMaps?.coordinates(part.geometry);
      }
    }
  const details = arcadeBays(own, materials);
  const gateTrim = own(
    finishHabitatMaterial(
      new T.MeshStandardMaterial({
        name: 'Oriel / carved Sunline capitals and gilded arch',
        vertexColors: true,
        roughness: 0.46,
        metalness: 0.18,
      }),
      { bounce: 0.29 },
    ),
  );
  materials.add(gateTrim);
  const sunBracket = [
    ...kit.prototypes.sunBracket,
    {
      geometry: own(createArcadeGateTrim()),
      material: gateTrim,
    },
  ];
  const random = randomSource(83104);
  const clear = routeClearance(track);
  const samples = [];
  for (let s = 0; s < track.length; s += 80)
    samples.push(track.sample(s).position);
  const nearRoute = (p) =>
    samples.some((q) => q.distanceToSquared(p) < 310 ** 2);
  const groups = new Map();
  const add = (category, matrix, angle, near) => {
    // Nearby shadow casters need local bounds. Whole-quadrant batches submit
    // distant civic geometry into a small sun-shadow camera on every frame.
    const sector = Math.floor(
      ((((angle % TAU) + TAU) % TAU) / TAU) * (near ? 8 : 4),
    );
    const axial = near ? Math.floor(matrix.elements[14] / 600) : 0;
    const key = `${category}:${sector}:${axial}:${near}`;
    if (!groups.has(key)) groups.set(key, { category, near, placements: [] });
    groups.get(key).placements.push(matrix);
  };
  const neighborhoods = [];
  const reserve = [];
  const reserved = (position, padding = 0) =>
    reservations.some((r) => r.contains(position, padding));
  // Real cutout foliage sits inside the physical chicane planters. Keep the
  // canopy well behind their stone faces so the clear lane stays readable.
  for (const island of track.challenges.filter((c) => c.kind === 'garden')) {
    for (let s = island.start + 20; s < island.end - 20; s += 24) {
      if (orielIslandWeight(island, s) < 0.3) continue;
      const edge = island.side * orielIslandEdge(island, s);
      const frame = track.sample(s);
      for (let x = edge + 4; x < 18; x += 6) {
        const position = frame.position
          .clone()
          .addScaledVector(frame.right, island.side * x)
          .addScaledVector(frame.up, 1.815);
        const size = 0.25 + random() * 0.06;
        add(
          'orchards',
          new T.Matrix4().compose(
            position,
            frame.quaternion
              .clone()
              .multiply(
                new T.Quaternion().setFromAxisAngle(
                  new T.Vector3(0, 1, 0),
                  random() * TAU,
                ),
              ),
            new T.Vector3(size, size * 0.8, size),
          ),
          Math.atan2(position.x, 1000 - position.y),
          true,
        );
      }
    }
  }
  for (const tree of promenadeTrees)
    add('trees', tree.matrix, tree.angle, true);
  for (const front of promenadeFronts) {
    add(front.category, front.matrix, front.angle, true);
    neighborhoods.push(front);
    reserve.push(front.position);
  }
  for (const place of civicPlacements) {
    const matrix = new T.Matrix4().compose(
      place.position,
      place.quaternion,
      place.scale,
    );
    const angle = Math.atan2(place.position.x, 1000 - place.position.y);
    add(place.category, matrix, angle, nearRoute(place.position));
    neighborhoods.push({ category: place.category, matrix, angle });
    reserve.push(place.position);
  }
  for (const anchor of plantingAnchors) {
    const position = anchor.position;
    add(
      anchor.kind === 'shrub' ? 'orchards' : 'trees',
      new T.Matrix4().compose(position, anchor.quaternion, anchor.scale),
      Math.atan2(position.x, 1000 - position.y),
      true,
    );
  }
  if (track.landmarks.corkscrew) {
    const f = track.sample(track.landmarks.corkscrew.start - 115);
    const p = f.position.clone().addScaledVector(f.right, -195);
    const angle = Math.atan2(p.x, 1000 - p.y),
      h = terrainHeight(angle, p.z) - 2;
    const position = shellPoint(angle, p.z, h + 28);
    if (clear(position, 112) && !reserved(position, 112)) {
      const toward = f.position.clone().sub(position),
        right = new T.Vector3(Math.cos(angle), Math.sin(angle), 0);
      const matrix = shellMatrix(
        angle,
        p.z,
        h,
        Math.atan2(toward.dot(right), toward.z),
        1.35,
      );
      add('gardenCourt', matrix, angle, true);
      neighborhoods.push({ category: 'gardenCourt', matrix, angle, position });
      reserve.push(position);
    }
  }
  for (const section of track.sections.filter(
    (s) => !promenadeFronts.some((f) => f.section === s.id),
  )) {
    if (section.id === 'sunline') continue;
    for (const side of [-1, 1]) {
      const distance = section.showcase + 135 + (side > 0 ? 140 : 0);
      if (
        track.jumps.some(
          (j) => distance > j.takeoff - 100 && distance < j.landingStart + 180,
        )
      )
        continue;
      const frame = track.sample(distance);
      for (const offset of [150, 190, 230]) {
        const near = frame.position
          .clone()
          .addScaledVector(frame.right, side * offset);
        const angle = Math.atan2(near.x, 1000 - near.y),
          z = near.z;
        if (lakeAt(angle, z) < 1.1) continue;
        const h = terrainHeight(angle, z) - 2.5,
          p = shellPoint(angle, z, h + 35);
        if (!clear(p, 108) || reserved(p, 85)) continue;
        const toward = frame.position.clone().sub(p);
        const right = new T.Vector3(Math.cos(angle), Math.sin(angle), 0);
        const yaw = Math.atan2(toward.dot(right), toward.z);
        const category = ['lakeside', 'terraces', 'waterside'].includes(
          section.id,
        )
          ? 'waterfront'
          : 'gardenCourt';
        const matrix = shellMatrix(angle, z, h, yaw, 1);
        add(category, matrix, angle, true);
        neighborhoods.push({ category, matrix, angle });
        reserve.push(p);
        break;
      }
    }
  }
  for (const { category, matrix, angle } of neighborhoods) {
    for (const anchor of kit.plantingAnchors[category] ?? []) {
      const size = category === 'waterfront' ? 0.21 : 0.18;
      const tree = matrix
        .clone()
        .multiply(new T.Matrix4().makeTranslation(...anchor))
        .multiply(new T.Matrix4().makeRotationY(random() * TAU))
        .multiply(new T.Matrix4().makeScale(size, size, size));
      add('trees', tree, angle, true);
    }
  }
  for (const distance of hubGateDistances(track)) {
    const frame = track.sample(distance);
    const matrix = new T.Matrix4().compose(
      frame.position.clone().addScaledVector(frame.up, -9),
      frame.quaternion,
      new T.Vector3(2.6, 1.75, 2),
    );
    add(
      'sunBracket',
      matrix,
      Math.atan2(frame.position.x, 1000 - frame.position.y),
      true,
    );
  }
  const plinths = [];
  for (const z of [-2270, 2270])
    for (let i = 0; i < 12; i++) {
      const angle = ((i + 0.5) / 12) * TAU;
      const seat = shellMatrix(angle, z, 45, z > 0 ? Math.PI : 0, 1.5);
      add('waterfrontFar', seat, angle, false);
      plinths.push(seat);
    }
  // Every high endcap terrace descends to the actual curved shell below.
  // The footing crosses the lowest retained ground, including at the corners.
  const stone = kit.prototypes.waterfront.find((part) =>
    /limestone/.test(part.material.name),
  ).material;
  const courses = [
    new T.BoxGeometry(147, 41, 66).translate(0, -22, 0),
    new T.BoxGeometry(154, 2.5, 74).translate(0, -1.22, 0),
    new T.BoxGeometry(150, 2, 70).translate(0, -7.6, 0),
    ...Array.from({ length: 9 }, (_, i) =>
      new T.BoxGeometry(4, 39, 71).translate((i - 4) * 17, -21, 0),
    ),
  ];
  const foundation = own(mergeGeometries(courses));
  for (const course of courses) course.dispose();
  stoneMaps?.coordinates(foundation);
  batchParts(
    [{ geometry: foundation, material: stone }],
    plinths,
    'Oriel / seated endcap foundations',
    group,
    own,
  );
  let placed = 0;
  const parcels = [];
  const occupiedBoroughs = new Set();
  for (let row = 0; row < 35; row++) {
    const z = -2200 + row * 130;
    for (let col = 0; col < 48; col++) {
      const nominalAngle = (col / 48) * TAU;
      const borough = boroughAt(nominalAngle, z);
      if (!borough) continue;
      const angle = nominalAngle + (random() - 0.5) * 0.036;
      const axial = z + (random() - 0.5) * 36;
      if (lakeAt(angle, axial) < 1.13 || groundSlope(angle, axial) > 0.065)
        continue;
      const height = terrainHeight(angle, axial) - 3.5;
      const p = shellPoint(angle, axial, height + 30);
      if (
        reserved(p, 90) ||
        reserve.some((q) => q.distanceToSquared(p) < 170 ** 2) ||
        !clear(p, 128)
      )
        continue;
      const near = nearRoute(p),
        r = random();
      const base =
        borough.distance < 0.32 && r < 0.25
          ? 'tower'
          : borough.id % 3 === 0 && r < 0.68
            ? 'waterfront'
            : 'gardenCourt';
      const scale =
        base === 'tower'
          ? 0.9 + random() * 0.2
          : base === 'waterfront'
            ? 0.72 + random() * 0.12
            : 0.95 + random() * 0.1;
      const category = base + (near ? '' : 'Far');
      // Unequal founded wings address their shared civic court, rather than
      // every parcel repeating the same frontage across a long town row.
      const yaw = borough.yaw + (row % 2 ? Math.PI : 0);
      const matrix = shellMatrix(angle, axial, height, yaw, scale);
      add(category, matrix, angle, near);
      placed++;
      occupiedBoroughs.add(borough.id);
      parcels.push({
        row,
        col,
        angle,
        z: axial,
        borough: borough.id,
        height: terrainHeight(angle, axial),
      });
      if (base !== 'tower' && random() < 0.68) {
        for (const anchor of (kit.plantingAnchors[base] ?? []).slice(0, 2)) {
          const tree = matrix
            .clone()
            .multiply(new T.Matrix4().makeTranslation(...anchor))
            .multiply(new T.Matrix4().makeRotationY(random() * TAU))
            .multiply(new T.Matrix4().makeScale(0.9, 0.9, 0.9));
          add('orchards', tree, angle, near);
        }
      }
    }
  }
  // Paired mature avenues attach the greenery to the race's actual districts.
  for (let s = 20; s < track.length; s += 45) {
    if (civicExcluded(track, s, 100)) continue;
    if (track.isGap(s)) continue;
    const frame = track.sample(s);
    const radial = Math.hypot(frame.position.x, frame.position.y - 1000);
    if (radial < 890) continue;
    for (const side of [-1, 1]) {
      const p = frame.position
        .clone()
        .addScaledVector(frame.right, side * (53 + random() * 18));
      const angle = Math.atan2(p.x, 1000 - p.y),
        z = p.z;
      if (lakeAt(angle, z) < 1.1) continue;
      const h = terrainHeight(angle, z);
      const top = shellPoint(angle, z, h + 14);
      if (reserved(top, 16)) continue;
      if (reserve.some((q) => q.distanceToSquared(top) < 140 ** 2)) continue;
      if (!clear(top, 35)) continue;
      add(
        'trees',
        shellMatrix(
          angle,
          z,
          h,
          random() * TAU,
          new T.Vector3(
            0.2 + random() * 0.06,
            0.22 + random() * 0.09,
            0.2 + random() * 0.06,
          ),
        ),
        angle,
        true,
      );
    }
  }
  const groves = [
    [1.55, 760],
    [2.35, -30],
    [5.45, -1420],
    [0.72, -930],
    [3.35, 1120],
  ];
  for (const [centerAngle, centerZ] of groves)
    for (let row = -4; row <= 4; row++)
      for (let col = -4; col <= 4; col++) {
        if (row * row + col * col > 28 || random() < 0.12) continue;
        const angle = centerAngle + (col * 28 + (random() - 0.5) * 6) / 1000,
          z = centerZ + row * 34 + (random() - 0.5) * 7;
        if (lakeAt(angle, z) < 1.13 || groundSlope(angle, z) > 0.18) continue;
        const h = terrainHeight(angle, z),
          p = shellPoint(angle, z, h + 10);
        if (
          reserved(p, 16) ||
          !clear(p, 65) ||
          reserve.some((q) => q.distanceToSquared(p) < 85 ** 2)
        )
          continue;
        const scale = 1.1 + random() * 0.35;
        add(
          'orchards',
          shellMatrix(
            angle,
            z,
            h - 0.25,
            random() * TAU,
            new T.Vector3(scale, scale, scale),
          ),
          angle,
          nearRoute(p),
        );
      }
  for (const { category, placements, near } of groups.values()) {
    const parts =
      category === 'trees'
        ? treeParts
        : category === 'orchards'
          ? forest.shrubParts
          : category === 'sunBracket'
            ? sunBracket
            : kit.prototypes[category];
    if (near && details[category]) {
      civicBlock(
        [...parts, details[category]],
        kit.prototypes[category + 'Far'],
        placements,
        category,
        group,
        own,
      );
      continue;
    }
    batchParts(
      parts,
      placements,
      `Oriel / ${category === 'trees' ? 'Worldkit garden pines' : category + ' civic streets'}`,
      group,
      own,
      near,
    );
  }
  group.userData.civicCount = placed;
  group.userData.boroughCount = occupiedBoroughs.size;
  group.userData.neighborhoodCount = neighborhoods.length;
  group.userData.usesWorldkit =
    '@worldkit/environment/living-forest; low windward canopy and canonical bark/foliage textures';
  return {
    group,
    parcels,
    materials: [...materials, ...treeParts.map((p) => p.material)],
  };
}
