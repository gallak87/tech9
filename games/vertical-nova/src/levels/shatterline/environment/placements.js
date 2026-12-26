import * as T from 'three';
import collisionKit from '../../../../assets/levels/shatterline/collision-kit.json' with { type: 'json' };
import { createReceivingCampusTriangles } from './receiver.js';
import { createShatterlineCradleGeometry } from './cradles.js';
import {
  shatterlineGroundHeight,
  shatterlineTerrainSurface,
} from './terrain.js';
import { createShatterlineDescentTriangles } from './descents.js';
import { groundFrame } from '../../../environment/placement.js';

/** Same finite assemblies and transforms drive visible assets and solid proxies. */
export function shatterlinePlacements(track) {
  const placements = [];
  const at = (z) => (track.distanceAt ? track.distanceAt(z) : z);
  const descentAt = (s, margin = 0) =>
    [...(track.descents ?? []), ...(track.variations ?? [])].some(
      (d) => s > d.start - margin && s < d.end + margin,
    );
  const add = (
    asset,
    s,
    lateral = 0,
    height = 0,
    scale = 1,
    yaw = 0,
    worldZ = null,
    worldX = null,
  ) => {
    if (
      ((asset === 'load-foundation' && lateral === 0) ||
        asset === 'service-gallery' ||
        asset === 'service-shelter') &&
      descentAt(s, 85)
    )
      return;
    const f = groundFrame(track, s),
      position = f.position.addScaledVector(f.right, lateral);
    position.y += height;
    if (worldZ !== null) position.z = worldZ;
    if (worldX !== null) position.x = worldX;
    const quaternion = new T.Quaternion().setFromAxisAngle(
      new T.Vector3(0, 1, 0),
      Math.atan2(f.tangent.x, f.tangent.z) + yaw,
    );
    const size = Array.isArray(scale)
      ? new T.Vector3(...scale)
      : new T.Vector3().setScalar(scale);
    if (asset === 'service-shelter') {
      const road = track.sample(s);
      quaternion.copy(road.quaternion);
      position
        .copy(road.position)
        .addScaledVector(road.right, lateral)
        .addScaledVector(road.up, height);
      size.x *= 1.16;
    }
    if (asset === 'load-foundation' && lateral === 0) position.y -= 16;
    if (asset === 'load-foundation')
      size.y = Math.max(
        0.82,
        (position.y -
          shatterlineGroundHeight(track, position.x, position.z) +
          15) /
          170,
      );
    if (asset === 'fractured-cassette') {
      // These are fallen accelerator fragments, not suspended road fixtures.
      // Their graphite underside rests on real bedrock instead of inheriting
      // a fixed altitude offset from the elevated route.
      const terrain = shatterlineTerrainSurface(track, position.x, position.z);
      const forward = new T.Vector3(0, 0, 1).applyQuaternion(quaternion);
      forward
        .addScaledVector(terrain.normal, -forward.dot(terrain.normal))
        .normalize();
      const right = terrain.normal.clone().cross(forward).normalize();
      quaternion.setFromRotationMatrix(
        new T.Matrix4().makeBasis(right, terrain.normal, forward),
      );
      position
        .copy(terrain.position)
        .addScaledVector(terrain.normal, 6.5 * size.y);
      let rise = -Infinity;
      for (const [x, z] of [
        [0, 0],
        [-14, -17.5],
        [-14, 17.5],
        [14, -17.5],
        [14, 17.5],
      ]) {
        const bottom = new T.Vector3(x * size.x, -6.5 * size.y, z * size.z)
          .applyQuaternion(quaternion)
          .add(position);
        rise = Math.max(
          rise,
          shatterlineTerrainSurface(track, bottom.x, bottom.z).position.y -
            bottom.y,
        );
      }
      // A shallow bed of rubble buries the contact edge without concealing the asset.
      position.y += rise - 0.4;
    }
    const matrix = new T.Matrix4().compose(position, quaternion, size);
    // A world-Z shear keeps each broad bedding mass on the same falling mountain
    // face, including opposing and rotated ranges; roofs and machinery stay plumb.
    if (asset === 'crown-hero')
      matrix
        .multiply(new T.Matrix4().makeTranslation(0, 90, 0))
        .multiply(new T.Matrix4().makeRotationX(0.42))
        .multiply(new T.Matrix4().makeTranslation(0, -90, 0));
    if (asset.startsWith('geology-')) {
      const before = track.sample(Math.max(0, s - 280)),
        after = track.sample(Math.min(track.length, s + 280));
      const delta = after.position.clone().sub(before.position);
      const far = asset === 'geology-distant-range';
      const grade = far
        ? (track.sample(track.length).position.y - track.sample(0).position.y) /
          track.spineZAt(track.sourceLength)
        : T.MathUtils.clamp(
            delta.y / Math.max(1, Math.hypot(delta.x, delta.z)),
            -0.85,
            -0.06,
          );
      const downhill = far ? new T.Vector3(0, 0, 1) : f.tangent;
      for (const column of [0, 4, 8])
        matrix.elements[column + 1] +=
          grade *
          (downhill.x * matrix.elements[column] +
            downhill.z * matrix.elements[column + 2]);
    }
    placements.push({
      asset,
      s,
      lateral,
      matrix,
      position,
      quaternion,
      scale: size,
      id: `shatterline-${asset}-${placements.length}`,
    });
  };
  const gapAt = (s, margin = 0) =>
    track.jumps.some(
      (j) => s > j.takeoff - margin && s < j.landingStart + margin,
    );
  // Frame the summit plunge with the entire broken aperture visible from the grid.
  add('crown-severed', 313, 0, 3, 1.12, -0.13);
  add('crown-broken', at(1000), 330, -150, 1.05, -0.48);
  // Severance: one cut-off accelerator on the lip, then a clear broken valley.
  const [severance, crown, horizon] = track.jumps.filter((j) => j.hero);
  add('crown-broken', severance.takeoff - 155, 0, -12, 1.15, -0.15);
  add(
    'fractured-cassette',
    severance.takeoff - 25,
    -125,
    -100,
    [2.4, 2.2, 3],
    -0.8,
  );
  add('crown-broken', severance.landingStart + 320, 270, -145, 0.98, 0.65);
  // The unique Crown Shot assembly is the only complete giant aperture here.
  add('crown-hero', at(4840), 0, 12, 1.52, -0.035);
  for (const side of [-1, 1])
    add('load-foundation', at(4840), side * 210, -112, [2, 2.25, 2]);
  // Horizon: no wall or repeated ring beyond the last launch; the receiving campus
  // is visible across a completely open basin.
  add('crown-terminal', horizon.takeoff - 105, 0, -12, 1.12, 0);
  for (const jump of [severance, crown, horizon])
    for (const side of [-1, 1]) {
      add(
        'load-foundation',
        jump.takeoff - 42,
        side * 78,
        -21,
        [1.1, 1.8, 1.25],
      );
      add(
        'load-foundation',
        jump.landingStart + 70,
        side * 79,
        -22,
        [1.1, 2.1, 1.25],
      );
      add('service-gallery', jump.takeoff - 105, side * 95, -9, 1);
    }
  for (let s = 230; s < track.finishDistance; s += 230) {
    if (gapAt(s, 55) || descentAt(s, 100)) continue;
    add('load-foundation', s, 0, -30, [0.76, 1, 0.84]);
    if (Math.floor(s / 230) % 2 === 0)
      add('service-gallery', s + 16, 108, -6, 1);
    if (Math.floor(s / 230) % 3 === 0)
      add('service-gallery', s - 30, -108, -12, 0.9);
  }
  // Broken machinery is occasional and directionally varied, never a ring tunnel.
  for (const [z, lateral, scale, yaw] of [
    [2780, 160, 0.7, -0.19],
    [5510, 310, 0.73, -0.4],
    [6670, -180, 0.67, 0.1],
    [8020, -290, 0.7, 0.52],
  ])
    add('crown-broken', at(z), lateral, lateral ? -95 : -10, scale, yaw);
  // Partially quarried yokes. Each has its own inclination and burial
  // line, with individual braced shoes tied to the cut rather than the road.
  for (const [s, side, height, scale, angle] of [
    [1800, -1, -79, 0.88, 0.42],
    [3530, 1, -92, 1.04, -0.07],
    [3860, 1, -130, 1.44, 0.16],
    [6250, -1, -137, 1.57, 0.06],
    [11620, 1, -82, 0.86, 0.2],
    [12000, 1, -62, 1.2, -0.23],
    [15050, -1, -89, 1.15, -0.1],
    [15650, -1, -98, 1.54, -0.02],
    [21870, -1, -58, 0.96, -0.11],
    [24890, 1, -103, 1.12, 0.21],
    [28950, 1, -106, 1.28, 0.49],
    [31530, -1, -134, 1.43, -0.5],
    [31860, 1, -200, 1.65, 0.21],
    [32020, -1, -210, 2.06, -0.14],
    [32370, 1, -245, 1.43, 0.05],
    [32560, -1, -263, 1.6, -0.3],
  ])
    add('crown-broken', s, side * (153 * scale + 98), height, scale, angle);
  for (const z of [3330, 3410, 3490]) add('service-shelter', at(z), 0, -3, 1);
  for (let i = 0; i < 27; i++) {
    const z = 270 + i * 317,
      side = i % 3 === 0 ? -1 : 1;
    add(
      'fractured-cassette',
      at(z),
      side * (102 + (i % 3) * 19),
      -84 - (i % 4) * 11,
      [0.8 + (i % 4) * 0.16, 0.6 + (i % 3) * 0.12, 1],
      i * 0.71,
    );
  }
  // Eight coherent near masses leave real openings instead of a uniform retaining wall.
  for (const [asset, z, lateral, height, scale, yaw] of [
    ['geology-eroded-bluff', 410, 270, -68, [0.82, 1.04, 0.72], 0.03],
    ['geology-bedded-ridge', 1040, 370, -120, [1.0, 1.03, 0.68], -0.035],
    ['geology-bedded-ridge', 2820, 410, -30, [1.05, 1.05, 0.73], 0.025],
    ['geology-eroded-bluff', 3490, 315, -52, [0.9, 1.12, 0.8], -0.035],
    ['geology-bedded-ridge', 4060, 620, -100, [1.0, 1.05, 0.66], 0.06],
    ['geology-eroded-bluff', 5960, 410, -30, [1.03, 1.03, 0.9], -0.04],
  ])
    add(asset, at(z), lateral, height, scale, yaw);
  // Folded roads occupy a whole district footprint. These opposite walls sit
  // outside that footprint rather than being offset from just one branch.
  if (track.variations?.length) {
    const bounds = new T.Box3();
    for (const section of track.variations) bounds.union(section.bounds);
    const crossingZ =
      track.crossings?.[0]?.lowerPoint.z ?? bounds.getCenter(new T.Vector3()).z;
    for (const [asset, source, x, z, height, scale, direction] of [
      [
        'geology-bedded-ridge',
        7130,
        bounds.max.x + 580,
        crossingZ + 190,
        -150,
        [1.05, 1.12, 0.9],
        0,
      ],
      [
        'geology-eroded-bluff',
        8160,
        bounds.min.x - 610,
        crossingZ + 40,
        -105,
        [1, 0.98, 0.88],
        Math.PI,
      ],
    ]) {
      const frame = groundFrame(track, at(source));
      add(
        asset,
        at(source),
        0,
        height,
        scale,
        direction - Math.atan2(frame.tangent.x, frame.tangent.z),
        z,
        x,
      );
    }
  }
  // Tube bends share a canyon wall in world space. Following an individual
  // bend's right vector swings a kilometre-long ridge across the next exit.
  for (const section of track.inversions ?? []) {
    let tubeWallX = null;
    if (section.kind === 'tube') {
      const bounds = new T.Box3();
      for (let s = section.start - 100; s <= section.end + 100; s += 8)
        bounds.expandByPoint(track.sample(s).position);
      const boreEnvelope = Math.max(
        track.width / 2,
        ...track.tubes.map((tube) => tube.radius * 2),
      );
      tubeWallX = bounds.max.x + boreEnvelope + 650;
    }
    for (const t of [0.35, 0.78]) {
      const s = T.MathUtils.lerp(section.start, section.end, t);
      if (tubeWallX !== null) {
        const frame = groundFrame(track, s);
        add(
          'geology-bedded-ridge',
          s,
          0,
          -135,
          [1.1, 0.95, 0.78],
          0.025 - Math.atan2(frame.tangent.x, frame.tangent.z),
          frame.position.z,
          tubeWallX,
        );
      } else {
        add('geology-bedded-ridge', s, 650, -135, [1.1, 0.95, 0.78], 0.025);
      }
      if (section.kind === 'inversion')
        add('geology-eroded-bluff', s, -820, -210, [0.82, 0.84, 0.77], Math.PI);
    }
  }
  // Lower opposing spurs and broad far ranges form three depth bands.
  for (const [z, lateral, y, scale] of [
    [700, -1100, -440, 1.2],
    [3010, -1450, -470, 1.4],
    [5790, -1600, -450, 1.2],
    [7710, -1500, -470, 1.1],
  ])
    add(
      'geology-eroded-bluff',
      at(z),
      lateral,
      y,
      [scale, 0.82, 1.25],
      Math.PI,
    );
  // Far limestone buttresses flank the entire mountain. Drop their cut
  // skirts into bedrock instead of shearing the terminal skyline over the lake.
  for (const [source, x, z, yaw, sx, sy, sz] of [
    [520, 3280, 1100, -0.18, 1.52, 1.09, 1.13],
    [2380, 3400, 5370, 0.13, 1.23, 0.91, 1.29],
    [4950, 4430, 10410, -0.24, 1.63, 1.3, 1.09],
    [7590, 7490, 16600, -0.18, 1.85, 1.1, 1.45],
    [1100, -3930, 1950, 3.15, 1.8, 1.04, 1.4],
    [3600, -5010, 8440, 3.4, 1.65, 1.46, 1.2],
    [5780, -4150, 14300, 2.95, 1.57, 1.17, 1.35],
    [8620, -3580, 18670, 3.2, 1.55, 1.35, 1.12],
    [10900, 6260, 21800, -0.14, 1.5, 1.03, 1.17],
  ]) {
    const s = at(source),
      frame = groundFrame(track, s);
    const root = shatterlineGroundHeight(track, x, z);
    add(
      'geology-distant-range',
      s,
      0,
      root - frame.position.y - 470,
      [sx, sy, sz],
      yaw - Math.atan2(frame.tangent.x, frame.tangent.z),
      z,
      x,
    );
  }
  // One primary receiving mass, offset to driver-left, commands the installation;
  // secondary halls, pump yards and lower command blocks form unequal wings.
  add('receiver-primary', at(10250), 285, 20, [1.15, 1.1, 1.12]);
  add('receiver-process-hall', at(9910), -235, -24, [1.1, 1.05, 1.1]);
  add('receiver-process-hall', at(10330), -325, -24, [0.86, 0.75, 0.87]);
  add('receiver-condenser', at(9810), 245, -28, [1.1, 1.1, 1.1]);
  add('receiver-condenser', at(10600), 205, -26, [1.0, 1.15, 1.0]);
  add('receiver-condenser', at(10480), -172, -28, [0.9, 0.9, 0.9]);
  add('receiver-command', at(10770), -240, -45, [1.25, 1.05, 1.0]);
  for (const [z, side, scale] of [
    [9690, -1, 0.68],
    [9950, 1, 0.78],
    [10590, -1, 0.56],
  ])
    add('receiving-tower', at(z), side * 118, -34, scale);
  return placements;
}

export function createShatterlineSceneryTriangles(track) {
  const triangles = [],
    placements = shatterlinePlacements(track);
  for (const p of placements) {
    const local = collisionKit[p.asset];
    if (!local?.length) continue;
    for (const points of local)
      triangles.push({
        points: points.map((v) =>
          new T.Vector3(...v).applyMatrix4(p.matrix).toArray(),
        ),
        id: p.id,
        kind: 'structure',
      });
  }
  const cradle = createShatterlineCradleGeometry(track, placements),
    points = cradle.attributes.position,
    indices = cradle.index?.array ?? [];
  for (let i = 0; i < indices.length; i += 3)
    triangles.push({
      id: `shatterline-load-cradle-${Math.floor((points.getZ(indices[i]) + points.getZ(indices[i + 1]) + points.getZ(indices[i + 2])) / 720)}`,
      kind: 'structure',
      points: [indices[i], indices[i + 1], indices[i + 2]].map((n) => [
        points.getX(n),
        points.getY(n),
        points.getZ(n),
      ]),
    });
  cradle.dispose();
  for (const list of [
    createReceivingCampusTriangles(track, placements),
    createShatterlineDescentTriangles(track),
  ])
    for (const triangle of list) triangles.push(triangle);
  return triangles;
}
