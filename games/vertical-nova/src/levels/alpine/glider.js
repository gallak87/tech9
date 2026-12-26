import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Color,
  Vector3,
  DoubleSide,
} from 'three';
import { getCollisionHull } from '../../ships/collision-hulls.js';
import { extension } from './runtime.js';

// Airframe-local +Z is forward. A machined spar sits inside the last
// 20 cm of the existing wing, following the actual hull of the selected ship.
function outerMount(id) {
  const { vertices } = getCollisionHull(id);
  let tip = 0;
  for (let i = 3; i < vertices.length; i += 3)
    if (vertices[i] > vertices[tip]) tip = i;
  return new Vector3().fromArray(vertices, tip);
}

const reach = 2.1;
const spanSections = [
  // Extension, swept-back centre, half chord, thickness, paint after joint.
  [-0.2, 0, 0.54, 0.17, 0x343c47],
  [0.1, -0.1, 0.5, 0.16, 0x879aac],
  [0.16, -0.14, 0.49, 0.14, 0x38414d],
  [0.18, -0.15, 0.48, 0.13, 0xe4e9f6],
  [1.28, -0.66, 0.31, 0.09, 0x252d39],
  [1.3, -0.67, 0.31, 0.09, 0xc3d0df],
  [1.44, -0.72, 0.28, 0.08, 0xe32125],
  [1.55, -0.77, 0.26, 0.08, 0xfcf8ec],
  [1.69, -0.83, 0.23, 0.07, 0xe32125],
  [2.06, -1.01, 0.16, 0.055, 0x6a1014],
  [reach, -1.03, 0.13, 0.04, 0xe32125],
];

function wingGeometry() {
  const p = [],
    colors = [];
  const section = spanSections.map(([x, z, w, h]) =>
    [
      [-1, 0],
      [-0.75, 0.65],
      [0.46, 1],
      [0.93, 0.68],
      [1, 0],
      [0.76, -0.5],
      [-0.8, -0.42],
    ].map(([u, v]) => [x, h * v + Math.max(0, x - 1.69) * 0.22, z + w * u]),
  );
  function tri(a, b, c, paint) {
    p.push(...a, ...c, ...b);
    const tint = new Color(paint).toArray();
    colors.push(...tint, ...tint, ...tint);
  }
  for (const [i, a] of section.entries()) {
    const b = section[i + 1];
    if (!b) break;
    for (let j = 0; j < a.length; j++) {
      const k = (j + 1) % a.length;
      const paint = j === 0 || j === 4 ? 0x303843 : spanSections[i][4];
      tri(a[j], b[j], a[k], paint);
      tri(b[j], b[k], a[k], paint);
    }
  }
  const end = section.at(-1);
  for (let k = 2; k < end.length; k++)
    tri(end[0], end[k], end[k - 1], 0xff4239);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(p, 3));
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

// Feather a short condensation trail in wing space. Its own vertex alpha
// tapers across and along the filament. No retained history on camera cuts.
function vaporGeometry() {
  const p = [],
    colors = [],
    indices = [];
  for (let i = 0; i <= 22; i++) {
    const t = i / 22;
    for (const offset of [-1, -0.23, 0, 0.23, 1]) {
      const width = 0.045 + t * 0.32;
      p.push(
        reach + t * t * 0.9 + offset * width,
        0.08 + t * 0.4,
        -1.12 - t * 11,
      );
      colors.push(
        0.85,
        0.94,
        1,
        (1 - t) ** 1.4 *
          (offset === 0 ? 0.79 : Math.abs(offset) < 1 ? 0.29 : 0),
      );
    }
    if (i === 22) break;
    for (let j = 0; j < 4; j++) {
      const k = i * 5 + j;
      indices.push(k, k + 1, k + 5, k + 1, k + 6, k + 5);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(p, 3));
  geo.setAttribute('color', new Float32BufferAttribute(colors, 4));
  geo.setIndex(indices);
  return geo;
}

export function createGlider({ group }) {
  const wing = wingGeometry(),
    vapor = vaporGeometry();
  const finish = new MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.36,
    roughness: 0.29,
  });
  const mist = new MeshBasicMaterial({
    vertexColors: true,
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
  });
  const root = new Group();
  root.name = 'Alpine Rush / variable span foils';
  root.matrixAutoUpdate = false;
  root.visible = false;
  group.add(root);
  const sides = [-1, 1].map((side) => {
    const mount = new Group();
    const plate = new Mesh(wing, finish);
    const trail = new Mesh(vapor, mist);
    mount.add(plate, trail);
    root.add(mount);
    return { mount, trail, side };
  });
  let shipId, tip;
  return {
    update({ motion, ship, reviewing, settings, time, cockpit }) {
      const span = extension(motion?.glide, time);
      root.visible = Boolean(
        span > 0 &&
        !reviewing &&
        !cockpit &&
        ship?.group.visible &&
        motion.mode === 'flight',
      );
      if (!root.visible) return;
      if (shipId !== ship.group.userData.shipId || !tip) {
        shipId = ship.group.userData.shipId;
        tip = outerMount(shipId);
      }
      const chassis = ship.airframe ?? ship.group;
      chassis.updateWorldMatrix(true, false);
      group.updateWorldMatrix(true, false);
      root.matrix
        .copy(group.matrixWorld)
        .invert()
        .multiply(chassis.matrixWorld);
      root.matrixWorldNeedsUpdate = true;
      const { charge, ready } = motion.glide;
      finish.emissive.setHex(ready ? 0x19ff9f : 0xff681d);
      finish.emissiveIntensity = ready ? 3 : charge * charge * 2.5;
      mist.color.setHex(ready ? 0x53ffca : 0xffb761);
      mist.opacity = span;
      for (const { mount, trail, side } of sides) {
        mount.position.copy(tip);
        mount.position.x *= side;
        mount.scale.set(side * span, 1, span);
        trail.visible = !settings?.reducedMotion;
      }
    },
    dispose() {
      root.removeFromParent();
      wing.dispose();
      vapor.dispose();
      finish.dispose();
      mist.dispose();
    },
  };
}
