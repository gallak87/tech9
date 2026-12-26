import * as THREE from 'three';
import { framePoint } from '../../../track/frames.js';
import { beamTransform } from '../../../track/geometry.js';

// The first gate is beyond the dock so the lift reads from the grid.
// Read the transfers on approach, and leave both flight corridors open.
export function orbitalPortals(track) {
  return [
    ...[620, 1270, 2080, 5710, 8300].map((distance) => ({
      distance,
      preview: distance + 35,
    })),
    ...track.jumps.map(({ takeoff }) => ({
      distance: takeoff - 180,
      preview: takeoff,
    })),
  ];
}

// Far-board offsets keep the entire housing beyond the road edges.
// The same placements feed the sign atlas and collision collection.
export function orbitalGuidance(track) {
  return [
    ['brake-right', 7420, 1, 0, 7910],
    ['wallride', 4800, 1, 1, 5260],
    ['dive', 1020, -1, 2, 1560],
    ...[7740, 7780, 7820, 8200, 8240, 8280].map((distance) => [
      'right-chevron',
      distance,
      1,
      3,
      distance < 8000 ? 7910 : 8510,
    ]),
  ].map(([kind, distance, side, row, hazardDistance]) => ({
    kind,
    distance,
    side,
    row,
    hazardDistance,
    lateral: side * (track.width / 2 + 5.3),
    width: row === 3 ? 4.3 : 7.2,
    height: row === 3 ? 2.2 : 4.3,
    up: row === 3 ? 3.8 : 7.4,
  }));
}

export function portalBatches(track, beam = beamTransform) {
  const half = track.width / 2;
  const portalProfile = [
    [-half - 6, -3.5],
    [-half - 6, 10.5],
    [-half + 1, 19],
    [half - 1, 19],
    [half + 6, 10.5],
    [half + 6, -3.5],
  ];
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
  for (const { distance } of orbitalPortals(track)) {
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
      const count = Math.ceil(span.length() / 4.2);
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
        for (const side of [-1, 1])
          portalFasteners.push({
            position: begin
              .clone()
              .addScaledVector(along, 0.15)
              .addScaledVector(across, side * 0.24)
              .addScaledVector(frame.tangent, -0.925),
            quaternion: frame.quaternion,
          });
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
          framePoint(track.sample(distance - 7), side * (half + 5), -3.5),
          framePoint(frame, side * (half + 6), 10.5),
          0.36,
          0.5,
        ),
      );
      // Seat both the post and the inclined brace into the fixed shoulders.
      // The central shell opens during the induction sweep.
      for (const [at, x] of [
        [distance, half + 6],
        [distance - 7, half + 5],
      ]) {
        const base = track.sample(at);
        portalFrames.push(
          beam(
            framePoint(base, side * (half + 2.16), -0.68),
            framePoint(base, side * x, -3.42),
            0.98,
            1.13,
          ),
        );
        portalCollars.push({
          position: framePoint(base, side * (half + 2.35), -0.72),
          quaternion: base.quaternion,
          scale: new THREE.Vector3(1.69, 1.51, 1.86),
        });
      }
      for (const x of [13.5, 17])
        portalFrames.push(
          portalBeam(
            framePoint(frame, side * x, 19),
            framePoint(frame, side * x, 20.49),
            0.34,
            0.76,
          ),
        );
      portalTopFins.push({
        position: framePoint(frame, side * 15.6, 20.5, 1.1),
        quaternion: frame.quaternion,
      });
    }
    boards.push({
      position: framePoint(frame, 0, 20.28, -1.11),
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
    new THREE.BoxGeometry(0.12, 0.12, 0.04),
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
    new THREE.BoxGeometry(24.4, 4.6, 0.54),
    'dark',
    boards,
  );
  const cases = [],
    supports = [];
  for (const { distance, lateral, side, up, width, height } of orbitalGuidance(
    track,
  )) {
    const f = track.sample(distance);
    function box(batch, x, y, z, w, h, d) {
      batch.push({
        position: framePoint(f, x, y, z),
        quaternion: f.quaternion,
        scale: new THREE.Vector3(w, h, d),
      });
    }
    box(cases, lateral, up, 0, width + 0.2, height + 0.2, 0.28);
    box(supports, side * (half + 4.6), up / 2, 0.08, 0.28, up + 0.8, 0.33);
    box(supports, side * (half + 4), -0.43, 0, 2.8, 0.38, 1.05);
  }
  batch(
    'Advance guidance board edge cases',
    new THREE.BoxGeometry(),
    'dark',
    cases,
  );
  batch(
    'Guidance board masts and docking feet',
    new THREE.BoxGeometry(),
    'underframe',
    supports,
  );
  return parts;
}
