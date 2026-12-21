import * as T from 'three';
import {
  createRouteClearance,
  groundFrame,
} from '../../../environment/placement.js';
import { crossingFrame } from './crossing-frame.js';
import { createCisterns } from './cisterns.js';

// Entire courts turn together, from the water at roof level down to the
// tapering strata. All placement offsets are in metres from a launch or quay.
export function buildRoofDistricts({
  track,
  group,
  stoneTexture,
  place,
  water,
}) {
  const roof = createCisterns({ track, water, place, stoneTexture });
  group.add(roof.group);
  const { court, foam } = roof;
  const rose = crossingFrame(track, 0);
  const choir = crossingFrame(track, 1);
  const fixed = (name, p, scale = 1, yaw = 0) =>
    place(name, 0, { position: p.toArray(), scale, yaw });
  const vector = (x, y, z) => new T.Vector3(x, y, z);
  // The first two turns run over successively lower lakes. The bronze rim
  // opens down the race axis so the first spill gives way to empty sky.
  court(
    vector(-180, -18, 30),
    409,
    0,
    0,
    [
      [0, 0.5, 104],
      [0.81, 0.44, 430],
      [-0.58, 0.36, 112],
      [-1.12, 0.38, 415],
    ],
    57,
  );
  fixed('island-grand', vector(-180, -89, 30), [3.7, 1.62, 3.8]);
  // Paired reservoirs stand inside the first lake. The pilot drives
  // between two unequal silver discharges before seeing the roof edge.
  for (const [x, y, z, yaw, scale] of [
    [94, 66, 244, -2.85, 0.77],
    [-98, 97, 205, 2.98, 0.96],
  ]) {
    const origin = vector(x, y, z);
    const out = vector(Math.sin(yaw), 0, Math.cos(yaw));
    fixed('aqueduct-source', origin, scale, yaw);
    fixed('waterfall', origin, [scale, (y + 19) / 319, 0.75], yaw);
    const impact = origin.clone().addScaledVector(out, 14);
    impact.y = -18;
    foam(impact, yaw, scale * 72);
  }
  // The dropped shelf sits directly under the broad roof's overflow.
  foam(vector(-411, -102, 391), -0.58, 138);
  // A second scalloped reservoir feeds the same stepped catchment. Its
  // broad silver sheet faces the first descending turn across the rim.
  court(
    vector(-490, 44, 946),
    133,
    0,
    Math.PI,
    [
      [-0.58, 0.77, 187],
      [0.13, 0.64, 187],
      [1.25, 0.4, 176],
    ],
    78,
  );
  fixed('island-grand', vector(-490, -40, 946), [1.12, 0.66, 1.14]);
  fixed('chapel', vector(-490, 57, 990), 0.78);
  foam(vector(-490, -102, 795), Math.PI, 137);
  court(vector(-522, -102, 685), 359, 12, 0, [
    [0, 0.36, 460],
    [1.87, 0.35, 470],
    [-1.6, 0.46, 480],
  ]);
  fixed('island-grand', vector(-522, -164, 685), [3.1, 1.36, 3.4], 0.42);
  // The outer wings stay out of the racing gap. Pass through the surviving
  // tracery while the rib vault beyond it follows the outside of the bend.
  const facade = fixed(
    'cathedral-facade',
    rose.point(0, -16, 130),
    1,
    rose.yaw,
  );
  // Tie both shoulders of the rose to the gable with recessed spandrels.
  const bronze = new T.MeshStandardMaterial({
    color: '#947245',
    roughness: 0.47,
    metalness: 0.7,
  });
  const rail = new T.Mesh(new T.BoxGeometry(162, 7, 18), bronze);
  rail.position.set(0, 84, 0);
  facade.add(rail);
  const inlay = new T.BoxGeometry(3, 1, 6);
  const joints = new T.InstancedMesh(inlay, bronze, 22);
  for (let i = 0; i < 22; i++) {
    const x = ((i % 11) + 1) * 6 * (i < 11 ? 1 : -1);
    const y = 8 + Math.sqrt(72 ** 2 - x * x);
    joints.setMatrixAt(
      i,
      new T.Matrix4().makeScale(1, 84 - y, 1).setPosition(x, (84 + y) / 2, -4),
    );
  }
  facade.add(joints);
  for (let s = 2465; s <= 3505; s += 115) {
    const bank = Math.abs(track.sample(s).bank);
    place('nave-bay', s, {
      height: -4 - 18 * Math.sin(bank),
      scale: [1.38, 1.42, 1.78],
    });
  }
  for (let s = 2580; s < 3530; s += 260)
    place('island-terrace', s, { height: -82, scale: [1.28, 0.98, 2.2] });
  // Cathedral and detached choir rise above the dark nave.
  place('chapel', 7945, { height: 0, scale: [1.3, 1.15, 1.95] });
  for (const s of [7778, 7863, 8040, 8125])
    place('nave-bay', s, { scale: [1.5, s <= 7863 ? 2.03 : 1.42, 1.28] });
  fixed(
    'island-grand',
    choir.point(0, -207, 790),
    [1.8, 0.63, 1.95],
    choir.yaw,
  );
  // Petal cisterns stepped along the height of a central stone needle.
  const root = new T.Vector3(...track.landmarks.cloudspire.position);
  root.y = -280;
  fixed('island-grand', root.clone().add(vector(0, -79, 0)), [1.7, 1.6, 2.1]);
  court(root, 235, 12, 0, [
    [0, 0.37, 355],
    [1.8, 0.3, 338],
    [-1.85, 0.28, 350],
  ]);
  fixed('cloudspire-needle', root, [1.8, 2.43, 1.8]);
  for (const [y, r, yaw, height] of [
    [-99, 150, -2.36, 184],
    [89, 126, -0.92, 190],
    [272, 94, 0.12, 185],
  ]) {
    const p = root.clone();
    p.y = y;
    court(
      p,
      r,
      0,
      yaw,
      [
        [0, 0.53, height],
        [Math.PI, 0.47, height],
      ],
      33,
    );
    foam(
      p
        .clone()
        .add(
          vector(
            Math.sin(yaw + 1.3) * r * 0.75,
            0,
            Math.cos(yaw + 1.3) * r * 0.75,
          ),
        ),
      yaw,
      50,
    );
  }
  // The outer rim of the climbing banks looks outwards from the
  // needle. Each rise crests alongside a smaller cistern feeding the next.
  for (const [s, x, rise, drop, radius, side] of [
    [5000, -183, 172, 195, 93, -0.63],
    [5480, 133, 132, 142, 75, 0.35],
    [5660, -187, 204, 210, 88, -0.71],
    [6090, 164, 156, 175, 94, 0.55],
    [6430, -185, 167, 180, 89, -0.61],
  ]) {
    const f = groundFrame(track, s);
    const yaw = Math.atan2(f.tangent.x, f.tangent.z) + Math.PI + side;
    const discharge = vector(Math.sin(yaw), 0, Math.cos(yaw));
    const at = f.position.clone().addScaledVector(f.right, x);
    const source = at
      .clone()
      .addScaledVector(f.up, rise)
      .addScaledVector(discharge, -radius * 0.71);
    const basin = at.clone().addScaledVector(f.up, rise - drop);
    const breadth = radius * 0.85;
    court(source, radius * 0.71, 0, yaw, [[0, 1.18, drop * 1.31]], 50);
    roof.pedestal(source, drop, radius * 0.36);
    court(basin, radius, 0, yaw, [[0, 0.62, 397]], 54);
    fixed(
      'island-terrace',
      basin.clone().addScaledVector(f.up, -60),
      [radius * 0.011, 0.95, radius * 0.015],
      yaw,
    );
    fixed(
      'aqueduct-source',
      at.clone().addScaledVector(f.up, rise),
      [breadth / 68, drop / 148, 0.92],
      yaw,
    );
    fixed(
      'falling-tower',
      source.clone().addScaledVector(discharge, -18),
      0.56,
      yaw,
    );
    foam(basin.clone().addScaledVector(discharge, 17), yaw, breadth);
  }
  // The route exits the spiral into the actual gap between halo fragments.
  place('broken-halo', 8740, { height: 20, scale: 1.36 });
  // Half the old cloister survives on the uphill return, visibly seated
  // on a shard with its roof canal pouring into a small bronze-lined court.
  const quay = groundFrame(track, 9230);
  const outfall = quay.position.clone().addScaledVector(quay.right, -195);
  const angle = Math.atan2(quay.tangent.x, quay.tangent.z) + Math.PI - 0.68;
  const jet = vector(Math.sin(angle), 0, Math.cos(angle));
  const quayTop = outfall.clone().addScaledVector(quay.up, 76);
  const quayFoot = outfall.clone().addScaledVector(quay.up, -58);
  fixed('aqueduct-source', quayTop, 1, angle);
  fixed('waterfall', quayTop, [1, 0.47, 1], angle);
  court(quayFoot, 87, 0, angle, [[0, 0.71, 450]], 50);
  fixed(
    'island-terrace',
    quayFoot.clone().addScaledVector(quay.up, -63),
    [1.1, 0.83, 1.2],
    angle,
  );
  foam(quayFoot.clone().addScaledVector(jet, 14), angle, 69);
  const clearance = createRouteClearance(track, {
    sidePadding: 22,
    localVertical: [-35, 66],
  });
  const blocks = [
    [140, 1, 0.82, -11, 'abbey-quarter'],
    [510, 1, 0.68, -31, 'falling-tower'],
    [760, -1, 0.83, -47, 'abbey-quarter'],
    [1010, 1, 0.68, -21, 'falling-tower'],
    [1150, -1, 0.71, -61, 'abbey-quarter'],
    [1480, 1, 0.69, -85, 'chapel'],
    [1600, -1, 0.57, -28, 'falling-tower'],
    [1920, 1, 0.61, -80, 'abbey-quarter'],
    [2300, 1, 0.95, -22, 'abbey-quarter'],
    [2850, -1, 0.83, -49, 'abbey-quarter'],
    [3600, 1, 0.84, -36, 'falling-tower'],
    [3780, 1, 0.63, -48, 'abbey-quarter'],
    [3980, -1, 1.13, 8, 'abbey-quarter'],
    [4180, 1, 0.77, -42, 'chapel'],
    [4410, -1, 1.03, -51, 'falling-tower'],
    [4680, 1, 0.75, -65, 'abbey-quarter'],
    [4890, -1, 0.68, 18, 'chapel'],
    [5270, 1, 0.67, -50, 'abbey-quarter'],
    [5520, -1, 1.04, -128, 'falling-tower'],
    [5760, -1, 0.82, -40, 'abbey-quarter'],
    [6110, 1, 0.72, -65, 'falling-tower'],
    [6360, -1, 0.65, -34, 'chapel'],
    [6720, 1, 0.83, -46, 'abbey-quarter'],
    [6960, -1, 0.66, -33, 'falling-tower'],
    [7210, 1, 0.57, -35, 'abbey-quarter'],
    [8030, -1, 1, -57, 'abbey-quarter'],
    [8280, 1, 0.84, -31, 'chapel'],
    [8560, -1, 0.57, -67, 'falling-tower'],
    [8850, 1, 0.75, -37, 'abbey-quarter'],
    [9220, 1, 0.56, -56, 'falling-tower'],
    [9470, -1, 0.87, -28, 'abbey-quarter'],
    [9640, 1, 0.57, -35, 'chapel'],
    [9900, -1, 0.81, -35, 'falling-tower'],
    [10150, 1, 0.61, -38, 'abbey-quarter'],
    [10400, -1, 0.93, -50, 'abbey-quarter'],
  ];
  for (const [s, side, scale, height, kind] of blocks) {
    const frame = track.sample(s);
    const horizontal = new T.Vector3(
      frame.tangent.z,
      0,
      -frame.tangent.x,
    ).normalize();
    for (const offset of [74, 133, 245]) {
      const p = frame.position
        .clone()
        .addScaledVector(horizontal, (offset + 135 * scale) * side);
      p.y += height;
      const yaw = Math.atan2(frame.tangent.x, frame.tangent.z) + 0.35 * side;
      const island = kind === 'falling-tower' ? 'island-shard' : 'island-grand';
      const width = (island === 'island-shard' ? 156 : 332) * scale;
      if (
        !clearance.clears(
          p.x,
          p.z,
          width,
          width,
          p.y + 270 * scale,
          yaw,
          p.y - 240 * scale,
        )
      )
        continue;
      fixed(island, p, scale, yaw);
      const q = p.clone();
      if (kind === 'chapel') q.y += 26 * scale;
      fixed(kind, q, scale, yaw);
      if (kind !== 'falling-tower') {
        const lip = p.clone().addScaledVector(horizontal, -side * 103 * scale);
        fixed('aqueduct-source', lip, scale * 0.59, yaw - (side * Math.PI) / 2);
        fixed(
          'waterfall',
          lip,
          [scale * 0.54, scale * 0.98, scale * 0.59],
          yaw - (side * Math.PI) / 2,
        );
      }
      break;
    }
  }
  for (const [x, y, z, scale, yaw] of [
    [-904, -52, 1530, 2.4, 0.8],
    [318, 94, 1150, 1.45, 1.2],
    [-2200, 176, 723, 2.14, 0.33],
    [-3350, -98, 1220, 2.75, 0.67],
    [-4280, 6, -335, 2.4, -0.45],
    [-3090, -81, -1360, 1.92, -0.7],
    [-2100, 135, -1810, 1.33, 0.3],
    [-625, 255, -1780, 2.03, -0.6],
    [556, -77, -875, 1.74, 0.25],
    [842, 58, 72, 1.65, 0.57],
    [-1380, -95, 988, 1.17, -0.16],
    [-1510, -44, -1603, 0.92, 0.51],
  ]) {
    const p = vector(x, y, z);
    fixed('abbey-quarter', p, scale, yaw);
    fixed('island-grand', p, [scale * 1.12, scale, scale * 1.15], yaw);
    const foot = p
      .clone()
      .addScaledVector(vector(Math.sin(yaw), 0, Math.cos(yaw)), scale * 105);
    fixed('aqueduct-source', foot, 0.81 * scale, yaw);
    fixed('waterfall', foot, [scale * 0.8, scale, scale * 0.6], yaw);
  }
  return roof;
}
