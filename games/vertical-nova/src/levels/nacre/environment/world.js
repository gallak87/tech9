import * as T from 'three';
import { tidalPierLayout } from '../track/structure.js';
import { groundFrame } from '../../../environment/placement.js';
import { buildCaldera } from './caldera.js';
import { plantTrench } from './trench.js';
import { createBatches, seededRandom } from './geometry.js';
import { createReefSponge } from './organic.js';
import { addObservatory, addTideStation } from './observatory.js';
import {
  createLeviathanPath,
  createLeviathanReturnPath,
} from './leviathan/path.js';
import { nacreSeabedHeight } from './seabed.js';

export function createNacreWorld(track, materials, clearance, random, seabedY) {
  const batches = createBatches();
  const placements = [];
  const lightAnchors = [];
  const waterY = track.waterY ?? 0;
  // Both the above-water and returning arcs need open water throughout
  // the full sweep, including the tail on the first submerged approach.
  const passage = [
    createLeviathanPath(track),
    createLeviathanReturnPath(track),
  ].flatMap((path) => {
    const points = [];
    for (let arc = path.startArc - 286; arc < path.endArc + 8; arc += 8)
      points.push(path.sample(arc).position);
    return points;
  });
  const occupied = (x, z, radius, minY, maxY) =>
    passage.some(
      (q) =>
        q.y + 30 >= minY &&
        q.y - 30 <= maxY &&
        (q.x - x) ** 2 + (q.z - z) ** 2 < (radius + 30) ** 2,
    );
  function place(distance, side, offset, radius, minY, maxY, kind) {
    const frame = groundFrame(track, distance);
    const reservedRadius = radius + 12;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const p = frame.position
        .clone()
        .addScaledVector(frame.right, side * (offset + attempt * 42));
      if (!clearance.clears(p.x, p.z, reservedRadius, minY, maxY)) continue;
      if (occupied(p.x, p.z, reservedRadius, minY, maxY)) continue;
      placements.push({ kind, distance, x: p.x, z: p.z, radius, minY, maxY });
      return p;
    }
    return null;
  }
  // The two forks of a tidal pier sit on the same ridge. Scour exposes
  // the leading rocks and leaves a wake of smaller blocks down-current.
  const footings = [];
  for (const { distance, side, root, frame } of tidalPierLayout(track)) {
    if (distance < 3060 || distance > 6120) continue;
    footings.push(root);
    if (side < 0 && distance % 5 > 1) continue;
    const count = distance < 3740 || distance > 5780 ? 16 : 10;
    const flow = Math.atan2(frame.tangent.x, frame.tangent.z) + side * 0.89;
    for (let i = 0; i < count; i++) {
      const phase = distance * 0.1 + i * 4.13;
      const a = flow + Math.sin(phase) * 1.8;
      const reach = 3 + i * 2.4;
      const x = root.x + Math.sin(a) * reach;
      const z = root.z + Math.cos(a) * reach;
      const floor = nacreSeabedHeight(track, x, z);
      const r = (1 - i / count) * (8 + 5 * Math.cos(phase * 0.7)) + 2;
      const h = r * (0.8 + 0.4 * Math.sin(phase));
      batches.add(
        'talus',
        materials.basalt,
        [x, floor, z],
        [r * 1.16, h, r],
        [0.09, a, 0.18],
        i % 2 ? '#606f72' : '#92a8a4',
      );
    }
  }
  // Living terrace clearings replace nearby solitary stacks rather than
  // burying the new habitat behind the previous upright composition.
  const reefClearings = [
    [4100, -1],
    [5600, 1],
  ].map(([s, side]) => {
    const frame = groundFrame(track, s);
    return frame.position.clone().addScaledVector(frame.right, side * 230);
  });
  // A common submerged plinth carries each wave-cut foot down to the
  // surveyed floor. Varying bathymetry must not stretch the ledges above it.
  function coast(profile, p, rootY, top, width, depth, yaw, color) {
    const height = (top - waterY) / 0.68;
    const joint = waterY - height * 0.14;
    batches.add(
      'reefRoot',
      materials.basalt,
      [p.x, (rootY + joint) / 2, p.z],
      [width * 0.85, joint - rootY, depth * 0.77],
      [0, yaw, 0],
      '#758486',
    );
    batches.add(
      profile,
      materials.basalt,
      [p.x, top - height / 2, p.z],
      [width, height, depth],
      [0, yaw, 0],
      color,
    );
  }
  // Weathered asymmetric pinnacles rise out of broad, irregular talus feet.
  for (let i = 0; i < 32; i += 1) {
    const distance = (track.length * (i + 0.3)) / 32;
    if (i % 3 === 0 || distance < 3400 || distance > 5920) continue;
    const radius = 38 + random() * 37;
    const top = waterY - 18 - random() * 54;
    const p = place(
      distance,
      i % 2 ? 1 : -1,
      195,
      radius + 14,
      seabedY - 40,
      top + 12,
      'basalt-spire',
    );
    if (!p) continue;
    const rootY = nacreSeabedHeight(track, p.x, p.z) - 12;
    const height = top - rootY;
    const color = new T.Color().setHSL(
      0.52 + random() * 0.02,
      0.075,
      0.31 + random() * 0.1,
    );
    const spireYaw = random() * 6;
    if (reefClearings.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 115)) {
      placements.pop();
      continue;
    }
    batches.add(
      'reefSpire',
      materials.basalt,
      [p.x, rootY + height / 2, p.z],
      [radius * 0.9, height, radius * 0.82],
      [0, spireYaw, 0],
      color,
    );
    // An attached lower shoulder breaks the solitary obelisk silhouette;
    // both stacks stay inside the site's existing conservative footprint.
    const shoulderAngle = i * 1.73;
    const shoulderX = p.x + Math.cos(shoulderAngle) * radius * 0.32;
    const shoulderZ = p.z + Math.sin(shoulderAngle) * radius * 0.3;
    const shoulderRoot = nacreSeabedHeight(track, shoulderX, shoulderZ) - 14;
    const shoulderHeight = height * (0.54 + (i % 3) * 0.045);
    batches.add(
      'reefSpire',
      materials.basalt,
      [shoulderX, shoulderRoot + shoulderHeight / 2, shoulderZ],
      [radius * 0.7, shoulderHeight, radius * 0.66],
      [0, i * 0.71 + 0.6, 0],
      color,
    );
    for (let b = 0; b < 3; b += 1) {
      const h = height * (0.18 + b * 0.065);
      batches.add(
        b % 2 ? 'reefRockA' : 'reefRockB',
        materials.basalt,
        [
          p.x + Math.sin(i + b * 2.1) * radius * 0.22,
          rootY + h * 0.6,
          p.z + Math.cos(i + b * 2.1) * radius * 0.18,
        ],
        [radius * (0.75 - b * 0.08), h, radius * (0.68 - b * 0.07)],
        [0, i * 0.71 + b, 0.08 * Math.sin(i)],
        color,
      );
    }
  }
  // Shelves below the surface carry the stepped basalt into the trench.
  const geologySites = [
    [3660, -1],
    [4100, -1, true],
    [4370, 1],
    [4670, -1],
    [5600, 1, true],
  ];
  for (const [index, [distance, side, living]] of geologySites.entries()) {
    const frame = track.sample(distance);
    const top = frame.position.y - 22;
    const radius = living ? 154 : 174;
    const p = place(
      distance,
      side,
      living ? 230 : 305,
      radius,
      seabedY - 45,
      top + (living ? 58 : 4),
      'reef-bearing-terrace',
    );
    if (!p) continue;
    const rootY = nacreSeabedHeight(track, p.x, p.z) - 16;
    const height = top - rootY;
    const yaw =
      Math.atan2(frame.tangent.x, frame.tangent.z) + 0.3 * Math.sin(index * 2);
    batches.add(
      'reefShelf',
      materials.basalt,
      [p.x, rootY + height / 2, p.z],
      [radius * 0.84, height, radius],
      [0, yaw, 0],
      '#71918b',
    );
    // Attached lower talus follows the same bedding and never floats above the
    // surveyed seabed. Its extent remains within the reserved site envelope.
    batches.add(
      'reefShelf',
      materials.basalt,
      [p.x, rootY + height * 0.26, p.z],
      [radius, height * 0.52, radius * 0.91],
      [0, yaw + 0.16, 0],
      '#667e79',
    );
    if (living) {
      const shelfPosition = [p.x, rootY + height / 2, p.z];
      const shelfSize = [radius * 0.84, height, radius];
      const colonies = [
        [-22, -8, [34, 44, 29], '#a7bba8'],
        [22, 16, [28, 32, 25], '#b5a7b6'],
        [0, -28, [36, 38, 31], '#a7b9ad'],
      ];
      let growthTop = top;
      for (const [
        colony,
        [forward, toward, size, tint],
      ] of colonies.entries()) {
        const position = p
          .clone()
          .addScaledVector(frame.tangent, forward)
          .addScaledVector(frame.right, -side * toward);
        const samples = [
          [0, 0],
          [-size[0] * 0.65, 0],
          [size[0] * 0.65, 0],
          [0, -size[2] * 0.65],
          [0, size[2] * 0.65],
        ]
          .map(([x, z]) =>
            batches.surface(
              'reefShelf',
              shelfPosition,
              shelfSize,
              [0, yaw, 0],
              position.x + x,
              position.z + z,
            ),
          )
          .filter((y) => y !== null);
        if (samples.length !== 5) continue;
        position.y = Math.min(...samples) - 1.2;
        batches.add(
          'reefSponge',
          materials.reefCoral,
          position.toArray(),
          size,
          [0, yaw + colony * 1.7, 0],
          tint,
        );
        growthTop = Math.max(growthTop, position.y + size[1]);
      }
      const lightPosition = p
        .clone()
        .addScaledVector(frame.tangent, -22)
        .addScaledVector(frame.right, -side * 35);
      lightPosition.y = growthTop + 15;
      lightAnchors.push({
        position: lightPosition,
        color: '#9fc8b8',
        intensity: 4800,
        priority: 3,
      });
      placements.at(-1).growthTop = growthTop;
    }
  }
  const seedShelves = plantTrench({
    track,
    batches,
    materials,
    place,
    placements,
    seabedY,
    random: seededRandom(84102),
  });
  // Two close reef outcrops carry living tissue at the driver's horizon. Their
  // broad accreted caps intersect the rooted geology rather than perching on tips.
  const rootGeometry = createReefSponge(),
    rootVertices = rootGeometry.attributes.position;
  const encrustingRoots = [],
    encrustingBody = [];
  for (let i = 0; i < rootVertices.count; i++) {
    const vertex = new T.Vector3().fromBufferAttribute(rootVertices, i);
    encrustingBody.push(vertex);
    if (Math.abs(vertex.y + 0.08) < 0.00001) encrustingRoots.push(vertex);
  }
  rootGeometry.dispose();
  for (const [index, distance] of [4030, 5670].entries()) {
    const frame = groundFrame(track, distance),
      radius = 30;
    const cap = frame.position.y + 14;
    const p = place(
      distance,
      -1,
      85,
      radius,
      seabedY - 40,
      cap,
      'near-field-encrusting-assembly',
    );
    if (!p) continue;
    const rootY = nacreSeabedHeight(track, p.x, p.z) - 12;
    const crownY = frame.position.y - 6,
      height = crownY - rootY;
    const yaw = Math.atan2(frame.tangent.x, frame.tangent.z) + 0.35;
    batches.add(
      'reefRoot',
      materials.basalt,
      [p.x, rootY + height / 2, p.z],
      [radius * 0.95, height, radius * 0.93],
      [0, yaw, 0],
      '#879c92',
    );
    const support = {
      position: [p.x, crownY - 3.5, p.z],
      size: [radius * 0.94, 8, radius * 0.88],
      rotation: [0, yaw, 0],
    };
    batches.add(
      'reefRockA',
      materials.basalt,
      support.position,
      support.size,
      support.rotation,
      '#879c92',
    );
    let growthTop = -Infinity;
    for (const [colony, [along, toward, size]] of [
      [-5, -5, [13, 28, 12]],
      [7, -5, [10, 23, 10]],
    ].entries()) {
      const center = p
        .clone()
        .addScaledVector(frame.tangent, along)
        .addScaledVector(frame.right, toward);
      // Open mouths face the driver's sightline; low folded tissue grows from
      // the cap rather than presenting tall closed-looking tips from below.
      const axis = frame.right
        .clone()
        .multiplyScalar(0.8660254)
        .addScaledVector(frame.up, 0.5)
        .normalize();
      const orientation = new T.Quaternion()
        .setFromUnitVectors(frame.up, axis)
        .multiply(
          new T.Quaternion().setFromAxisAngle(frame.up, yaw + colony * 1.8),
        );
      const rotation = new T.Euler()
        .setFromQuaternion(orientation)
        .toArray()
        .slice(0, 3);
      const scale = new T.Vector3(...size);
      const samples = encrustingRoots.map((vertex) => {
        const foot = vertex
          .clone()
          .multiply(scale)
          .applyQuaternion(orientation);
        const surface = batches.surface(
          'reefRockA',
          support.position,
          support.size,
          support.rotation,
          center.x + foot.x,
          center.z + foot.z,
        );
        return surface === null ? null : surface - foot.y;
      });
      if (samples.some((y) => y === null)) continue;
      center.y = Math.min(...samples) - 1;
      const relativeTop = Math.max(
        ...encrustingBody.map(
          (vertex) =>
            vertex.clone().multiply(scale).applyQuaternion(orientation).y,
        ),
      );
      center.y = Math.min(center.y, cap - relativeTop);
      batches.add(
        'reefSponge',
        materials.reefCoral,
        center.toArray(),
        size,
        rotation,
        colony ? '#ddd5d7' : '#dbe4cf',
      );
      growthTop = Math.max(growthTop, center.y + relativeTop);
    }
    // Accreted fragments and short attached growth break the exposed ledge
    // rim, joining the organism's buried root to the surrounding reef rock.
    for (let fragment = 0; fragment < 8; fragment++) {
      const angle = (fragment * Math.PI) / 4 + index * 0.37;
      const reach = 17 + (fragment % 3) * 2;
      const x = p.x + Math.cos(angle) * reach,
        z = p.z + Math.sin(angle) * reach;
      const y = batches.surface(
        'reefRockA',
        support.position,
        support.size,
        support.rotation,
        x,
        z,
      );
      if (y === null) continue;
      batches.add(
        'reefRockB',
        materials.basalt,
        [x, y - 0.8, z],
        [
          3.6 + (fragment % 2) * 1.1,
          2.3 + (fragment % 3) * 0.35,
          3.1 + (fragment % 2) * 0.8,
        ],
        [0, angle, 0.04 * Math.sin(fragment)],
        '#879c92',
      );
      batches.beam(
        materials.kelp,
        [x, y - 0.5, z],
        [x + Math.cos(angle) * 2.5, y + 0.8, z + Math.sin(angle) * 2.5],
        0.32,
        null,
        'twig',
      );
    }
    const lightPosition = p.clone().addScaledVector(frame.right, 10);
    lightPosition.y = growthTop + 12;
    lightAnchors.push({
      position: lightPosition,
      color: index ? '#b5c7c2' : '#bdcbb4',
      intensity: 1600,
      priority: 2,
    });
    placements.at(-1).growthTop = growthTop;
    placements.at(-1).roadHeight = frame.position.y;
  }
  // Large living canopies frame the submerged course above its barrier line.
  const gardens = [];
  for (
    let distance = track.surfaceCrossings[0] + 140;
    distance < track.surfaceCrossings[1];
    distance += 126
  ) {
    if (
      (distance < 4790 || distance > 5650) &&
      track.sample(distance).position.y < waterY - 42
    )
      gardens.push({ distance, side: gardens.length % 2 ? 1 : -1 });
  }

  const shelves = [];
  for (const [index, garden] of gardens.entries()) {
    const frame = groundFrame(track, garden.distance);
    const floor = frame.position.y - 26;
    const top = Math.min(waterY - 8, frame.position.y + 48);
    const p = place(
      garden.distance,
      garden.side,
      132,
      64,
      seabedY - 40,
      top + 3,
      'living-reef-canopy',
    );
    if (!p) continue;
    const rootY = nacreSeabedHeight(track, p.x, p.z) - 14;
    const height = floor - rootY;
    const baseColor = index % 2 ? '#6f8c85' : '#788a95';
    batches.add(
      'reefRockB',
      materials.basalt,
      [p.x, (rootY + floor) / 2, p.z],
      [57, height * 0.64, 49],
      [0, index * 0.81, 0],
      baseColor,
    );
    for (let tier = 0; tier < 3; tier += 1) {
      const a = index * 1.4 + tier * 2.1;
      batches.add(
        'reefRockA',
        materials.basalt,
        [p.x + Math.cos(a) * 23, floor - 13 - tier * 8, p.z + Math.sin(a) * 19],
        [30, 20 + tier * 3, 27],
        [0, a, 0.13],
        baseColor,
      );
    }
    const site = placements.at(-1);
    site.roadHeight = frame.position.y;
    site.growthTop = top;
    shelves.push({ frame, p, floor, top, index });
  }
  // Root against the finished shelves, including overlaps with later sites.
  for (const { frame, p, floor, top, index } of shelves) {
    const towardRoad = frame.position.clone().sub(p);
    towardRoad.addScaledVector(frame.tangent, -75);
    const facing = Math.atan2(towardRoad.x, towardRoad.z);
    for (let fan = 0; fan < 4; fan += 1) {
      const a = index * 0.9 + fan * 1.5;
      const x = p.x + Math.cos(a) * 19,
        z = p.z + Math.sin(a) * 16;
      const y = batches.reefSurface(x, z);
      if (y === null)
        throw new Error('The canopy root missed its basalt shelf');
      const crownY = y - 1.75;
      const span = Math.max(4, Math.min(top - crownY, 54 + fan * 3));
      const size = [
        Math.min(26 + fan * 3, span),
        span,
        Math.min(23, span * 0.65),
      ];
      const rotation = [0.05, facing + (fan - 1.5) * 0.47, -0.29 + fan * 0.17];
      const tint = ['#ee782e', '#edb970', '#e6d1b5', '#b35649'][
        (index + fan) % 4
      ];
      batches.add(
        'canopyFan',
        materials.fan,
        [x, crownY, z],
        size,
        rotation,
        tint,
      );
    }
    for (let ribbon = 0; ribbon < 9; ribbon += 1) {
      const a = index + ribbon * 2.37;
      const x = p.x + Math.cos(a) * (17 + (ribbon % 3) * 9),
        z = p.z + Math.sin(a) * (15 + (ribbon % 3) * 8);
      // Keep the large angular leaves in the understory. Taller dark
      // blades would cut blocky holes in the backlit silhouettes.
      const y = batches.reefSurface(x, z);
      if (y === null) throw new Error('The reef ribbon missed its shelf');
      const baseY = y - 1;
      const ribbonHeight = Math.min(
        14 + (ribbon % 4) * 4,
        Math.max(4, top - baseY),
      );
      batches.add(
        'ribbon',
        ribbon % 3 === 0 ? materials.warmCoral : materials.ribbon,
        [x, baseY, z],
        [ribbonHeight * 0.52, ribbonHeight, ribbonHeight * 0.43],
        [0, facing + a, (ribbon % 2 ? -1 : 1) * 0.05],
      );
    }
    lightAnchors.push({
      position: new T.Vector3(p.x, floor + 18, p.z),
      color:
        index % 3 === 0 ? '#d4a66b' : index % 3 === 1 ? '#729deb' : '#51cbb8',
    });
  }
  seedShelves();
  buildCaldera({ track, batches, materials, place, coast, seabedY, waterY });
  // Distinct off-road sonar lenses sit beyond each landing, leaving the target clear.
  for (const [index, jump] of (track.jumps ?? []).entries()) {
    const distance = jump.landingEnd + 64;
    const frame = track.sample(distance);
    const lensY = frame.position.y + 18;
    const p = place(
      distance,
      index ? -1 : 1,
      105,
      32,
      seabedY - 40,
      lensY + 23,
      'landing-sonar-lens',
    );
    if (!p) continue;
    const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
    const foundationY = nacreSeabedHeight(track, p.x, p.z) - 8;
    batches.add(
      'tube',
      materials.alloy,
      [p.x, (foundationY + lensY - 10) / 2, p.z],
      [6, lensY - 10 - foundationY, 6],
    );
    // Keep the dry station's caisson in the swell and seat the submerged
    // station in the sediment. Both carry the same fork and lens mechanism.
    const foot = lensY > waterY ? waterY : foundationY;
    const point = (x, y, z = 0) => [
      p.x + Math.cos(yaw) * x + Math.sin(yaw) * z,
      y,
      p.z - Math.sin(yaw) * x + Math.cos(yaw) * z,
    ];
    const band = (y, radius, height, color) =>
      batches.add(
        'tube',
        materials.pearl,
        point(0, y),
        [radius, height, radius],
        [0, yaw, 0],
        color,
      );
    const plate = (x, y, z, size, color) =>
      batches.add(
        'box',
        materials.pearl,
        point(x, y, z),
        size,
        [0, yaw, 0],
        color,
      );
    band(foot, 13, 28, '#435962');
    band(foot + 13, 14, 3, '#7c9298');
    band(foot + 17, 10, 6, '#c4c9bf');
    band(lensY - 29, 7.9, 2, '#283e48');
    band(lensY - 27, 8.2, 2, '#c49358');
    band(lensY - 22, 9.5, 8, '#536973');
    band(lensY - 16.5, 8.5, 3, '#c7d5d4');
    const length = lensY - 28 - (foot + 20);
    if (length > 0) {
      for (const side of [-1, 1]) {
        plate(
          side * 5.5,
          foot + 20 + length / 2,
          0,
          [3.5, length, 9],
          '#cad1cb',
        );
      }
    }
    for (const side of [-1, 1]) {
      batches.beam(
        materials.alloy,
        point(side * 6, lensY - 22),
        point(side * 19, lensY),
        2.3,
      );
      // The pivot axle and its bronze cap share the approach-facing axis.
      const axle = (z) => point(side * 19, lensY, z);
      batches.beam(materials.pearl, axle(-3.2), axle(3.2), 3.6, '#526b71');
      batches.beam(materials.pearl, axle(-4), axle(-3), 2.1, '#d1ab76');
      plate(side * 14, lensY, 0, [5, 2.6, 4], '#83969b');
    }
    batches.add(
      'ring',
      materials.alloy,
      point(0, lensY),
      [12, 12, 26],
      [0, yaw, 0],
    );
    batches.add(
      'ring',
      materials.pearl,
      [p.x, lensY, p.z],
      [19, 19, 19],
      [0, yaw, 0],
    );
    batches.add(
      'ring',
      index ? materials.glow : materials.amber,
      [p.x, lensY, p.z],
      [16.5, 16.5, 16.5],
      [0, yaw, 0],
    );
    batches.add(
      'lens',
      materials.glass,
      [p.x, lensY, p.z],
      [12, 12, 5],
      [0, yaw, 0],
    );
    batches.add(
      'orb',
      index ? materials.glow : materials.amber,
      [p.x, lensY + 21, p.z],
      [2, 2, 2],
    );
  }
  const observatory = place(
    2710,
    -1,
    532,
    167,
    seabedY - 40,
    waterY + 304,
    'tide-observatory',
  );
  if (observatory) {
    addObservatory(
      batches,
      materials,
      observatory,
      waterY,
      nacreSeabedHeight(track, observatory.x, observatory.z) - 12,
    );
    addTideStation(batches, materials, observatory, waterY, (x, z) =>
      nacreSeabedHeight(track, x, z),
    );
  }
  return {
    group: batches.finish('Nacre / archipelago, reefs and tide observatory'),
    placements,
    footings,
    lightAnchors,
  };
}
