import * as T from 'three';
import { framePoint } from '../../../track/frames.js';
import { beamTransform } from '../../../track/geometry.js';
import { declareCollisionSolid } from '../../../physics/solid-metadata.js';
import { foundationContacts } from './grounding.js';

const ivory = 0xe1dfd4,
  alloy = 0x63829b,
  steel = 0x294566,
  keel = 0x142944,
  bronze = 0xb76230;
const amber = new T.Color(3.1, 1.16, 0.19);
const cue = new T.Color(0.005, 2.15, 1.02);
const silver = new T.Color(1.3, 1.86, 2.4);

// One matrix recipe for the welded hardware and the physical uprights.
// Batches are cut by function so that distant marker lamps stay visible.
function fittings(tapered = false) {
  const frame = [],
    lamps = [];
  function add(matrix, colour) {
    const bucket = colour.isColor ? lamps : frame;
    bucket.push([matrix, colour]);
  }
  function piece(centre, rotation, width, height, depth, colour) {
    add(
      new T.Matrix4().compose(
        centre,
        rotation,
        new T.Vector3(width, height, depth),
      ),
      colour,
    );
  }
  function beam(a, b, width, depth, colour) {
    const { position, quaternion, scale } = beamTransform(a, b, width, depth);
    add(new T.Matrix4().compose(position, quaternion, scale), colour);
  }
  function batch(name, addMesh, solid = true) {
    for (const [instances, lit] of [
      [frame, false],
      [lamps, true],
    ]) {
      if (!instances.length) continue;
      const id = name + (lit ? '-lamps' : '');
      const mesh = addMesh(id, instances.length, lit, tapered);
      if (!mesh) continue;
      const tint = new T.Color();
      instances.forEach(([m, c], i) => {
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, tint.set(c));
      });
      mesh.computeBoundingBox();
      declareCollisionSolid(
        mesh,
        !lit && solid ? { id, kind: 'structure' } : false,
      );
    }
  }
  return { piece, beam, batch };
}

function fixture(frame, offset, rig, side) {
  const at = (out, y, z = 0) =>
    framePoint(frame, side * (offset + out), y).addScaledVector(
      frame.tangent,
      z,
    );
  return {
    box: (x, y, z, w, h, d, tint) =>
      rig.piece(at(x, y, z), frame.quaternion, w, h, d, tint),
    bar(a, b, w, d, tint) {
      const axis = new T.Vector3(
        side * (b[0] - a[0]),
        b[1] - a[1],
        b[2] - a[2],
      );
      const rotation = new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        axis.clone().normalize(),
      );
      rig.piece(
        at(...a).lerp(at(...b), 0.5),
        frame.quaternion.clone().multiply(rotation),
        w,
        axis.length(),
        d,
        tint,
      );
    },
    at,
  };
}

function apertures(track, addMesh) {
  const ties = fittings(),
    half = track.width / 2;
  for (const [start, end] of track.supportedRuns) {
    const bays = Math.ceil((end - start) / 36);
    for (let i = 0; i < bays; i++) {
      const f = track.sample(start + ((end - start) * (i + 0.5)) / bays);
      ties.piece(
        framePoint(f, 0, -1.57),
        f.quaternion,
        track.width - 1,
        1.65,
        1.21,
        steel,
      );
      ties.piece(
        framePoint(f, 0, -0.89),
        f.quaternion,
        track.width - 1,
        0.34,
        1.53,
        alloy,
      );
      for (const side of [-1, 1]) {
        const q = fixture(f, half, ties, side);
        q.bar([-1, -3, 0], [-11, -1.57, 0], 0.91, 0.97, steel);
        q.box(-1, -3.19, 0, 3.2, 1.6, 2.13, keel);
        q.box(-1, -3.55, 0, 3.44, 0.33, 2.28, bronze);
      }
    }
  }
  ties.batch('transoms', addMesh);
}

