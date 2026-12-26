import * as T from 'three';
import {
  beveledBoxGeometry,
  buildMeridianBearing,
} from '@worldkit/environment/industrial';
import { declareCollisionSolid } from '../../../physics/solid-metadata.js';
import { beamTransform } from '../../../track/geometry.js';
import { finishUmbraMaterial } from './materials.js';

export function placeMember(parts, name, root) {
  return (finish, center, size, rotation = [0, 0, 0]) => {
    const matrix = new T.Matrix4()
      .compose(
        new T.Vector3(...center),
        new T.Quaternion().setFromEuler(new T.Euler(...rotation)),
        new T.Vector3(...size),
      )
      .premultiply(root);
    parts.push({ name, finish, matrix });
  };
}

export function connect(parts, name, a, b, width, depth) {
  const { position, quaternion, scale } = beamTransform(a, b, width, depth);
  parts.push({
    name,
    finish: 'alloy',
    matrix: new T.Matrix4().compose(position, quaternion, scale),
  });
}

// The instrument's X/Y plane faces the launch. Put its aperture over the
// ballistic arc, not the midpoint of the straight line between the two decks.
export function telescopeFrame(track, index) {
  const jump = track.jumps[index];
  const launch = track.sample(jump.takeoff);
  const crossing = track.sample(jump.landingStart);
  const fraction = index ? 0.71 : 0.56;
  const position = launch.position.clone().lerp(crossing.position, fraction);
  position.y +=
    (launch.position.y - crossing.position.y) * fraction * (1 - fraction);
  const aim = new T.Matrix4()
    .lookAt(launch.position, crossing.position, new T.Vector3(0, 1, 0))
    .setPosition(position);
  return aim.multiply(new T.Matrix4().makeRotationZ(index ? -0.24 : 0.14));
}

function aperture(parts, frame) {
  const root = frame.clone().scale(new T.Vector3().setScalar(2));
  const emit = placeMember(parts, 'Lensward / telescope', root);
  buildMeridianBearing(emit);
  // Three broken rims of interlocking stone tiles and fine cold guide wires.
  // The cradle and radial fork stay put as the ship flies through the centre.
  for (let tier = 0; tier < 3; tier++) {
    const r = 78 - tier * 16;
    const z = tier * 9;
    const step = Math.PI / 24;
    for (let i = 0; i < 38 - tier * 2; i++) {
      const a = step * i + 0.14;
      const radial = (finish, offset, depth, thickness, length, d) =>
        emit(
          finish,
          [(r + offset) * Math.cos(a), (r + offset) * Math.sin(a), z + depth],
          [thickness, length, d],
          [0, 0, a],
        );
      const chipped = (i + tier) % 13 === 3;
      radial('iron', 0, -4, 9, r * step * 1.036, 15);
      radial(
        'stone',
        0,
        chipped ? 2.3 : 4,
        chipped ? 5.8 : 8,
        r * step * 0.965,
        11,
      );
      radial('alloy', -4.4, 6, 1.5, r * step * 0.96, 4);
      radial('cold', -4, 8.4, 0.6, r * step * 0.94, 1);
      if (i % 6 === 1) {
        radial('iron', 1, 10.5, 10, 2.2, 3.5);
        radial('brass', 1, 12.5, 8, 1.2, 0.9);
      }
    }
  }
  for (const a of [0.4, 1.8, 3, 4.3]) {
    const c = Math.cos(a),
      s = Math.sin(a);
    emit('iron', [66 * c, 66 * s, 4], [44, 4.4, 20], [0, 0, a]);
    emit('alloy', [66 * c, 66 * s, 17], [44, 2.5, 7], [0, 0, a]);
    emit('warm', [66 * c, 66 * s, 21], [41, 0.6, 1.2], [0, 0, a]);
  }
  emit('stone', [0, -134, -5], [126, 16, 51]);
  emit('iron', [0, -146, -5], [122, 9, 44]);
  emit('brass', [0, -142, 17], [124, 1.2, 2]);
}

