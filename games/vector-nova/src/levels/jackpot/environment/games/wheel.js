import * as T from 'three';
import {
  brass,
  black,
  bronze,
  dish,
  emerald,
  gold,
  ivory,
  marquee,
  red,
  turn,
  workshop,
} from './workshop.js';
import {
  ballRadius,
  orbit,
  pockets as sectors,
  rails,
  roulettePose,
} from '../../roulette.js';

const step = turn / sectors;

// In plan this is a 228 m drum set into the edge of the boulevard. The
// stationary arcade hides the seam with the rotating, canted pocket deck.
function containment() {
  const { fit, cut, assemble } = workshop();
  cut(
    black,
    [
      [0, -17],
      [112, -17],
      [113, -16.5],
      [113, -3.5],
      [111, -3],
      [104, -3],
      [102, -11],
      [0, -11],
    ],
    256,
  );
  cut(
    red,
    [
      [113, -14],
      [113.4, -13.8],
      [113.4, -4.6],
      [113, -4.25],
    ],
    256,
  );
  cut(
    bronze,
    [
      [113, -16.8],
      [113.9, -16.3],
      [113.9, -14.3],
      [112.7, -13.6],
    ],
    256,
  );
  for (let i = 0; i < 96; i++) {
    fit(brass, new T.BoxGeometry(0.78, 10, 1.1))
      .translate(0, -9, 113.39)
      .rotateY((turn * i) / 96);
  }
  cut(
    brass,
    [
      [112, -4.9],
      [113.7, -4.4],
      [113.85, -3.6],
      [113.2, -3.1],
    ],
    288,
  );
  cut(
    red,
    [
      [112, -3.9],
      [113.75, -3.2],
      [114, -2.75],
      [114, -0.85],
      [113.88, -0.45],
      [113.35, -0.07],
      [112.85, 0],
      [109.2, 0],
      [108.3, -0.24],
      [108.1, -0.96],
      [108.1, -2.75],
      [109.3, -3.5],
    ],
    384,
  );
  cut(
    brass,
    [
      [113.93, -1.74],
      [114.07, -1.55],
      [114.07, -1.29],
      [113.96, -1.18],
    ],
    384,
  );
  cut(
    gold,
    [
      [113.64, -0.39],
      [113.5, -0.07],
      [113.31, 0.04],
      [113.1, -0.03],
    ],
    384,
  );
  cut(
    black,
    [
      [112.37, -0.02],
      [112.21, 0.06],
      [110.23, 0.06],
      [110.13, -0.04],
    ],
    384,
  );
  cut(
    gold,
    [
      [110.14, -0.09],
      [110.02, 0.1],
      [109.77, 0.11],
      [109.5, -0.02],
    ],
    384,
  );
  cut(
    brass,
    [
      [109, -0.34],
      [108.74, -0.08],
      [108.28, -0.21],
      [107.95, -0.62],
      [107.95, -1.18],
      [108.14, -1.46],
    ],
    384,
  );
  for (let i = 0; i < 256; i++) {
    const a = (i * turn) / 256,
      x = 111.23 * Math.sin(a),
      z = 111.23 * Math.cos(a);
    fit(brass, new T.CylinderGeometry(0.6, 0.72, 0.17, 8)).translate(
      x,
      0.13,
      z,
    );
    cut(
      marquee,
      [
        [0.54, 0.19],
        [0.51, 0.4],
        [0.34, 0.57],
        [0.01, 0.62],
      ],
      8,
    ).translate(x, 0, z);
  }
  return assemble('Jackpot / stationary chase lights and drum');
}

