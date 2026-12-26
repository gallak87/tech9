import * as T from 'three';
import { gameMaterial } from './salon.js';
import {
  black,
  brass,
  bronze,
  cherry,
  cyan,
  gold,
  nickel,
  red,
  rubber,
  turn,
  workshop,
} from './workshop.js';

function socket() {
  const { fit, cut, assemble } = workshop();
  // The foot extends through the low rail and below the pavement edge.
  cut(
    black,
    [
      [0, -1.54],
      [4.24, -1.54],
      [4.48, -1.28],
      [4.64, 0.05],
      [4.62, 0.19],
      [4.2, 0.24],
      [0.01, 0.24],
    ],
    48,
  );
  cut(
    brass,
    [
      [4.48, -0.44],
      [4.69, -0.38],
      [4.72, 0.11],
      [4.63, 0.22],
      [4.33, 0.29],
      [4, 0.29],
      [3.8, 0.22],
    ],
    48,
  );
  cut(
    red,
    [
      [4.72, -0.15],
      [4.73, -0.12],
      [4.73, 0.02],
      [4.72, 0.04],
    ],
    48,
  );
  cut(
    bronze,
    [
      [3.95, 0.18],
      [3.95, 0.24],
      [3.8, 0.31],
      [2.94, 0.31],
      [2.84, 0.21],
    ],
    48,
  );
  cut(
    black,
    [
      [2.85, 0.24],
      [2.85, 1.6],
      [0.02, 1.6],
    ],
    40,
  );
  cut(
    nickel,
    [
      [2.86, 0.26],
      [2.95, 0.34],
      [2.95, 0.48],
      [2.86, 0.53],
    ],
    40,
  );
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) * turn) / 16;
    fit(bronze, new T.CylinderGeometry(0.145, 0.185, 0.1, 6)).translate(
      4.25 * Math.sin(a),
      0.32,
      4.25 * Math.cos(a),
    );
  }
  // Seat the ends of the coil behind the collars. The exposed turns stand
  // out against a black piston between the four chromed guides.
  const points = [];
  for (let i = 0; i <= 48; i++) {
    const a = (i * turn) / 24;
    points.push(
      new T.Vector3(3.5 * Math.sin(a), 0.29 + i * 0.025, 3.5 * Math.cos(a)),
    );
  }
  fit(gold, new T.TubeGeometry(new T.CatmullRomCurve3(points), 72, 0.185, 8));
  for (let i = 0; i < 4; i++) {
    const a = (turn * i) / 4;
    const x = Math.sin(a) * 4.12,
      z = Math.cos(a) * 4.12;
    fit(nickel, new T.CylinderGeometry(0.205, 0.205, 1.21, 10)).translate(
      x,
      1.02,
      z,
    );
    cut(
      brass,
      [
        [0.38, 0.22],
        [0.39, 0.36],
        [0.32, 0.41],
        [0.32, 0.6],
        [0.28, 0.66],
        [0.19, 0.66],
      ],
      10,
    ).translate(x, 0, z);
    cut(
      black,
      [
        [0.31, 0.41],
        [0.33, 0.43],
        [0.33, 0.51],
        [0.32, 0.53],
      ],
      10,
    ).translate(x, 0, z);
  }
  return assemble('Jackpot / anchored brass plunger');
}