function receiver(parts, frame) {
  // Only the two outer arcs survive on the second crossing. The silhouette
  // is open toward the falling instrument and the pale deck stays unobscured.
  const emit = placeMember(parts, 'Far Image / broken frame', frame);
  for (const side of [-1, 1]) {
    const step = Math.PI / 32;
    const count = side === 1 ? 25 : 14;
    for (let i = 0; i < count; i++) {
      const angle = (i - 7) * step;
      const sector = (finish, r, z, width, length, depth) => {
        emit(
          finish,
          [side * r * Math.cos(angle), r * Math.sin(angle), z],
          [width, length, depth],
          [0, 0, side * angle],
        );
      };
      sector('iron', 151, -12, 35, 15.5, 33);
      sector('stone', 145, 4, 24, 13.6, 16);
      sector('brass', 163, 4, 8, 15.9, 16);
      sector('cold', 137, 13, 2, 13.4, 3);
      if (i % 4 === 2) sector('alloy', 150, 15, 38, 6, 9);
    }
    emit('stone', [side * 114, -132, 0], [44, 101, 58]);
    emit('iron', [side * 114, -113, 0], [54, 17, 64]);
    emit('brass', [side * 114, -113, 33], [55, 6, 5]);
  }
  emit('iron', [0, -182, 0], [276, 33, 80]);
  emit('stone', [0, -172, 36], [190, 17, 16]);
}

export function umbraSupportParts(track) {
  const parts = [];
  aperture(parts, telescopeFrame(track, 0));
  receiver(parts, telescopeFrame(track, 1));
  for (const jump of track.jumps) {
    for (const [station, span] of [
      [jump.takeoff, -1],
      [jump.landingStart, 1],
    ]) {
      const frame = track.sample(station + span * 14);
      const root = new T.Matrix4()
        .makeRotationFromQuaternion(frame.quaternion)
        .setPosition(frame.position);
      const emit = placeMember(parts, 'Landing / keel seat', root);
      emit('iron', [0, -10, 0], [62, 9, 24]);
      emit('brass', [0, -12, -12.6], [56, 2, 1.8]);
      for (const side of [-1, 1]) {
        emit('stone', [side * 19, -25, 0], [16, 30, 18], [0, 0, -side * 0.23]);
        emit('iron', [side * 17, -39, 0], [19, 9, 20]);
        emit(
          'warm',
          [side * 24, -18, -10],
          [1.2, 9, 1.4],
          [0, 0, -side * 0.23],
        );
        emit('alloy', [side * 8.6, -8, 0], [6, 8, 26]);
      }
    }
  }
  return parts;
}

export function buildMembers(parts, atlas, label, solid = false) {
  const group = new T.Group();
  group.name = 'Umbra / ' + label;
  const stone = beveledBoxGeometry(1, 1, 1, 0.056);
  const box = new T.BoxGeometry(1, 1, 1);
  const finish = (kind, color, roughness, metalness) =>
    finishUmbraMaterial(
      new T.MeshStandardMaterial({ color, roughness, metalness }),
      kind,
      atlas,
    );
  const materials = {
    stone: finish('stone', 0xcdc5b8, 0.86, 0.04),
    iron: finish('graphite', 0x343f50, 0.6, 0.42),
    alloy: finish('metal', 0x99abb8, 0.4, 0.65),
    brass: finish('metal', 0xb57c4c, 0.48, 0.55),
    warm: new T.MeshBasicMaterial({ color: new T.Color(4.1, 1.38, 0.31) }),
    cold: new T.MeshBasicMaterial({ color: new T.Color(0.38, 1.68, 3.1) }),
  };
  for (const [kind, material] of Object.entries(materials)) {
    const members = parts.filter((p) => p.finish === kind);
    if (!members.length) continue;
    const mesh = new T.InstancedMesh(
      kind === 'stone' ? stone : box,
      material,
      members.length,
    );
    mesh.name = label + ' / ' + kind;
    members.forEach(({ matrix }, i) => mesh.setMatrixAt(i, matrix));
    mesh.castShadow = mesh.receiveShadow = !material.isMeshBasicMaterial;
    mesh.computeBoundingSphere();
    if (solid)
      declareCollisionSolid(mesh, {
        id: 'umbra-optic-' + kind,
        kind: 'structure',
      });
    group.add(mesh);
  }
  return {
    group,
    dispose() {
      for (const mesh of group.children) mesh.dispose();
      for (const material of Object.values(materials)) material.dispose();
      stone.dispose();
      box.dispose();
      group.clear();
    },
  };
}

// Renderer and bounded native collision gather the same physical members.
// An empty optical aperture has no primitive filling its silhouette.
export function createUmbraSupports(track, atlas = null) {
  return buildMembers(
    umbraSupportParts(track),
    atlas,
    'Optical crossings',
    true,
  );
}
