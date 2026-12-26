import * as T from 'three';
import { buildMeridianGallery } from '@worldkit/environment/industrial';
import { framePoint } from '../../../track/frames.js';
import { tidalResponse } from '../track/forces.js';
import { buildMembers, placeMember, connect } from './construction.js';
import { instrumentSeat } from './accretion.js';
import { galleryFrame } from './layout.js';
import { buildThreeTowers } from './towers.js';

// The pilot loses the horizon around this fixed, plumb azimuth bearing.
// Staggered stone cheeks expose the bronze gear and its inspection balconies.
function buildBearing(emit) {
  const step = Math.PI / 12;
  for (let i = 0; i < 24; i++) {
    const angle = i * step;
    const radial = (finish, r, y, w, h, d) =>
      emit(
        finish,
        [Math.cos(angle) * r, y, Math.sin(angle) * r],
        [w, h, d],
        [0, -angle, 0],
      );
    radial('iron', 44, 0, 30, 950, 14);
    radial('brass', 59, 0, 4, 914, 9);
    radial('warm', 61, 0, 1, 906, 1.4);
    for (const [k, y] of [-339, -105, 129, 363].entries()) {
      const damaged = (i + k * 2) % 9;
      if (damaged > 1) {
        radial('stone', 75, y, 30, 166, 18);
        radial('iron', 90, y + 8, 4, 151, 7);
        radial('alloy', 93, y + 8, 3, 132, 4);
      }
      radial('iron', 79, y - 103, 50, 35, 21);
      radial('brass', 101, y - 102, 14, 23, 26);
      radial('alloy', 110, y - 102, 8, 18, 9);
      radial('warm', 109, y - 109, 4, 3, 22);
      radial('stone', 84, y + 85, 39, 13, 24);
      if (i % 3 === 0) {
        radial('iron', 97, y + 62, 15, 34, 16);
        radial('cold', 105, y + 60, 2, 17, 8);
      }
    }
    radial('stone', 69, 473, 54, 38, 18);
    radial('iron', 76, 495, 33, 9, 21);
    radial('alloy', 81, 511, 11, 31, 8);
    radial('cold', 81, 526, 14, 3, 11);
  }
}

// Fixed bronze quadrant facing the roll. Its horizontal beam reaches from
// the plumb main bearing across the descending road to the opposite stile.
// The white pointer hangs vertically even at full inversion.
function buildQuadrant(emit) {
  emit('iron', [53, 0, 0], [335, 28, 23]);
  emit('alloy', [53, 0, -11], [331, 16, 5]);
  emit('brass', [53, 0, -15], [318, 8, 4]);
  for (const y of [-73, 73]) {
    emit('iron', [61, y, 12], [299, 18, 24]);
    emit('brass', [61, y - 3, 0], [298, 9, 6]);
    emit('warm', [61, y - 3, -4], [298, 2, 3]);
  }
  emit('iron', [213, -267, 0], [57, 796, 56]);
  for (let i = 0; i < 10; i++) {
    const y = 75 - i * 75;
    emit('stone', [213, y, 0], [54, 69, 68]);
    emit('brass', [213, y, -35], [33, 65, 6]);
    emit('iron', [213, y, -37], [24, 69, 9]);
    emit('warm', [213, y, -42], [6, 66, 2]);
    emit('stone', [213, y - 36, 0], [76, 14, 83]);
    emit('alloy', [213, y - 38, 0], [78, 6, 86]);
  }
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI) / 24;
    const radial = (finish, r, z, w, h, d) =>
      emit(finish, [Math.cos(a) * r, Math.sin(a) * r, z], [w, h, d], [0, 0, a]);
    radial('iron', 112, -10, 33, 15, 24);
    radial('brass', 109, -24, 22, 14, 8);
    radial('stone', 125, -23, 18, 15.9, 21);
    radial('alloy', 99, -21, 6, 13, 12);
    radial('warm', 104, -29, 2, 14, 2);
    if (i % 4 === 0) {
      radial('iron', 105, -32, 46, 8, 10);
      radial('cold', 100, -38, 30, 3, 2);
    } else radial('warm', 112, -29, 6, 2, 2);
  }
  for (let i = 0; i < 6; i++)
    emit('brass', [0, 0, -28], [51, 14, 32], [0, 0, (i * Math.PI) / 6]);
  emit('iron', [0, -9, -46], [12, 174, 12]);
  emit('alloy', [0, -10, -51], [9, 172, 8]);
  emit('cold', [0, -18, -55], [4, 151, 2]);
  emit('iron', [0, 53, -51], [34, 18, 14]);
  emit('brass', [0, 53, -56], [31, 13, 7]);
  emit('brass', [0, -72, -53], [18, 18, 8], [0, 0, Math.PI / 4]);
}

