import * as T from 'three';
import {
  createRadiatorFeather,
  createWorksRailLamp,
} from '@worldkit/environment/industrial';
import { framePoint } from '../../../track/frames.js';
import { HINGE_PITCH } from './finish.js';

// Radiators are fixed to the curbs. Each broad copper leaf turns out from a
// narrow bearing. The lamp and clamp are on the inside of that same bearing.
export function addRadiatorHardware({
  track,
  colors,
  box,
  beam,
  instance,
  settings,
}) {
  const { graphite, copper, alloy, amber, mint } = colors;
  const half = track.width / 2;
  const feather = createRadiatorFeather(settings.quality === 'low' ? 1 : 2);
  const lamps = createWorksRailLamp();
  const swivel = new T.Quaternion().setFromAxisAngle(
    new T.Vector3(0, 1, 0),
    Math.PI,
  );
  const mount = new T.Object3D();
  const inCover = (s) =>
    track.thermalZones.some(
      (z) => s >= z.start && s < z.end && z.kind !== 'cooling',
    );
  for (let s = 10, i = 0; s < track.length - 4; s += HINGE_PITCH, i++) {
    const frame = track.sample(s);
    const jump = track.jumps.find(
      (j) => s >= j.takeoff - 310 && s <= j.landingEnd,
    );
    const opening = jump && s > jump.takeoff - 6 && s < jump.landingStart + 6;
    const cool = inCover(s) || jump;
    const pitch = Math.abs(frame.tangent.y);
    for (const side of [-1, 1]) {
      if (opening && side > 0) continue;
      mount.quaternion.copy(frame.quaternion);
      if (side < 0) mount.quaternion.multiply(swivel);
      mount.position.copy(
        framePoint(frame, side * (half + 0.78), jump ? -0.61 : 0.12),
      );
      mount.scale.set(
        jump ? 1 : 1.36 + pitch,
        jump ? 0.76 : 1.54 + pitch * 0.6,
        1,
      );
      mount.updateMatrix();
      instance(
        'Helion / copper radiator leaves',
        copper,
        mount.matrix.clone(),
        null,
        feather,
      );
      box(
        'Hinge root',
        graphite,
        frame,
        [side * (half + 1.18), -0.37, 0],
        [1.75, 1.55, 8.85],
      );
      if (i % 2 === 0) {
        box(
          'Insulating clamp',
          alloy,
          frame,
          [side * (half + 0.69), 0.61, -3.5],
          [1.21, 0.81, 0.95],
        );
      }
      mount.position.copy(framePoint(frame, side * (half + 0.31), 0.46));
      mount.scale.set(1, 0.97, 1.25);
      mount.updateMatrix();
      const cold = (cool && side < 0) || (jump && s >= jump.landingStart);
      for (const { kind, geometry } of lamps) {
        const led = kind === 'fixture';
        const material = led
          ? cold
            ? mint
            : amber
          : kind === 'steel'
            ? copper
            : graphite;
        instance(
          'Hinge / ' + (led ? (cold ? 'cold return' : 'sunward') : kind),
          material,
          mount.matrix.clone(),
          null,
          geometry,
        );
      }
    }
    if (!jump && i % 4 === 0) {
      box(
        'Lower cassette saddle',
        alloy,
        frame,
        [0, -4.1, 0],
        [half * 2 - 4, 2.4, 4],
      );
      for (const side of [-1, 1]) {
        beam(
          'Helion cantilever truss roots',
          copper,
          framePoint(frame, 0, -11),
          framePoint(frame, side * (half - 4), -4),
          2,
          2.8,
        );
      }
      box('Thermal blanket collar', graphite, frame, [0, -8, 0], [6, 9, 6]);
    }
  }
}