function lights(track, addMesh) {
  const h = track.width / 2;
  const signals = fittings(),
    lenses = fittings();
  for (const [start, end] of track.supportedRuns) {
    const n = Math.ceil((end - start) / 44);
    for (let i = 0; i < n; i++) {
      const s = start + ((end - start) * (i + 0.5)) / n;
      // Leave a clear sightline to each cut warning on the same chord.
      if (track.cutGates?.some((gate) => Math.abs(s - gate) < 8)) continue;
      if (
        track.jumps.some((j) => s > j.takeoff - 175 && s < j.landingStart + 230)
      )
        continue;
      const f = track.sample(s);
      for (const side of [-1, 1]) {
        const q = fixture(f, h, signals, side);
        const surf = track.currents?.some(
          (c) => c.side === side && s >= c.start && s <= c.end,
        );
        const c = surf ? cue : amber;
        // A low triangular shoe is seated on the continuous outer chord.
        q.box(1.63, -0.58, 0, 1.56, 1.26, 3.04, steel);
        q.box(1.9, 0.26, 0, 1.21, 0.58, 2.6, bronze);
        q.bar([1.95, 0, -0.26], [2.68, 3.86, 1.65], 1.21, 1.09, keel);
        const detail = fixture(f, h, lenses, side);
        detail.bar([1.47, 0.52, 0.05], [2.07, 3.73, 1.58], 0.23, 0.89, ivory);
        detail.bar([2.56, 0.47, 0.03], [3.16, 3.7, 1.55], 0.24, 1.25, alloy);
        detail.box(2.25, 1.14, 0.33, 1.48, 0.4, 1.4, bronze);
        detail.box(2.57, 3.18, 1.29, 1.45, 0.22, 1.46, ivory);
        q.bar([1.68, 1, -0.42], [2.23, 3.52, 0.85], 0.48, 0.42, c);
        q.box(2.63, 3.97, 1.59, 1.47, 0.33, 1.39, keel);
        q.box(2.63, 4.24, 1.59, 0.89, 0.24, 1.02, c);
      }
    }
  }
  signals.batch('edge-scanners', addMesh);
  lenses.batch('scan-heads', addMesh, false);
}

