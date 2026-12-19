import * as THREE from 'three';
import { beveledBoxGeometry } from '@worldkit/environment/industrial/orbital';
import { framePoint } from '../../../track/frames.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createSurfaceProjector } from '../../../pickups/surface-projector.js';

// Stop the U channels before the launch bed. Low enclosed induction shoes
// take over at either end of the transfer.
export function transferBed(track, s) {
  return track.jumps.some(
    ({ takeoff, landingStart }) => s > takeoff - 96 && s < landingStart + 96,
  );
}

export function terminalHardware(track, shell) {
  const parts = [];
  const batches = new Map();
  function block(f, finish, x, y, z, w, h, d, bevel = 0, station) {
    const g = bevel
      ? beveledBoxGeometry(w, h, d, bevel)
      : new THREE.BoxGeometry(w, h, d).toNonIndexed();
    // A grazing landing belongs to its receiving rail. Only a direct hit
    // below the deck should resolve as an impact with the end structure.
    const kind = station === undefined ? 'structure' : 'rail';
    if (kind === 'rail') {
      const points = g.attributes.position;
      const route = [];
      for (let i = 0; i < points.count; i++)
        route.push(station + z + points.getZ(i), x + points.getX(i));
      g.setAttribute('roadCoord', new THREE.Float32BufferAttribute(route, 2));
    }
    g.applyQuaternion(f.quaternion);
    g.translate(...framePoint(f, x, y, z).toArray());
    const key = kind + '-' + finish;
    if (!batches.has(key)) batches.set(key, { finish, kind, batch: [] });
    batches.get(key).batch.push(g);
  }
  for (const { takeoff, landingStart } of track.jumps) {
    for (const [at, sign] of [
      [takeoff, 1],
      [landingStart, -1],
    ]) {
      const f = track.sample(at);
      const cap = new THREE.ShapeGeometry(
        new THREE.Shape(shell.map(([x, y]) => new THREE.Vector2(x, y))),
      );
      if (sign < 0) cap.rotateY(Math.PI);
      cap.applyQuaternion(f.quaternion);
      cap.translate(...framePoint(f, 0, 0, -sign * 0.55).toArray());
      parts.push({
        name: 'Transfer / recessed end diaphragm',
        geometry: cap,
        finish: 'dark',
      });

      // Ribbed end sockets and a bright full-width docking datum. The lower
      // crosshead captures the two exposed truss chords below the keel.
      const seat = (finish, x, y, z, w, h, d, r) =>
        block(f, finish, x, y, -sign * z, w, h, d, r);
      seat('portalHardware', 0, -0.57, 0.34, 34.72, 1.06, 0.65, 0.11);
      seat('cyan', 0, -0.34, 0.043, 27.8, 0.24, 0.085);
      seat('cavity', 0, -7.66, 0.67, 20.88, 1.43, 1.24, 0.16);
      for (const side of [-1, 1]) {
        seat('portalFinish', side * 9.68, -9.09, 0.65, 1.36, 4.18, 1.21, 0.12);
        seat('vermilion', side * 9.68, -9.36, 0.59, 1.42, 0.94, 1.14, 0.08);
        seat('portalFinish', side * 11, -2.07, 0.36, 3.5, 1.98, 0.59, 0.13);
        seat('vermilion', side * 10.5, -2.09, 0.13, 1.41, 2.09, 0.22, 0.05);
        for (const x of [2.22, 6.66]) {
          seat('portalHardware', side * x, -4, 0.39, 4.31, 5.84, 0.57, 0.25);
          seat('cavity', side * x, -3.93, 0.16, 3.68, 4.53, 0.21, 0.08);
          for (let row = 0; row < 5; row++)
            seat(
              row === 0 ? 'cyan' : 'dark',
              side * x,
              -2.36 - row * 0.79,
              0.08,
              3.21,
              0.39,
              0.12,
            );
        }
      }

      // A solid bolted bed, alternating ceramic shrouds and inward-facing
      // light pipes preserve the cockpit sightline through both gantries.
      for (let index = 0; index < 8; index++) {
        const station = at - sign * (6 + 12 * index);
        const frame = track.sample(station);
        for (const side of [-1, 1]) {
          const body = (finish, x, y, z, w, h, d, r) =>
            block(frame, finish, side * x, y, z, w, h, d, r, station);
          body('dark', 15.44, 0.33, 0, 1.94, 0.83, 11.82, 0.12);
          body(
            index % 2 ? 'portalFinish' : 'vermilion',
            15.5,
            1.02,
            0,
            1.67,
            1.18,
            10.93,
            0.22,
          );
          body('cavity', 14.69, 1.07, 0, 0.29, 0.75, 9.41, 0.09);
          body('cyan', 14.55, 1.08, 0, 0.1, 0.32, 8.73);
          body('portalHardware', 15.48, 1.25, -4.97, 1.84, 1.12, 0.62, 0.12);
          body('optics', 15.46, 1.64, -5.28, 1.27, 0.21, 0.11);
        }
      }
    }
  }
  for (const { finish, kind, batch } of batches.values()) {
    const name =
      kind === 'rail' ? 'Transfer / induction bank' : 'Transfer / docking face';
    parts.push({
      name: name + ' / ' + finish,
      finish,
      kind,
      geometry: mergeGeometries(batch),
    });
    for (const part of batch) part.dispose();
  }
  return parts;
}

export function runwayMarkings(track, deck) {
  const projector = createSurfaceProjector(track, [
    { geometry: deck, matrixWorld: new THREE.Matrix4() },
  ]);
  const lamps = [],
    stripes = [],
    ceramic = [];
  function bar(batch, x, s, w, d) {
    batch.push([
      [x - w / 2, s - d / 2],
      [x + w / 2, s - d / 2],
      [x + w / 2, s + d / 2],
      [x - w / 2, s + d / 2],
    ]);
  }
  for (const { takeoff: t, landingStart: r } of track.jumps) {
    for (const side of [-1, 1]) {
      // The launch assembly tightens to three luminous arrows past the pad.
      for (let i = 0; i < 3; i++) {
        const s = t - 36 + i * 10,
          x = 7.4 - i * 1.4;
        const fin = (s, length) => [
          [side * 12, s],
          [side * x, s + 4],
          [side * x, s + 4 + length],
          [side * 12, s + length],
        ];
        stripes.push(fin(s, 2.82));
        lamps.push(fin(s + 3.3, 0.62));
      }
      for (let i = 0; i < 6; i++) {
        bar(
          i % 2 ? stripes : ceramic,
          side * (1.3 + i * 2.12),
          t - 3.4,
          1.52,
          3.6,
        );
        bar(ceramic, side * (1.3 + i * 2.12), r + 5.55, 1.42, 8.5);
      }
      for (let i = 0; i < 7; i++) {
        bar(lamps, side * 12.38, t - 91 + i * 13, 0.63, 7);
        bar(lamps, side * 12.38, r + 17 + i * 12, 0.63, 7);
        bar(i % 2 ? stripes : ceramic, side * 10.42, r + 17 + i * 12, 1.7, 5.5);
      }
    }
    bar(lamps, 0, t - 0.74, 26.4, 0.73);
    bar(lamps, 0, r + 0.57, 26.4, 0.72);
  }
  try {
    return {
      cyan: projector.geometry(lamps, 0.037),
      vermilion: projector.geometry(stripes, 0.037),
      ceramic: projector.geometry(ceramic, 0.037),
    };
  } finally {
    projector.dispose();
  }
}
