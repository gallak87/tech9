import * as T from 'three';
import { horizontalFrame, matrixAt, UP } from './geometry.js';

// Turn the open orbit toward the bank. The glass follows the inside cheek
// while the jaw slopes beneath it to receive both forks all the way through.
export function skullPlacement(track) {
  const start = track.sample(track.landmarks.skullStart).position.clone();
  const end = track.sample(track.landmarks.skullEnd).position.clone();
  const forward = end.clone().sub(start).normalize();
  const right = UP.clone().cross(forward).normalize();
  const up = forward.clone().cross(right).normalize();
  const quaternion = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(right, up, forward),
  );
  quaternion.multiply(
    new T.Quaternion().setFromEuler(new T.Euler(0, -0.08, 0.42)),
  );
  const scale = new T.Vector3(2.5, 2.15, (start.distanceTo(end) + 10) / 300);
  start.addScaledVector(right, 5).addScaledVector(up, -30);
  return {
    position: start,
    quaternion,
    scale,
    matrix: matrixAt(start, scale, quaternion),
  };
}

export function sandfallAnchors(track) {
  return [
    [track.landmarks.sandfall - 40, -108, 68],
    [track.landmarks.sandfall + 92, -112, 97],
    [track.landmarks.skullStart - 176, -132, 122],
    [track.landmarks.skullEnd - 272, 115, 77],
  ];
}