// Pilot lights stand outside the magnetic width. Each transfer has two
// projected fans of stays seated on the approach, never over the gap.
function towers(track, addMesh) {
  const rig = fittings(),
    details = fittings(),
    h = track.width / 2;
  for (const jump of track.jumps)
    for (const arrival of [false, true]) {
      const anchor = arrival ? jump.landingStart : jump.takeoff,
        sign = arrival ? 1 : -1;
      const f = track.sample(anchor),
        c = arrival ? cue : amber;
      const height = arrival ? 43 : 21;
      const base = framePoint(f, 0, -2.98).addScaledVector(
        f.tangent,
        sign * 2.5,
      );
      rig.piece(base, f.quaternion, track.width + 2.8, 5.28, 5, keel);
      const lip = fixture(f, 0, details, 1);
      lip.box(0, -4.87, sign * 0.16, track.width - 1, 0.73, 0.36, alloy);
      lip.box(0, -1.12, sign * 0.16, track.width - 1, 0.32, 0.4, ivory);
      for (let i = -4; i <= 4; i++) {
        lip.box(i * 5.38, -2.95, sign * 0.16, 5, 2.65, 0.39, steel);
        lip.box(i * 5.38, -2.94, sign * 0.14, 4.34, 1.35, 0.46, keel);
        lip.box(i * 5.38, -2.94, sign * 0.09, 3.91, 0.51, 0.54, c);
      }
      for (const side of [-1, 1]) {
        const { box, bar, at } = fixture(f, h, rig, side);
        const bracing = fixture(f, h, details, side);
        // Reinforced cliff fascia, braced back to the cantilever.
        box(4.16, -3, sign * 5.5, 8.9, 4.3, 11, steel);
        box(4.5, -0.71, sign * 5.5, 7.88, 0.42, 10.6, ivory);
        box(3.43, -7.46, sign * 5.3, 5.92, 6.4, 7.62, keel);
        bar([4.8, -9, sign * 5], [-0.46, -2.8, sign * 33], 2.62, 2.3, alloy);
        bracing.bar(
          [3.5, -8.7, sign * 2.7],
          [-8, -4.1, sign * 2.7],
          1.9,
          2.67,
          steel,
        );
        bracing.box(4.2, -2.7, sign * 0.04, 7.8, 2.08, 0.33, alloy);
        for (const x of [1.8, 4.2, 6.6])
          bracing.box(x, -2.7, -sign * 0.07, 1.11, 1.45, 0.47, c);
        const tip = height * 0.264;
        const z = sign * 6;
        bar([4.12, -0.6, z], [tip + 4.12, height, z], 4, 4.4, keel);
        bar([6.4, -0.55, z], [tip + 6.4, height + 1, z], 1.29, 4.7, ivory);
        bar([2.1, -0.55, z], [tip + 2.1, height, z], 0.86, 5.0, alloy);
        for (const front of [-1, 1]) {
          const face = z + front * 2.28;
          bracing.bar(
            [2.56, 0.19, face],
            [tip + 2.56, height - 0.27, face],
            0.31,
            0.67,
            bronze,
          );
          bracing.bar(
            [5.73, 0.19, face],
            [tip + 5.73, height - 0.27, face],
            0.42,
            0.51,
            ivory,
          );
          for (let y = 3; y < height - 1; y += 3.82)
            bracing.box(
              4.12 + (tip * y) / height,
              y,
              face + front * 0.21,
              3.43,
              0.15,
              0.23,
              keel,
            );
          bar(
            [4.12, 0.43, face],
            [tip + 4.12, height - 0.24, face],
            2.18,
            0.45,
            c,
          );
          for (const fraction of [0.23, 0.77]) {
            const y = height * fraction;
            box(4.12 + tip * fraction, y, face, 5.4, 0.8, 1, steel);
          }
        }
        box(tip + 4.37, height, z, 5.4, 1.7, 5.11, bronze);
        box(tip + 4.65, height + 1.38, z, 4.5, 1.18, 4.63, silver);
        bar([5.4, height * 0.21, z], [12, height * 0.55, z], 1.25, 2.89, alloy);
        bar([12, height * 0.55, z], [10.61, -3, z], 0.83, 1.57, steel);
        bar([10.61, -3, z], [5, -6, z], 1.74, 2.87, steel);
        // Stays in the straight run aim outboard to clear extended wings.
        for (const ds of [32, 52, 72, 92]) {
          const ff = track.sample(anchor + sign * ds);
          const socket = fixture(ff, h, rig, side);
          socket.box(1.82, -0.5, 0, 2.3, 1.9, 3.14, steel);
          socket.box(2.2, 0.63, 0, 1.17, 0.75, 2.52, bronze);
          rig.beam(
            at(5.8 + (tip * ds) / 100, (height * ds) / 100, z),
            socket.at(2.25, 0.28),
            0.33,
            0.33,
            alloy,
          );
        }
        for (const ds of [27, 54, 81, 108, 135, 162]) {
          const ff = track.sample(anchor + sign * ds);
          const q = fixture(ff, h, rig, side);
          const y = arrival ? 7.6 : 5.8;
          q.box(1.71, -0.57, 0, 2.1, 1.65, 4.85, keel);
          q.box(2, 1.1, 0, 1.36, 2.4, 2.2, bronze);
          q.bar([2, 1, 0], [3.37, y, 0], 1.34, 1.42, arrival ? keel : ivory);
          q.bar([2, 1.65, -0.86], [3.37, y, -0.86], 0.96, 0.36, c);
          q.box(3.37, y + 0.38, 0, 1.55, 0.98, 1.6, c);
          const housing = fixture(ff, h, details, side);
          housing.box(3.37, y - 0.24, 0, 1.86, 0.45, 1.96, steel);
          housing.box(3.37, y + 0.99, 0, 1.88, 0.39, 1.94, keel);
          housing.box(2.74, y * 0.61, 0, 1.61, 0.41, 1.95, alloy);
          housing.box(2.25, 2.17, 0, 1.73, 0.36, 1.91, bronze);
        }
      }
    }
  rig.batch('transfer-gantries', addMesh);
  details.batch('transfer-housings', addMesh, false);
}