function addStabilizers(parts, track) {
  for (const zone of track.tidalZones) {
    for (let s = zone.start + 44; s < zone.end - 24; s += 52) {
      if (track.jumps.some((j) => s > j.takeoff - 140 && s < j.landingEnd + 75))
        continue;
      const frame = track.sample(s);
      const pull = tidalResponse(track, s).lateralAcceleration;
      if (Math.abs(pull) < zone.strength * 0.33) continue;
      const side = -Math.sign(pull);
      const root = new T.Matrix4()
        .makeRotationFromQuaternion(frame.quaternion)
        .setPosition(frame.position);
      const emit = placeMember(parts, 'Tide / magnetic stabilizer', root);
      const edge = track.width / 2;
      emit('iron', [side * (edge + 3), -4.45, 0], [13, 4, 11]);
      emit(
        'alloy',
        [side * (edge + 6), 0.47, 0],
        [4, 8, 7],
        [0, 0, -side * 0.25],
      );
      emit('iron', [side * (edge + 7.2), 4, 0], [5, 5, 13]);
      emit('brass', [side * (edge + 7.2), 4, 0], [5.5, 5.5, 8]);
      emit('cold', [side * (edge + 4.3), 4, 0], [0.5, 1.6, 9]);
      emit('cold', [side * (edge + 7.2), 4, -6.6], [4, 1.6, 0.5]);
    }
  }
}

function tieGalleries(parts, track, layout) {
  const route = [];
  for (let s = 0; s < track.length; s += 9)
    route.push(track.sample(s).position);
  const scratch = new T.Vector3();
  for (const entry of layout) {
    const { station, type, matrix } = entry;
    if (entry.role !== 'gallery' || entry.routeMargin > 125) continue;
    if (
      track.jumps.some(
        (j) => station > j.takeoff - 170 && station < j.landingEnd + 100,
      )
    )
      continue;
    const frame = track.sample(station);
    const position = new T.Vector3(...entry.position);
    const side = Math.sign(
      position.clone().sub(frame.position).dot(frame.right),
    );
    const seatY =
      type === 'terrace'
        ? -15
        : type === 'pier' || type === 'gallery'
          ? -9
          : -44;
    const seat = new T.Vector3(0, seatY, 0).applyMatrix4(matrix);
    const span = seat.clone().sub(frame.position);
    if (span.dot(frame.up) > -4 || Math.abs(span.dot(frame.right)) < 41)
      continue;
    const start = framePoint(frame, side * 8.6, -7);
    let clear = true;
    for (let i = 0; i <= 20 && clear; i++) {
      scratch.copy(start).lerp(seat, i / 20);
      for (let k = 0; k < route.length; k++) {
        if (
          Math.abs(k * 9 - station) < 90 ||
          Math.abs(k * 9 - station) > track.length - 90
        )
          continue;
        if (scratch.distanceToSquared(route[k]) < 49 ** 2) {
          clear = false;
          break;
        }
      }
    }
    if (!clear) continue;
    const root = matrix.clone().setPosition(seat);
    const emit = placeMember(parts, 'Repair / masonry cradle', root);
    emit('iron', [0, 0, 1], [26, 14, 23]);
    emit('brass', [0, 0, 10], [22, 8, 7]);
    for (const z of [-5.5, 5.5]) {
      const a = start.clone().addScaledVector(frame.tangent, z);
      const b = seat.clone().addScaledVector(frame.tangent, z);
      const c = a.clone().addScaledVector(frame.up, -5.7);
      const d = b.clone().addScaledVector(frame.up, -5.7);
      connect(parts, 'Repair / upper beam', a, b, 1.9, 3.2);
      connect(parts, 'Repair / lower beam', c, d, 1.5, 2.1);
      const bays = Math.floor(a.distanceTo(b) / 12);
      for (let k = 0; k < bays; k++) {
        const u = k / bays,
          v = (k + 1) / bays;
        connect(
          parts,
          'Repair / diagonal',
          (k % 2 ? a : c).clone().lerp(k % 2 ? b : d, u),
          (k % 2 ? c : a).clone().lerp(k % 2 ? d : b, v),
          0.75,
          0.95,
        );
      }
      connect(parts, 'Repair / keel', a, c, 3, 3);
    }
  }
}