function pockets() {
  const { fit, cut, assemble } = workshop();
  for (let i = 0; i < sectors; i++) {
    const a = i * step;
    const color = i === 0 ? emerald : i % 2 === 1 ? red : black;
    // Roll the outer end of each pocket down into a recessed velvet bed.
    // Bronze returns on the lips keep the inset legible at a grazing angle.
    cut(
      color,
      [
        [107.86, -1.73],
        [106.4, -1.39],
        [105.3, -1.42],
        [88, -4.38],
        [86.9, -4.68],
        [86.1, -5.46],
        [85, -5.65],
        [80, -5.88],
        [78.5, -5.81],
        [77.76, -6.12],
      ],
      10,
      a,
      step,
    );
    cut(
      bronze,
      [
        [87.35, -4.74],
        [86.8, -4.43],
        [86.2, -4.67],
        [85.87, -5.6],
      ],
      10,
      a,
      step,
    );
    // Flush T-section dividers, with their toes seated in a continuous ring.
    fit(bronze, new T.BoxGeometry(0.76, 1.5, 29.22))
      .rotateX(-0.163)
      .translate(0, -3.82, 92.48)
      .rotateY(a);
    cut(
      gold,
      [
        [107.6, -1.24],
        [107.28, -0.89],
        [106.83, -0.77],
        [78.95, -5.41],
        [78.4, -5.69],
        [78, -5.99],
      ],
      2,
      a - 0.0052,
      0.0104,
    );
    fit(gold, new T.SphereGeometry(0.72, 10, 6))
      .scale(1, 0.59, 1)
      .translate(0, -5.51, 78.57)
      .rotateY(a);
    // A tapered kite is set into the rim of each pocket.
    fit(brass, new T.OctahedronGeometry(1))
      .scale(1.38, 0.18, 2.44)
      .rotateX(-0.166)
      .translate(0, -2.22, 100.48)
      .rotateY(a + step / 2);
  }
  cut(
    black,
    [
      [108, -3.51],
      [107.96, -1.6],
      [107.7, -1.44],
      [107.42, -1.4],
      [107.25, -1.69],
      [107.25, -2.5],
      [76, -7],
      [76, -9],
    ],
    sectors * 10,
  );
  cut(
    brass,
    [
      [107.79, -1.51],
      [107.81, -1.33],
      [107.51, -1.19],
      [107.1, -1.28],
      [106.9, -1.53],
    ],
    sectors * 10,
  );
  cut(
    brass,
    [
      [79.14, -6.23],
      [78.96, -5.64],
      [78.53, -5.47],
      [77.8, -5.6],
      [77.27, -6.21],
    ],
    sectors * 10,
  );
  cut(
    dish,
    [
      [77.94, -6.06],
      [76.3, -6.15],
      [64.4, -6.15],
      [62, -6.08],
      [60, -5.93],
      [39, -3.06],
      [23, -2.26],
      [16, -2.05],
    ],
    288,
  );
  cut(
    brass,
    [
      [65.83, -6.21],
      [65.41, -5.9],
      [64.63, -5.88],
      [64.21, -6.21],
    ],
    288,
  );
  cut(
    gold,
    [
      [61.6, -6.1],
      [61.41, -5.88],
      [61.03, -5.87],
      [60.88, -6.04],
    ],
    288,
  );
  cut(
    brass,
    [
      [47.42, -4.39],
      [47.07, -4.02],
      [46.58, -3.99],
      [46.28, -4.31],
    ],
    256,
  );
  cut(
    gold,
    [
      [45.44, -4.03],
      [45.2, -3.8],
      [44.96, -3.79],
      [44.81, -4.0],
    ],
    256,
  );
  cut(
    black,
    [
      [30.18, -2.73],
      [29.73, -2.27],
      [25.9, -1.82],
      [24.6, -2.68],
    ],
    192,
  );
  // Narrow rounded runners straddle the gold kites. The ball can cross
  // the rotating pocket dividers without cutting through their raised tips.
  for (const { radius: r, height: h } of rails) {
    cut(
      brass,
      [
        [r + 0.24, h - 1.25],
        [r + 0.24, h - 0.16],
        [r + 0.14, h - 0.04],
        [r, h],
        [r - 0.14, h - 0.04],
        [r - 0.24, h - 0.16],
        [r - 0.24, h - 1.25],
      ],
      288,
    );
  }
  return assemble('Jackpot / 37 enamel pockets with radial brass dividers');
}