export function addRigging(track, addMesh, shape) {
  towers(track, addMesh);
  if (shape) return;
  apertures(track, addMesh);
  lights(track, addMesh);
}

export function addPiers(track, terrain, addMesh) {
  const contacts = foundationContacts(track, terrain);
  const rig = fittings(),
    sockets = fittings(true),
    sleeves = fittings();
  const up = new T.Vector3(0, 1, 0);
  for (const { head, station, hit, normal, side, wall } of contacts) {
    const f = track.sample(station);
    const yaw = new T.Quaternion().setFromAxisAngle(
      up,
      Math.atan2(f.tangent.x, f.tangent.z),
    );
    const foot = new T.Quaternion().setFromUnitVectors(up, normal);
    const socketAt = (height) => hit.clone().addScaledVector(normal, height);
    sockets.piece(hit, foot, 18, 7.7, 18, steel);
    sockets.piece(socketAt(3.31), foot, 14.46, 1.84, 14.46, bronze);
    sockets.piece(socketAt(4.76), foot, 11.36, 1.67, 11.36, keel);
    const axis = hit.clone().sub(head).normalize();
    if (wall) {
      const collar = head.clone().addScaledVector(axis, 4.2);
      const orientation = new T.Quaternion().setFromUnitVectors(up, axis);
      rig.beam(head, hit, 1.79, 1.79, alloy);
      sleeves.piece(collar, orientation, 4.25, 4.65, 4.25, keel);
      sleeves.piece(
        collar.clone().addScaledVector(axis, 1.55),
        orientation,
        4.38,
        0.83,
        4.38,
        bronze,
      );
      for (const offset of [-11, 11]) {
        const hold = framePoint(
          track.sample(station + offset),
          side * (track.width / 2 - 0.75),
          -2.71,
        );
        rig.beam(hold, hit, 0.56, 0.56, ivory);
      }
      continue;
    }
    const forward = new T.Vector3(f.tangent.x, 0, f.tangent.z).normalize();
    const knee = head.clone().addScaledVector(up, -7);
    rig.piece(knee, yaw, 6.6, 4.9, 10.2, steel);
    rig.piece(
      knee.clone().addScaledVector(up, -0.1),
      yaw,
      6.9,
      1.19,
      10.6,
      bronze,
    );
    rig.beam(knee, head, 3.6, 4, alloy);
    const neck = knee.clone().lerp(hit, 0.26);
    const boot = knee.clone().lerp(hit, 0.72);
    for (const centre of [neck, boot]) {
      sleeves.piece(centre, yaw, 5.36, 3.36, 10.31, keel);
      sleeves.piece(
        centre.clone().addScaledVector(up, 0.71),
        yaw,
        5.74,
        0.61,
        10.83,
        alloy,
      );
      sleeves.piece(
        centre.clone().addScaledVector(up, -1),
        yaw,
        5.74,
        0.8,
        10.83,
        bronze,
      );
    }
    for (const offset of [-14, 14]) {
      const hold = framePoint(
        track.sample(station + offset),
        side * (track.width / 2 - 0.86),
        -2.81,
      );
      sleeves.beam(hold, neck, 1.39, 1.42, steel);
    }
    for (const side of [-1, 1]) {
      const leg = forward.clone().multiplyScalar(side * 3.1);
      rig.beam(knee.clone().add(leg), hit.clone().add(leg), 2.9, 2.9, steel);
    }
    const count = Math.ceil((knee.y - hit.y) / 16);
    for (let j = 0; j < count; j++) {
      const sign = j % 2 === 0 ? 1 : -1;
      const a = knee.clone().lerp(hit, j / count);
      const b = knee.clone().lerp(hit, (j + 1) / count);
      rig.beam(
        a.addScaledVector(forward, 3 * sign),
        b.addScaledVector(forward, -3 * sign),
        1.4,
        1.52,
        alloy,
      );
    }
  }
  rig.batch('foundation-stays', addMesh);
  sockets.batch('rock-sockets', addMesh);
  sleeves.batch('bridge-bearings', addMesh, false);
  return contacts;
}