export function buildFossilPlacements(track, survey) {
  const placements = {
    skull: [skullPlacement(track).matrix],
    scapula: [],
    rib: [],
    rib_1: [],
    rib_2: [],
    outcrop: [],
    outcrop_1: [],
    vertebra: [],
    vertebra_1: [],
    vertebra_2: [],
    dune: [],
    dune_1: [],
    sandfall: [],
  };
  // The first two entries in each family are the actual physical apertures.
  // Open-topped remnants at the near end leave room for high arrivals.
  for (const jump of track.jumps) {
    for (const [s, name, w, h, d] of [
      [jump.takeoff - 27, 'vertebra', 1.56, 1.51, 1.02],
      [jump.landingStart + 40, 'vertebra_1', 1.42, 1.26, 1.2],
      [jump.landingEnd - 26, 'vertebra_2', 1.67, 1.44, 1.27],
    ]) {
      const frame = track.sample(s);
      const position = frame.position.clone().addScaledVector(frame.up, -8.5);
      placements[name].push(
        matrixAt(position, new T.Vector3(w, h, d), frame.quaternion),
      );
    }
  }

  // The crest changes the viewing angle along one rake of enormous ribs.
  // The longest lies beyond the road. Its broken neighbours straddle the
  // approach. The return passes through the lee of a single tilted blade.
  for (const [s, lateral, name, w, h, d, lean, yaw, burial = 8] of [
    [324, -24, 'rib_2', 1.45, 1.04, 1.23, -0.12, 0.16],
    [1285, 12, 'rib', 1.56, 2.25, 2.24, 0.06, -0.26, 66],
    [1780, 10, 'rib_2', 3.12, 2.58, 3.8, -0.07, -0.17],
    [2020, 34, 'rib_1', 3.42, 3.06, 4.13, -0.05, -0.1],
    [2280, -69, 'rib', 3.12, 2.8, 3.55, 0.12, 0.02],
    [4890, -12, 'rib_2', 1.48, 1.3, 1.46, 0.21, -0.21],
    [5430, 24, 'rib', 1.84, 1.64, 1.74, -0.18, 0.19],
    [6510, 10, 'rib_1', 1.92, 2.46, 1.53, 0.13, 0.08],
    [9500, -13, 'rib_2', 1.7, 3.08, 1.33, -0.23, 0.15],
    [9720, -6, 'rib', 1.39, 1.82, 1.2, -0.19, -0.09],
    [10760, 30, 'rib_1', 2.34, 1.95, 2.3, 0.12, -0.07],
  ]) {
    const frame = horizontalFrame(track, s);
    const position = frame.position.addScaledVector(frame.right, lateral);
    const rotation = frame.quaternion.multiply(
      new T.Quaternion().setFromEuler(new T.Euler(lean, yaw, 0)),
    );
    const scale = new T.Vector3(w, h, d);
    const bases = [
      [-91, -37, 8],
      [98, -39, 15],
    ].map(([x, y, z]) =>
      new T.Vector3(x, y, z).multiply(scale).applyQuaternion(rotation),
    );
    position.y = Math.min(
      position.y - burial,
      ...bases.map(
        (root) =>
          survey.heightAt(position.x + root.x, position.z + root.z) -
          root.y -
          14,
      ),
    );
    placements[name].push(matrixAt(position, scale, rotation));
  }

  // One pierced shoulder blade leans across the sky on the inverted climb.
  // Its narrow root sits in the high dune beyond the grazer's dive.
  const ridge = horizontalFrame(track, 8780);
  const root = ridge.position.addScaledVector(ridge.right, 316);
  root.y = survey.heightAt(root.x, root.z) - 135;
  placements.scapula.push(
    matrixAt(
      root,
      new T.Vector3(3.9, 4.42, 5.2),
      ridge.quaternion.multiply(
        new T.Quaternion().setFromEuler(new T.Euler(0.08, 0.98, 0.22)),
      ),
    ),
  );

  // Fractured shoulder plates and half-buried remains give the open dunes
  // a close foreground without blocking the southern dune orbits.
  for (const [s, lateral, name, w, h, d, lean, yaw, burial] of [
    [81, 240, 'scapula', 1.36, 1.46, 1.7, -0.18, 0.42, 32],
    [555, -373, 'rib_1', 1.64, 1.47, 1.92, 0.12, -0.31, 52],
    [925, 212, 'scapula', 1.12, 0.91, 1.27, 0.12, 0.61, 25],
    [3940, -362, 'rib', 1.78, 1.95, 1.52, -0.45, 0.22, 40],
    [4430, 315, 'vertebra', 1.36, 1.63, 1.84, 0.11, -0.23, 42],
    [5130, -239, 'scapula', 1.18, 1.39, 1.44, -0.17, 0.64, 30],
    [6050, -333, 'rib_2', 1.52, 1.63, 1.51, 0.34, -0.38, 105],
    [7740, 360, 'rib', 1.82, 1.35, 1.69, 0.35, -0.32, 46],
    [10070, -321, 'vertebra', 1.61, 1.73, 1.49, 0.12, -0.36, 32],
    [11430, 324, 'rib_2', 1.66, 2.12, 1.85, 0.15, 0.16, 46],
  ]) {
    const frame = horizontalFrame(track, s);
    const position = frame.position.addScaledVector(frame.right, lateral);
    if (!survey.clears(position, w * 119)) continue;
    position.y = survey.heightAt(position.x, position.z) - burial;
    const rotation = frame.quaternion.multiply(
      new T.Quaternion().setFromEuler(
        new T.Euler(lean, yaw, Math.sign(lateral) * 0.13),
      ),
    );
    placements[name].push(matrixAt(position, new T.Vector3(w, h, d), rotation));
  }
  for (const [s, lateral, height] of sandfallAnchors(track)) {
    const frame = horizontalFrame(track, s);
    const position = frame.position
      .clone()
      .addScaledVector(frame.right, lateral)
      .addScaledVector(UP, height);
    // The 30 m-wide skirt spreads over sloping terrain. Sample the entire
    // footprint so even its lowest hem meets the receiving bed.
    let floor = Infinity;
    for (const x of [-16, 0, 16])
      for (const z of [-14, 0, 14]) {
        const p = position
          .clone()
          .addScaledVector(frame.right, x)
          .addScaledVector(frame.forward, z);
        floor = Math.min(floor, survey.heightAt(p.x, p.z));
      }
    const drop = position.y - floor + 3;
    placements.sandfall.push(
      matrixAt(
        position,
        new T.Vector3(1.03, Math.max(0.8, drop / 80), 1.03),
        frame.quaternion,
      ),
    );
  }
  return placements;
}
