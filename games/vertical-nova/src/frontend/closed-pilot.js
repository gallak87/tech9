import * as T from 'three';
import { createLifetime } from '../core/lifecycle.js';
import { getShip } from '../ships/catalog.js';
import { pilotSeat } from './pilot-seat.js';
import { PILOT_FINISHES } from '../ships/pilot-finishes.js';
import { createArmRig } from '../ships/cockpit/arm-rig.js';
import { fittings } from '../ships/cockpit/fittings.js';
import { fitClosedHelmet } from '../ships/cockpit/helmet.js';
import {
  assembly,
  contour,
  ring,
  surface,
} from '../ships/cockpit/pilot-geometry.js';

const { PI, sin, cos } = Math;

// Reuse the eye, jacket and spindle frames of the open-canopy rig. Bake
// the resting pose into four batches in jacket millimetres, +Z forward.
export function createClosedPilot(id) {
  const { scale, y, z, gripY, gripZ } = pilotSeat(id);
  const life = createLifetime();
  const group = new T.Group();
  group.name = 'Seated pilot';
  group.rotation.y = PI;
  group.scale.setScalar(scale);
  group.position.set(0, y, z);
  const body = new T.Group();
  body.name = 'Flight jacket';
  body.position.set(0, -0.245, 0.028);
  body.rotation.y = PI;
  body.scale.setScalar(0.001);
  group.add(body);

  const fit = fittings[id];
  const factory = new T.Color(fit.cloth).lerp(
    new T.Color(getShip(id).liveryAccent),
    0.18,
  );
  const fabric = (name, color, roughness) =>
    life.own(new T.MeshStandardMaterial({ name, color, roughness }));
  const suit = fabric('Racing suit', 0x363741, 0.78);
  const binding = fabric('Seat and harness', 0x17181d, 0.58);
  const jacket = fabric('Jacket trim', factory, 0.78);
  const gloves = fabric('Glove trim', factory, 0.61);
  const { add, finish } = assembly(body, life);

  // The back wraps around the shoulders, then narrows behind the helmet.
  function panel(material, rows, wrap = 0) {
    add(
      surface(16, rows.length - 1, (u, v) => {
        const [x, y, z] = ring(
          contour(rows, v * (rows.length - 1)),
          2 * PI * u,
        );
        return [x, y, z + wrap * x * x];
      }),
      material,
    );
  }
  panel(
    binding,
    [
      [-334, 210, 32, -116],
      [-22, 254, 39, -157],
      [55, 242, 37, -173],
      [154, 171, 35, -186],
      [266, 133, 34, -199],
      [310, 104, 31, -205],
      [329, 72, 22, -208],
      [332, 0, 0, -209],
    ],
    0.00135,
  );
  panel(suit, [
    [-332, 170, 117, 55],
    [-168, 155, 109, 28],
    [-61, 184, 119, 13],
    [16, 218, 126, 0],
    [56, 200, 110, -2],
    [86, 164, 86, -3],
    [110, 109, 64, 0],
    [120, 77, 52, 0],
  ]);
  panel(binding, [
    [82, 91, 80, 2],
    [118, 100, 91, 7],
    [157, 86, 74, 10],
  ]);

  // A short tapered sleeve between two of the actual joint positions.
  // Profile stations give distance along the bone as a fraction, then radius.
  function sleeve(material, from, to, profile) {
    const axis = to.clone().sub(from);
    const length = axis.length();
    const turn = new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      axis.normalize(),
    );
    const g = surface(10, profile.length - 1, (u, v) => {
      const [t, radius] = contour(profile, v * (profile.length - 1));
      return ring([length * t, radius, radius, 0], u * 2 * PI);
    });
    add(g.applyQuaternion(turn).translate(from.x, from.y, from.z), material);
  }

  const yoke = new T.Group();
  yoke.position.set(0, (gripY - y) / scale, (z - gripZ) / scale);
  const [x, h, d] = fit.center;
  const sides = [-1, 1];
  const palms = sides.map((side) =>
    new T.Vector3(side * (x + 20), h - 4, d + 21).multiplyScalar(0.001),
  );
  const pose = createArmRig(yoke, palms, life);
  const spindle = yoke.position
    .clone()
    .sub(body.position)
    .multiply(new T.Vector3(-1000, 1000, -1000));
  const joint = (p) =>
    new T.Vector3(-p.x, p.y, -p.z).multiplyScalar(1000).add(spindle);
  const hub = new T.CylinderGeometry(41, 35, 84, 12).rotateX(PI / 2);
  add(hub.translate(0, spindle.y, spindle.z + 30), binding);
  for (const [i, side] of sides.entries()) {
    const shoulder = joint(pose.shoulders[i]);
    const elbow = joint(pose.elbows[i]);
    const wrist = joint(pose.wrists[i]);
    const palm = joint(palms[i]);
    sleeve(suit, shoulder, elbow, [
      [-0.17, 0],
      [-0.12, 45],
      [0, 61],
      [0.22, 59],
      [0.62, 49],
      [0.95, 47],
      [1.08, 41],
      [1.16, 0],
    ]);
    sleeve(jacket, shoulder, elbow, [
      [0, 62],
      [0.18, 62],
      [0.31, 59],
    ]);
    sleeve(suit, elbow, wrist, [
      [-0.16, 0],
      [-0.09, 39],
      [0.12, 54],
      [0.46, 48],
      [0.78, 39],
      [1, 34],
    ]);
    sleeve(gloves, wrist, palm, [
      [-0.36, 39],
      [-0.25, 42],
      [0.26, 36],
      [0.9, 43],
    ]);
    sleeve(binding, wrist, palm, [
      [-0.13, 42],
      [-0.02, 41],
    ]);

    const grip = spindle.clone().add(new T.Vector3(-side * x, h, -d));
    sleeve(binding, spindle, grip, [
      [0, 25],
      [0.65, 19],
      [1, 14],
    ]);
    const handle = new T.CylinderGeometry(16, 19, 143, 8).rotateZ(
      side * fit.tilt,
    );
    add(handle.translate(grip.x, grip.y, grip.z), binding);
    const knuckles = new T.SphereGeometry(1, 10, 7).scale(35, 49, 34);
    add(knuckles.translate(grip.x - side * 12, grip.y, grip.z + 4), suit);
    // The four dark pads curl round the far side of the grip. The thumb
    // stays on the driver's side of the wheel, joining the palm to the rest.
    for (const [k, depth] of fit.padDepth.entries()) {
      const rise = 36 - k * 22;
      const finger = new T.SphereGeometry(1, 8, 5).scale(31, 12, 19);
      add(
        finger.translate(
          grip.x - side * (6 - fit.tilt * rise),
          grip.y + rise,
          grip.z + depth - 9,
        ),
        suit,
      );
    }
    const [tx, ty, tz] = fit.thumb;
    const thumb = new T.Vector3(-side * tx, spindle.y + ty, spindle.z - tz);
    sleeve(suit, wrist.clone().lerp(palm, 0.58), thumb, [
      [0, 20],
      [0.4, 21],
      [0.85, 15],
      [1.08, 11],
      [1.19, 0],
    ]);

    // Harness webbing crosses the shoulder and descends over the ribs.
    const belt = [
      [-166, 72, 139],
      [-34, 115, 126],
      [42, 124, 111],
      [93, 125, 53],
      [113, 119, -6],
      [91, 126, -76],
      [66, 137, -142],
    ];
    add(
      surface(3, belt.length - 1, (u, v) => {
        const [height, center, depth] = contour(belt, v * (belt.length - 1));
        const offset = 48 * (u - 0.5);
        return [
          side * center + offset,
          height - side * offset * 0.25,
          depth - side * offset * 0.34,
        ];
      }),
      binding,
    );
    const lap = [
      [3, -316, 91, 91, 74],
      [155, -281, 95, 110, 78],
      [329, -203, 84, 98, 94],
      [448, -143, 76, 86, 108],
      [492, -129, 73, 81, 113],
      [553, -166, 63, 78, 113],
      [654, -305, 48, 52, 109],
    ];
    add(
      surface(10, lap.length - 1, (u, v) => {
        const [z, y, w, h, center] = contour(lap, v * (lap.length - 1));
        return [
          side * center - w * sin(2 * PI * u),
          y + h * cos(2 * PI * u),
          z,
        ];
      }),
      suit,
    );
  }
  finish();

  const head = new T.Group();
  body.add(head);
  let shell, active;
  life.defer(() => shell?.dispose());
  return {
    group,
    setFinish(id) {
      const style =
        PILOT_FINISHES.find((entry) => entry.id === id) ?? PILOT_FINISHES[0];
      if (active === style) return;
      head.clear();
      shell?.dispose();
      shell = createLifetime();
      fitClosedHelmet(head, shell, style);
      active = style;
    },
    setAppearance(appearance) {
      jacket.color.set(appearance?.jacket ?? factory);
      gloves.color.set(appearance?.gloves ?? factory);
    },
    dispose() {
      group.removeFromParent();
      life.dispose();
    },
  };
}