const lift = 0.16;
function head() {
  const { cut, assemble } = workshop();
  cut(bronze, [
    [0.01, 1.24],
    [3.3, 1.24],
    [3.46, 1.16],
    [3.74, 1.16],
    [4.86, 1.18],
    [5.13, 1.27],
    [5.08, 1.96],
  ]);
  cut(brass, [
    [4.77, 1.17],
    [5.18, 1.18],
    [5.29, 1.24],
    [5.29, 1.32],
    [5.12, 1.38],
  ]);
  // Recess the cyan lens between dark bezels to retain a clear flash
  // against the ivory band even under the bright marquee reflections.
  cut(black, [
    [5.17, 1.26],
    [5.33, 1.29],
    [5.35, 1.39],
    [5.22, 1.43],
  ]);
  cut(cyan, [
    [5.19, 1.33],
    [5.32, 1.4],
    [5.33, 1.72],
    [5.21, 1.78],
  ]);
  cut(black, [
    [5.15, 1.68],
    [5.35, 1.73],
    [5.37, 1.87],
    [5.24, 1.95],
  ]);
  cut(gold, [
    [5.27, 1.84],
    [5.36, 1.88],
    [5.36, 1.92],
    [5.23, 1.96],
  ]);
  // The ivory band reaches the full 5.4 m collision radius at ship height.
  cut(rubber, [
    [5.05, 1.89],
    [5.26, 1.94],
    [5.36, 2.02],
    [5.4, 2.15],
    [5.4, 2.44],
    [5.33, 2.6],
    [5.22, 2.69],
    [4.97, 2.72],
  ]);
  cut(brass, [
    [4.86, 2.62],
    [5.14, 2.65],
    [5.2, 2.76],
    [5.14, 2.87],
    [4.92, 2.88],
  ]);
  const cap = [];
  for (let i = 0; i <= 12; i++) {
    const a = (Math.PI * i) / 24;
    cap.push([5.1 * Math.cos(a), 2.77 + 2.48 * Math.sin(a)]);
  }
  cut(cherry, cap, 80);
  cut(
    gold,
    [
      [5.08, 2.89],
      [5.12, 2.91],
      [5.1, 2.98],
      [5.02, 2.99],
    ],
    80,
  );
  return assemble('Jackpot / suit enamel and rebound band');
}

// Project contact darkening onto each bank rather than a flat disc extending
// into the air beside the track. Far vertices over the rail are clipped.
function socketShadows(track) {
  const pos = [],
    rgba = [],
    faces = [];
  const n = 12;
  for (const bumper of track.bumpers) {
    const { distance, lateral, radius } = bumper;
    const center = track.sample(distance);
    center.position.addScaledVector(center.right, lateral);
    const half = track.width * 0.5;
    const left = Math.max(-half, lateral - radius * 1.53);
    const right = Math.min(half, lateral + radius * 1.53);
    for (let j = 0; j <= n; j++) {
      const f = track.sample(distance + radius * 3.7 * (j / n - 0.5));
      for (let i = 0; i <= n; i++) {
        const p = f.position
          .clone()
          .addScaledVector(f.right, T.MathUtils.lerp(left, right, i / n))
          .addScaledVector(f.up, 0.055);
        const a = pos.length / 3;
        const r = p.distanceTo(center.position) / radius;
        pos.push(p.x, p.y, p.z);
        rgba.push(
          0.008,
          0.004,
          0.011,
          0.94 * (1 - T.MathUtils.smoothstep(r, 0.72, 1.53)),
        );
        if (i < n && j < n)
          faces.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(rgba, 4));
  geo.setIndex(faces);
  const mesh = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
    }),
  );
  mesh.name = 'Jackpot / contact beneath bumper sockets';
  return mesh;
}

const suits = ['spade', 'heart', 'diamond', 'club'];
export function bumperBanks({ group, track, material, map, clock }) {
  const base = socket(),
    cap = head();
  group.add(socketShadows(track));
  const drums = track.bumpers.map(
    ({ id, suit, distance, lateral, radius, side }) => {
      const f = track.sample(distance);
      const stand = new T.Mesh(base, material);
      stand.name = 'Jackpot / ' + id + ' / coil';
      stand.position.copy(f.position).addScaledVector(f.right, lateral);
      stand.quaternion.copy(f.quaternion);
      stand.scale.setScalar(radius / 5.4);
      const glass = new T.Mesh(
        cap,
        gameMaterial(map, clock, suits.indexOf(suit)),
      );
      glass.name = 'Jackpot / ' + id + ' / ' + suit;
      // Angle one inlay toward the approach on either side of the road.
      glass.rotation.y = side * 0.51;
      glass.position.y = lift;
      stand.add(glass);
      group.add(stand);
      return { id, stand, glass };
    },
  );
  return (hit, reducedMotion, camera) => {
    for (const { id, stand, glass } of drums) {
      if (camera)
        stand.visible =
          stand.position.distanceToSquared(camera.position) < 680 ** 2;
      const hitTime = hit?.id === id ? hit.age : Infinity;
      let stroke = 0,
        light = 0;
      if (hitTime >= 0 && hitTime < 0.7) {
        light = Math.exp(-hitTime * 5);
        if (!reducedMotion)
          stroke = -0.24 * Math.sin(hitTime * 31) * Math.exp(-hitTime * 8);
      }
      glass.position.y = lift + stroke;
      glass.material.uniforms.strike.value = light * (reducedMotion ? 0.25 : 1);
    }
  };
}