export function meridianParts(track, layout) {
  const parts = [];
  const towers = galleryFrame(track, 8940, 1, 247, -28, 1.14).multiply(
    new T.Matrix4().makeRotationY(-0.77),
  );
  buildThreeTowers(placeMember(parts, 'The three towers', towers));
  const seat = new T.Matrix4().makeTranslation(
    ...instrumentSeat(track).toArray(),
  );
  const mount = placeMember(parts, 'Far Image / cradle', seat);
  mount('iron', [0, -7, 0], [145, 14, 145]);
  mount('stone', [0, -23, 0], [154, 22, 154]);
  mount('brass', [0, -37, 0], [142, 6, 142]);
  mount('iron', [0, -59, 0], [111, 44, 111]);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    mount(
      'cold',
      [63 * Math.cos(a), 0.5, 63 * Math.sin(a)],
      [4, 1, 24],
      [0, -a, 0],
    );
  }
  const bearing = new T.Matrix4().makeTranslation(2025, 166, -1872);
  buildBearing(placeMember(parts, 'Bearing / open azimuth gear', bearing));
  buildQuadrant(
    placeMember(
      parts,
      'Bearing / plumb quadrant',
      new T.Matrix4().makeTranslation(2216, 546, -1853),
    ),
  );
  // A profiled outer jaw stands above the cap on the approach. Tie the
  // gallery transverse arms to its feet without crossing the raceway.
  const jaw = placeMember(
    parts,
    'Bearing / plumb jaw',
    new T.Matrix4().makeTranslation(2330, 466, -2380),
  );
  for (const side of [-1, 1]) {
    const x = side * 72;
    jaw('iron', [x, 0, 0], [49, 692, 48]);
    jaw('brass', [x, 0, 0], [52, 671, 30]);
    jaw('warm', [x, 0, 0], [55, 651, 7]);
    for (let k = 0; k < 8; k++) {
      const y = k * 77 - 269;
      jaw('stone', [x, y, 0], [46, 71, 77]);
      jaw('alloy', [x, y, 0], [50, 65, 45]);
      jaw('iron', [x, y - 35, 0], [49, 8, 79]);
      if (k % 2) {
        jaw('brass', [x, y - 34, 0], [61, 12, 87]);
        jaw('warm', [x, y - 34, 0], [62, 4, 88]);
      }
    }
    jaw('stone', [x, 315, 0], [68, 48, 88]);
    jaw('alloy', [x, 342, 0], [59, 11, 64]);
    jaw('cold', [x, 349, 0], [29, 4, 55]);
  }
  for (const y of [-289, -175, 195, 291]) {
    jaw('iron', [0, y, 0], [139, 20, 28]);
    jaw('alloy', [0, y + 4, 0], [141, 6, 31]);
    jaw('warm', [0, y - 4, 0], [141, 2, 31]);
  }
  const gallery = (name, station, side, offset, y, scale, heights) =>
    buildMeridianGallery(
      placeMember(
        parts,
        name,
        galleryFrame(track, station, side, offset, y, scale),
      ),
      heights,
    );
  gallery(
    'Lensward retaining quay',
    2510,
    1,
    374,
    -118,
    1.65,
    [92, 117, 230, 201, 156, 91],
  );
  gallery(
    'Parallax stairs',
    3500,
    1,
    219,
    -24,
    1.22,
    [88, 151, 210, 249, 181, 63],
  );
  gallery(
    'Dark Meridian foundation',
    6370,
    -1,
    227,
    -44,
    1.48,
    [91, 152, 201, 142, 81],
  );
  // The last bend returns behind this gallery. Expose the backs of its
  // bearings and the maintenance lights inside the dark iron cores.
  const returnWall = placeMember(
    parts,
    'Last gallery',
    galleryFrame(track, 11100, 1, 225, -74, 1.25),
  );
  const heights = [62, 123, 202, 108];
  buildMeridianGallery(returnWall, heights);
  for (const [bay, height] of heights.entries()) {
    const x = 46 * (bay - 1.5);
    for (const side of [-1, 1]) {
      const edge = x + 18 * side;
      const count = Math.ceil(height / 16);
      for (let i = 0; i < count; i++) {
        const h = (height * 0.94) / count;
        returnWall(
          'stone',
          [edge, (i + 0.5) * h, -21],
          [7.5, h - 0.32, 8 + ((i + bay) % 3)],
        );
      }
      returnWall(
        'brass',
        [x + side * 13, height * 0.43, -23],
        [2, height * 0.85, 5],
      );
      returnWall('alloy', [edge, height * 0.24, -26], [3, height * 0.45, 3]);
    }
    for (let y = 7; y < height * 0.84; y += 8) {
      returnWall('alloy', [x, y, -22], [24, 1.5, 3.7], [-0.28, 0, 0]);
      returnWall('warm', [x, y + 1, -21], [19, 0.82, 0.62]);
    }
    returnWall('iron', [x, height * 0.88, -24], [45, 6, 7]);
    returnWall('cold', [x, height * 0.88, -27.6], [26, 1, 0.65]);
  }
  addStabilizers(parts, track);
  tieGalleries(parts, track, layout);
  return parts;
}

export function createMeridianWorks(track, layout, atlas) {
  return buildMembers(
    meridianParts(track, layout),
    atlas,
    'Meridian galleries',
  );
}
