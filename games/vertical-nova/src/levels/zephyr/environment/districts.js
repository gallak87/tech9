import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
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
  // One draw for the stepped bronze plinths, ribs and skyline finial.
  const trim = [];
  const course = (center, r, base, top, h, sides = 12) =>
    trim.push(
      new T.CylinderGeometry(top, base, h, sides).translate(
        center.x,
        center.y + r,
        center.z,
      ),
    );
  // The first two turns run over successively lower lakes. The bronze rim
  // opens down the race axis so the first spill gives way to empty sky.
  court(
    vector(-180, -18, 30),
    409,
    0,
    0,
    [
      [0, 0.5, 302],
      [0.81, 0.44, 430],
      [-0.58, 0.36, 312],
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
  // An exposed cistern arcs around the first diving turn. Its twin sheets
  // continue to the lake under the steepest section, 250 m below the grid.
  function spillCourt(center, radius, yaw, basin, width, scale = 0.65) {
    const drop = center.y - basin;
    const out = vector(Math.sin(yaw), 0, Math.cos(yaw));
    const lip = center.clone().addScaledVector(out, radius);
    court(center, radius, 0, yaw, [[0, width / radius, drop * 1.32]], 58);
    fixed(
      'island-grand',
      center.clone().add(vector(0, -69, 0)),
      [radius / 151, Math.min(0.86, drop / 260), radius / 138],
      yaw,
    );
    const plinth = center.clone().addScaledVector(out, -radius * 0.17);
    course(plinth, 1, 79 * scale, 75 * scale, 4, 16);
    course(plinth, 3.5, 73 * scale, 70 * scale, 2.5, 16);
    fixed('chapel', plinth.add(vector(0, 4.6, 0)), scale, yaw);
    lip.y = basin;
    foam(lip.addScaledVector(out, 13), yaw, width);
  }
  foam(vector(-411, -250, 391), -0.58, 138);
  spillCourt(vector(-293, 32, 843), 98, -2.45, -250, 97);
  spillCourt(vector(-690, -26, 508), 101, 1.1, -250, 105);
  court(
    vector(-483, -250, 653),
    331,
    12,
    0,
    [
      [0, 0.36, 460],
      [1.87, 0.35, 470],
      [-1.6, 0.46, 480],
    ],
    44,
    16,
  );
  fixed('island-grand', vector(-483, -311, 653), [2.7, 1.36, 3], 0.42);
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
  for (let s = 2465; s <= 3270; s += 115) {
    const bank = Math.abs(track.sample(s).bank);
    place('nave-bay', s, {
      height: -4 - 13 * Math.sin(bank),
      scale: [1.38, s < 3000 ? 1.42 : 1.62, s < 3000 ? 1.78 : 1.36],
    });
  }
  for (let s = 2580; s < 3300; s += 260)
    place('island-terrace', s, { height: -82, scale: [1.28, 0.98, 2.2] });
  // When the pilot rolls onto the underside, the bronze petals of this
  // world-level pool become the ceiling. The second flight's catch bowl
  // overflows at its northern edge, visibly feeding the lower rosette.
  const mirror = vector(-1955, 139, -481);
  court(
    mirror,
    193,
    12,
    0,
    [
      [0.24, 0.48, 510],
      [-1.89, 0.41, 470],
    ],
    38,
    10,
  );
  fixed('island-terrace', vector(-1955, 84, -481), [1.54, 0.76, 1.94]);
  foam(vector(-1949, 139, -352), choir.yaw + 2.72, 48);
  spillCourt(vector(-2077, 294, -673), 93, 0.33, 139, 85, 0.6);
  spillCourt(vector(-2058, 253, -278), 89, -3.05, 139, 80, 0.56);
  // The next bank pitches into the empty space between two spill towers.
  // Their 430 m pours lead the eye to the darker lake at the pull-out.
  const trough = vector(-2400, -412, -542);
  court(
    trough,
    312,
    12,
    0,
    [
      [1.3, 0.47, 380],
      [-1.7, 0.4, 350],
    ],
    53,
    14,
  );
  fixed('island-grand', vector(-2400, -481, -542), [2.54, 1.33, 2.76], -0.2);
  spillCourt(vector(-2370, 56, -795), 100, 0.1, -412, 95, 0.68);
  spillCourt(vector(-2453, -78, -319), 86, 3.1, -412, 87, 0.58);
  // The far side of this ledge sits above the rose skyline. Its saddle
  // ends well before the launch gap, entirely under the supported road.
  place('island-terrace', 7110, { height: -43, scale: [0.83, 1.05, 0.7] });
  const saddle = groundFrame(track, 7110).position;
  course(saddle, -21, 30, 17, 31);
  course(saddle, -8, 21, 22, 4);
  course(saddle, -5, 18, 18, 7);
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
  root.y = -425;
  fixed('island-grand', root.clone().add(vector(0, -79, 0)), [1.7, 1.6, 2.1]);
  court(root, 192, 12, 0, [
    [0, 0.37, 355],
    [1.8, 0.3, 338],
    [-1.85, 0.28, 350],
  ]);
  fixed('cloudspire-needle', root, [1.52, 3.28, 1.52]);
  // Seat the needle's copper point continuously against the stone spire,
  // including the final narrow span visible above the exit of the Petals.
  const crown = root.clone().add(vector(1.8, 0, 0));
  course(crown, 316 * 3.28, 5.8, 1.4, 40 * 3.28, 8);
  course(crown, 320 * 3.28, 4, 3, 4, 8);
  course(crown, 329 * 3.28, 2.8, 2.2, 6, 8);
  for (const [y, r, yaw, height] of [
    [-181, 147, -2.36, 294],
    [78, 126, -0.92, 292],
    [341, 94, 0.12, 296],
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
  // At the four blind crests the high bells on the next rim appear
  // above the skyline before the deck turns back into view.
  for (const [s, x, y, scale] of [
    [5750, -114, 12, 0.88],
    [6500, -116, 17, 1.02],
    [6830, 120, -42, 0.78],
    [9510, 120, -40, 0.94],
  ]) {
    const f = groundFrame(track, s);
    const p = f.position.addScaledVector(f.right, x).addScaledVector(f.up, y);
    const yaw = Math.atan2(f.tangent.x, f.tangent.z);
    fixed('island-shard', p, scale, yaw);
    fixed('falling-tower', p, scale, yaw);
  }
  // The route exits the spiral into the actual gap between halo fragments.
  // Tip the ring toward the approach so the top clears the skyline
  // while the plunging deck threads through its open centre.
  const halo = place('broken-halo', track.landmarks.halo.s, {
    height: 28,
    scale: 1.1,
    yaw: 0.24,
  });
  halo.rotation.order = 'YXZ';
  halo.rotation.x = 0.48;
  halo.rotation.z = -0.31;
  // Two descents on the way home run over lamps reflected in lower
  // reservoirs. The second sheet points back toward the starting quay.
  for (const [x, y, z, r] of [
    [-914, -116, -1050, 229],
    [-142, -198, -703, 223],
  ]) {
    court(
      vector(x, y, z),
      r,
      10,
      0.38,
      [
        [0.5, 0.51, 378],
        [-2.35, 0.42, 425],
      ],
      40,
      14,
    );
    fixed('island-grand', vector(x, y - 59, z), [1.84, 1.18, 1.95], 0.38);
  }
  spillCourt(vector(-964, 148, -1324), 104, 0.16, -116, 99);
  spillCourt(vector(-77, 32, -957), 101, -0.25, -198, 105);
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
    [-2210, -36, 1200, 1.57, 0.33],
    [-3350, -98, 1220, 2.75, 0.67],
    [-4280, 6, -335, 2.4, -0.45],
    [-3090, -81, -1360, 1.92, -0.7],
    [-2100, 135, -1810, 1.33, 0.3],
    [-625, -150, -1780, 1.54, -0.6],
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
  const fittings = new T.Mesh(mergeGeometries(trim), bronze);
  fittings.name = 'Zephyr / bronze sanctuary foundations';
  fittings.receiveShadow = true;
  group.add(fittings);
  trim.forEach((g) => g.dispose());
  return roof;
}