function spindle() {
  const { fit, cut, assemble } = workshop();
  cut(
    brass,
    [
      [26, -2.5],
      [25.97, -1.64],
      [25.4, -0.87],
      [23.91, -0.53],
      [22.26, -0.31],
      [21.8, -0.62],
      [21, -0.64],
      [20.35, 0.4],
      [17.71, 1.21],
      [15, 1.51],
      [14.63, 2.18],
      [14.18, 2.61],
      [12.44, 3.45],
      [10, 3.64],
      [9, 4.08],
      [8.52, 5.67],
      [6.07, 5.8],
    ],
    112,
  );
  cut(
    red,
    [
      [22.19, -0.43],
      [21.97, -0.03],
      [20.8, 0.12],
      [20.35, -0.08],
    ],
    112,
  );
  cut(
    gold,
    [
      [18.44, 1.01],
      [18.26, 1.28],
      [17.7, 1.29],
      [17.48, 1.14],
    ],
    112,
  );
  cut(
    bronze,
    [
      [14.89, 1.92],
      [14.83, 2.28],
      [14.43, 2.5],
      [14.18, 2.19],
    ],
    112,
  );
  cut(
    gold,
    [
      [8.9, 4.4],
      [9.13, 4.85],
      [9.11, 5.55],
      [8.38, 6.13],
      [7.09, 6.25],
      [6.19, 7.25],
      [5.18, 8.97],
      [4.91, 10.21],
      [4.82, 13.21],
      [5, 14.27],
      [5.82, 15.57],
      [6.12, 16.28],
      [6.01, 17.85],
      [5.24, 18.69],
      [4.26, 18.82],
      [3.77, 19.76],
      [3.62, 23.14],
      [4.28, 24],
      [4.66, 24.83],
      [4.26, 25.58],
      [3.57, 25.78],
    ],
    80,
  );
  cut(
    red,
    [
      [5.98, 16.14],
      [6.19, 16.33],
      [6.2, 17.5],
      [5.88, 17.8],
    ],
    80,
  );
  cut(
    bronze,
    [
      [4.72, 11.74],
      [5.48, 12.02],
      [5.48, 13.99],
      [4.72, 14.31],
    ],
    72,
  );
  for (let i = 0; i < 4; i++) {
    const a = (i * turn) / 4;
    cut(
      brass,
      [
        [1.1, 3.8],
        [1.42, 5.24],
        [1.21, 6.75],
        [0.84, 13.22],
        [0.88, 15.28],
        [1.44, 17],
        [1.38, 18.71],
      ],
      28,
    )
      .rotateX(Math.PI / 2)
      .translate(0, 12.92, 0)
      .rotateY(a);
    fit(gold, new T.SphereGeometry(2.56, 28, 12))
      .translate(0, 12.92, 19.21)
      .rotateY(a);
    cut(
      bronze,
      [
        [1.64, 20.58],
        [1.71, 21.34],
        [1.31, 21.61],
        [0, 21.87],
      ],
      24,
    )
      .rotateX(Math.PI / 2)
      .translate(0, 12.92, 0)
      .rotateY(a);
  }
  fit(brass, new T.SphereGeometry(5.2, 56, 28))
    .scale(1, 1.09, 1)
    .translate(0, 29.69, 0);
  return assemble('Jackpot / four-spoke gold spindle');
}

function ball() {
  const { fit, assemble } = workshop();
  fit(ivory, new T.SphereGeometry(ballRadius, 64, 40));
  return assemble('Jackpot / polished ivory ball');
}

const contactRadius = (rails[0].radius + rails[1].radius) / 2;

function ballShadow() {
  const reach = 9;
  const g = new T.RingGeometry(0, reach, 40, 8).rotateX(-Math.PI / 2);
  const p = g.getAttribute('position'),
    colors = [];
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getZ(i));
    // Follow the outward slope of the pocket deck, including its curvature.
    const radial = Math.hypot(p.getX(i), contactRadius + p.getZ(i));
    p.setY(i, -1.69 + (radial - contactRadius) * 0.165);
    colors.push(
      0.008,
      0.003,
      0.014,
      0.88 * (1 - T.MathUtils.smoothstep(r, 0, reach)),
    );
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 4));
  const o = new T.Mesh(
    g,
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
    }),
  );
  o.name = 'Jackpot / ball contact';
  return o;
}

export function roulette({ group, track, material }) {
  const wheel = new T.Group();
  wheel.name = 'Jackpot / Roulette Royale';
  wheel.position.copy(track.roulette.center);
  wheel.scale.setScalar(track.roulette.radius / 114);
  group.add(wheel);
  function mount(geometry) {
    const mesh = new T.Mesh(geometry, material);
    mesh.name = geometry.name;
    wheel.add(mesh);
    return mesh;
  }
  mount(containment());
  const rotor = mount(pockets());
  const hub = mount(spindle());
  const ivoryBall = mount(ball());
  const contact = ballShadow();
  wheel.add(contact);
  return (time, distance = 0, still = false) => {
    const pose = roulettePose(track, distance, time, still);
    rotor.rotation.y = hub.rotation.y = pose.rotor;
    ivoryBall.position.set(pose.x, pose.y, pose.z);
    // Rolling is relative to the spinning bed beneath the ball.
    ivoryBall.rotation.set(
      0,
      pose.angle,
      -((pose.angle - pose.rotor) * orbit) / ballRadius,
      'YXZ',
    );
    contact.rotation.y = pose.angle;
    contact.position.set(
      contactRadius * Math.sin(pose.angle),
      0,
      contactRadius * Math.cos(pose.angle),
    );
  };
}
