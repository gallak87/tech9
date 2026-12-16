import * as THREE from 'three';
import { framePoint } from '../../../track/frames.js';
import { beamTransform } from '../../../track/geometry.js';

export const transferSign = 1590;
export const portalDistances = [
  32,
  120,
  208,
  560,
  1200,
  transferSign,
  2848,
  3316,
  3690,
  4106,
];
const portalProfile = [
  [-20, -3.5],
  [-20, 10.5],
  [-13, 19],
  [13, 19],
  [20, 10.5],
  [20, -3.5],
];

export function portalBatches(track, beam = beamTransform) {
  const boards = [],
    portalFrames = [],
    portalCladding = [],
    portalCollars = [],
    portalFasteners = [],
    portalTopFins = [],
    portalBraces = [],
    parts = [];
  function batch(name, geometry, finish, entries, cast = false) {
    parts.push({ name, geometry, finish, entries, cast });
  }
  for (const distance of portalDistances) {
    const frame = track.sample(distance);
    // The portal's depth follows the road tangent even on rolled sections.
    // Split cladding exposes the darker load-bearing member at service joints.
    const portalBeam = (from, to, width, depth) => {
      const entry = beam(from, to, width, depth);
      const along = to.clone().sub(from).normalize();
      const across = along.clone().cross(frame.tangent).normalize();
      entry.quaternion.setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(across, along, frame.tangent),
      );
      return entry;
    };
    for (let i = 0; i < portalProfile.length - 1; i += 1) {
      const from = framePoint(frame, ...portalProfile[i]);
      const to = framePoint(frame, ...portalProfile[i + 1]);
      portalFrames.push(portalBeam(from, to, 0.64, 1.45));
      const span = to.clone().sub(from);
      const along = span.clone().normalize();
      const across = along.clone().cross(frame.tangent).normalize();
      const count = Math.ceil(span.length() / 2.8);
      const joint = 0.045 / span.length();
      for (let panel = 0; panel < count; panel += 1) {
        const begin = from.clone().addScaledVector(span, panel / count + joint);
        const end = from
          .clone()
          .addScaledVector(span, (panel + 1) / count - joint);
        portalCladding.push(
          portalBeam(
            begin.clone().addScaledVector(frame.tangent, -0.81),
            end.clone().addScaledVector(frame.tangent, -0.81),
            0.78,
            0.18,
          ),
        );
        for (const endpoint of [begin, end]) {
          const inset = endpoint === begin ? 0.15 : -0.15;
          for (const side of [-1, 1])
            portalFasteners.push({
              position: endpoint
                .clone()
                .addScaledVector(along, inset)
                .addScaledVector(across, side * 0.24)
                .addScaledVector(frame.tangent, -0.925),
              quaternion: frame.quaternion,
            });
        }
      }
      // Connection saddles give changes of direction a load-bearing assembly.
      if (i > 0)
        portalCollars.push(
          portalBeam(
            from.clone().addScaledVector(along, 0.04),
            from.clone().addScaledVector(along, 0.38),
            0.9,
            1.58,
          ),
        );
    }
    for (const side of [-1, 1]) {
      portalBraces.push(
        beam(
          framePoint(track.sample(distance - 7), side * 19, -3.5),
          framePoint(frame, side * 20, 10.5),
          0.36,
          0.5,
        ),
      );
      // Seat both the post and the inclined brace into the fixed shoulders.
      // The central shell opens during the induction sweep.
      for (const [at, x] of [
        [distance, 20],
        [distance - 7, 19],
      ]) {
        const base = track.sample(at);
        portalFrames.push(
          beam(
            framePoint(base, side * 16.16, -0.68),
            framePoint(base, side * x, -3.42),
            0.98,
            1.13,
          ),
        );
        portalCollars.push({
          position: framePoint(base, side * 16.35, -0.72),
          quaternion: base.quaternion,
          scale: new THREE.Vector3(1.69, 1.51, 1.86),
        });
      }
      for (const x of [9, 12.5])
        portalFrames.push(
          portalBeam(
            framePoint(frame, side * x, 19),
            framePoint(frame, side * x, 20.49),
            0.34,
            0.76,
          ),
        );
      portalTopFins.push({
        position: framePoint(frame, side * 11.1, 20.5, 1.1),
        quaternion: frame.quaternion,
      });
    }
    boards.push({
      position: framePoint(frame, 0, 19.76, -1.11),
      quaternion: frame.quaternion,
    });
  }
  batch(
    'Orbital service portals / open sky frames',
    new THREE.BoxGeometry(1, 1, 1),
    'dark',
    portalFrames,
    true,
  );
  const panelShape = new THREE.Shape();
  panelShape.moveTo(-0.46, -0.46);
  panelShape.lineTo(0.46, -0.46);
  panelShape.lineTo(0.46, 0.46);
  panelShape.lineTo(-0.46, 0.46);
  panelShape.closePath();
  const panelGeometry = new THREE.ExtrudeGeometry(panelShape, {
    depth: 0.94,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.04,
    bevelSegments: 1,
    steps: 1,
  });
  panelGeometry.translate(0, 0, -0.47);
  batch(
    'Portal titanium face plates',
    panelGeometry,
    'portalFinish',
    portalCladding,
    true,
  );
  batch(
    'Portal connection saddles',
    new THREE.BoxGeometry(1, 1, 1),
    'portalHardware',
    portalCollars,
    true,
  );
  batch(
    'Portal captive panel locks',
    new THREE.CylinderGeometry(0.056, 0.056, 0.035, 6).rotateX(Math.PI / 2),
    'portalHardware',
    portalFasteners,
  );
  batch(
    'Portal triangular stabilizers',
    new THREE.BoxGeometry(1, 1, 1),
    'titanium',
    portalBraces,
    true,
  );
  batch(
    'Split portal roof fins / open centre',
    new THREE.BoxGeometry(6.2, 0.35, 5.8),
    'ivory',
    portalTopFins,
    true,
  );
  batch(
    'Recessed advisory housings',
    new THREE.BoxGeometry(15.98, 3.08, 0.54),
    'dark',
    boards,
  );
  return parts;
}
