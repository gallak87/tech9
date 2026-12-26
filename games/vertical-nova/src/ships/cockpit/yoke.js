import * as T from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { assembly } from './pilot-geometry.js';

// Back of the exported casting, and the machined land on each spoke, in
// millimetres from Yoke. The palm and all the controls stay on the GLB.
const castings = {
  shrike: {
    boss: 26,
    depth: 23,
    web: [
      [48, 11],
      [62, 13],
      [116, 40],
      [112, 23],
      [65, 2],
      [48, -4],
    ],
  },
  kestrel: {
    boss: 25.5,
    depth: 18,
    web: [
      [62, 14],
      [81, 23],
      [117, 66],
      [106, 27],
      [85, 11],
      [62, 1],
    ],
  },
  needle: {
    boss: 36,
    depth: 31,
    paddle: [159.55, 45.4, 46.41, 0.171, -0.294],
    web: [
      [49, 11],
      [69, 12],
      [105, 39],
      [100, 9],
      [64, -11],
      [49, -11],
    ],
  },
  bastion: {
    boss: 34.3,
    depth: 26.5,
    paddle: [124.3, 17.25, 46.5, 0.07, -0.154],
    web: [
      [58, 5],
      [67, 15],
      [85, 22],
      [82, -13],
      [58, -13],
    ],
  },
};

export function dressYoke(yoke, id, life, trim) {
  const { boss, depth, web, paddle } = castings[id];
  const column = new T.Group();
  column.name = 'Steering column';
  // Work in millimetres with +Z pointing out of the wheel towards the dash.
  column.rotation.y = Math.PI;
  column.scale.setScalar(0.001);
  yoke.add(column);
  const { add, finish } = assembly(column, life);
  // Borrow the microfinish maps from the same yoke. The cockpit loader
  // owns these, including the 35 mm repeat on the composite.
  const coat = (color, roughness, metalness, name) =>
    life.own(
      new T.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        map: name
          ? yoke.getObjectByName('Steering_' + name).material.map
          : null,
      }),
    );
  const alloy = coat(0xffffff, 0.28, 0.89, 'Alloy');
  const steel = coat(0xe1e1e1, 0.34, 0.74, 'Steel');
  const carbon = coat(0xffffff, 0.4, 0.38, 'Carbon');
  const seal = coat(0x101114, 0.65, 0.15);
  const paint = coat(trim, 0.33, 0.53);

  // Turn the shoulder, bevel and recess together. Centre the release
  // flange on the wheel, then slope the boot down into the instrument pod.
  function turn(material, profile, offset = 0, slope = 0) {
    const part = new T.LatheGeometry(
      profile.map(([z, r]) => new T.Vector2(r, z)),
      48,
    );
    const { uv } = part.attributes;
    const repeat = material === alloy ? 79 : 58;
    const turns = Math.ceil((2 * Math.PI * profile[0][1]) / repeat);
    for (let i = 0; i < uv.count; i++) {
      const [z, r] = profile[Math.round(uv.getY(i) * (profile.length - 1))];
      uv.setXY(i, uv.getX(i) * turns, (z - r) / repeat);
    }
    part.rotateX(Math.PI / 2 + slope).translate(0, 0, boss + offset);
    add(part, material);
  }
  turn(steel, [
    [-15, 39],
    [-3, 43],
    [-2, 44],
    [4, 44],
    [6, 42],
    [6, 29],
  ]);
  turn(alloy, [
    [0, 44.2],
    [1.3, 44.2],
    [1.8, 44],
  ]);
  turn(seal, [
    [5, 30],
    [9, 30],
    [10, 28],
    [10, 24],
  ]);
  turn(alloy, [
    [8, 25],
    [14, 25],
    [15, 27],
    [19, 27],
    [20, 25],
    [20, 21],
  ]);
  turn(paint, [
    [10, 25.3],
    [14, 25.3],
  ]);
  turn(steel, [
    [18, 22],
    [29, 21],
    [34, 19],
    [40, 13],
    [42, 7],
    [42, 0],
  ]);
  const tilt = 0.85;
  turn(
    alloy,
    [
      [-3, 16],
      [28, 16],
    ],
    26,
    tilt,
  );
  turn(
    steel,
    [
      [20, 16],
      [21, 24],
      [23, 27],
      [52, 28],
      [73, 38],
      [90, 38],
    ],
    26,
    tilt,
  );
  turn(
    paint,
    [
      [28, 27.8],
      [32, 27.8],
    ],
    26,
    tilt,
  );
  turn(
    alloy,
    [
      [34, 27.9],
      [36, 27.9],
    ],
    26,
    tilt,
  );
  const folds = [[70, 34]];
  for (let i = 0; i < 5; ++i) {
    const z = i * 15 + 76;
    folds.push([z, 37 + i], [z + 5, 44 + i], [z + 10, 44 + i]);
  }
  turn(seal, [...folds, [152, 41], [155, 49], [225, 50], [225, 0]], 26, tilt);

  function fastener(x, y, z, local) {
    const cap = (r, h, d, sides, mat) => {
      const disc = new T.CylinderGeometry(r, r + 0.4, h, sides)
        .rotateX(Math.PI / 2)
        .translate(x, y, z + d);
      if (local) disc.applyMatrix4(local);
      add(disc, mat);
    };
    cap(4.4, 1, 0.4, 14, seal);
    cap(3.6, 1.5, 1.1, 14, alloy);
    cap(1.65, 0.3, 1.95, 6, seal);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    fastener(36 * Math.cos(a), 36 * Math.sin(a), boss + 6);
  }
  function insert(contour, local) {
    const shape = new T.Shape(contour.map(([x, y]) => new T.Vector2(x, y)));
    const plate = new T.ExtrudeGeometry(shape, {
      depth: 2.4,
      bevelSize: 1.3,
      bevelThickness: 1.4,
      bevelSegments: 3,
    });
    const { uv } = plate.attributes;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, uv.getX(i) / 35, uv.getY(i) / 35);
    add(mergeVertices(plate).translate(0, 0, -1.5).applyMatrix4(local), carbon);
    plate.dispose();
  }
  for (const side of [-1, 1]) {
    const plate = new T.Matrix4().makeTranslation(0, 0, depth);
    insert(
      web.map(([x, y]) => [side * x, y]),
      plate,
    );
    fastener(
      side * (web[0][0] + 7),
      (web[0][1] + web.at(-1)[1]) / 2,
      2.4,
      plate,
    );

    // These two exports have broad bare alloy paddles. Match the raked
    // socket from the cabin builder and seat the pad against its back face.
    if (paddle) {
      const [x, y, z, yaw, roll] = paddle;
      const local = new T.Matrix4().makeRotationFromEuler(
        new T.Euler(0, side * yaw, side * roll, 'YZX'),
      );
      local.setPosition(side * x, y, z);
      if (id === 'bastion') local.scale(new T.Vector3(0.84, 0.86, 1));
      insert(
        [
          [-19, 34],
          [-10, 44],
          [10, 44],
          [19, 34],
          [19, -34],
          [10, -44],
          [-10, -44],
          [-19, -34],
        ],
        local,
      );
      for (const offset of [-34, 34]) fastener(0, offset, 2.4, local);
    }
  }
  finish();
}
