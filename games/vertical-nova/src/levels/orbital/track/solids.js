import * as THREE from 'three';
import { boxProfile, beamTransform } from '../../../track/geometry.js';
import { framePoint } from '../../../track/frames.js';
import { containmentGeometry } from './containment.js';
import { createLatticeLayout, maskedSweepGeometry } from './lattice.js';
import { deckStep, orbitalSweep } from './sweep.js';
import { terminalHardware } from './transfer.js';
import { portalBatches } from './portals.js';

export function orbitalStructure(track, lattice) {
  const half = track.width / 2;
  const shell = [
    [half + 3.4, -0.03],
    [half + 3.4, -1.6],
    [half - 1.9, -3.8],
    [9, -7.1],
    [-9, -7.1],
    [-half + 1.9, -3.8],
    [-half - 3.4, -1.6],
    [-half - 3.4, -0.03],
  ];
  // The shoulder closes the bottom of each curb.
  const curbProfile = (side) => {
    const [a, b, c, d] = boxProfile(side * (half + 0.35), 0.19, 0.45, 0.38);
    return [d, a, b, c];
  };
  const sides = [-1, 1].map((side) => ({
    side,
    shoulder: orbitalSweep(track, [
      [side * (half + 1.7) - 1.68, 0.013],
      [side * (half + 1.7) + 1.68, 0.013],
    ]),
    curb: orbitalSweep(track, curbProfile(side)),
    longeron: orbitalSweep(track, boxProfile(side * 9.9, -7, 0.45, 0.55), {
      step: 12,
    }),
  }));
  return {
    deck: orbitalSweep(
      track,
      [
        [-half, 0],
        [half, 0],
      ],
      { uvScale: 12, transverseStep: deckStep },
    ),
    shell: maskedSweepGeometry(track, shell, lattice, false, { uvScale: 24 }),
    keel: maskedSweepGeometry(
      track,
      boxProfile(0, -7.8, 12.5, 1.35),
      lattice,
      false,
    ),
    guards: containmentGeometry(track),
    lenses: containmentGeometry(track, true),
    sides,
    terminal: terminalHardware(track, shell),
  };
}

// Each trestle meets the actual deck ends. Short end bays close the paired
// lower chords under the bearing, leaving the space between decks open.
export function orbitalTrusses(track, beam = beamTransform) {
  const trusses = [];
  for (const [start, end] of track.supportedRuns) {
    for (let s = start; s < end - 0.001;) {
      const next = Math.min((Math.floor(s / 30) + 1) * 30, end);
      const a = track.sample(s === start && s > 0 ? s + 0.48 : s);
      const b = track.sample(
        next === end && end < track.length ? next - 0.48 : next,
      );
      for (const side of [-1, 1]) {
        const at = (f, y) => framePoint(f, side * 9.7, y);
        trusses.push(
          beam(at(a, -7.35), at(b, -10.8), 0.42, 0.5),
          beam(at(a, -10.8), at(b, -7.35), 0.42, 0.5),
          beam(at(a, -10.8), at(b, -10.8), 0.52, 0.62),
        );
      }
      s = next;
    }
  }
  return trusses;
}

export function addBlockoutStructure(track, add) {
  const half = track.width / 2;
  const surface = add(
    'Bare running surface',
    orbitalSweep(
      track,
      [
        [-half, 0],
        [half, 0],
      ],
      { step: 4, transverseStep: deckStep },
    ),
    'deck',
  );
  add(
    'Visible slab sides and underside',
    orbitalSweep(
      track,
      [
        [half, 0],
        [half, -2.6],
        [-half, -2.6],
        [-half, 0],
      ],
      { step: 4 },
    ),
    'structure',
  );
  for (const side of [-1, 1]) {
    add(
      'Simple safety rail',
      orbitalSweep(track, boxProfile(side * (half + 0.4), 0.65, 0.65, 1.3), {
        step: 3,
      }),
      'rail',
    );
  }

  for (const { takeoff, landingStart } of track.jumps) {
    for (const s of [takeoff, landingStart]) {
      const frame = track.sample(s);
      const cap = new THREE.PlaneGeometry(track.width, 2.6);
      if (s === landingStart) cap.rotateY(Math.PI);
      cap.applyQuaternion(frame.quaternion);
      cap.translate(...framePoint(frame, 0, -1.3).toArray());
      add('Slab end', cap, 'structure');
    }
  }
  return surface;
}

// Physical support follows the full magnetic field across visual lattice
// slots. Only the transfers interrupt support. No renderer needed for physics.
export function buildOrbitalSolids(track, { shape = false } = {}) {
  const group = new THREE.Group();
  const add = (name, geometry, kind = 'structure') => {
    const mesh = new THREE.Mesh(geometry, null);
    mesh.name = name;
    mesh.userData.kind = kind;
    group.add(mesh);
  };
  let disposed = false;
  group.userData.dispose = () => {
    if (disposed) return;
    disposed = true;
    for (const mesh of group.children) {
      mesh.geometry.dispose();
      if (mesh.isInstancedMesh) mesh.dispose();
    }
  };
  if (shape) {
    addBlockoutStructure(track, add);
    return group;
  }
  const parts = orbitalStructure(track, createLatticeLayout(track));
  add('Magnetic running panels', parts.deck, 'deck');
  add('Alloy shell', parts.shell);
  add('Keel', parts.keel);
  add('Containment frame', parts.guards, 'rail');
  add('Containment emitter', parts.lenses, 'rail');
  for (const side of parts.sides) {
    add('Shoulder', side.shoulder);
    add('Containment curb', side.curb, 'rail');
    add('Lower longeron', side.longeron);
  }
  for (const { name, geometry, kind } of parts.terminal)
    add(name, geometry, kind);
  const batches = portalBatches(track);
  batches.push({
    name: 'Keel truss',
    geometry: new THREE.BoxGeometry(),
    entries: orbitalTrusses(track),
  });
  const matrix = new THREE.Matrix4();
  const unit = new THREE.Vector3(1, 1, 1);
  for (const { name, geometry, entries } of batches) {
    const mesh = new THREE.InstancedMesh(geometry, null, entries.length);
    mesh.name = name;
    mesh.userData.kind = 'structure';
    entries.forEach(({ position, quaternion, scale }, i) =>
      mesh.setMatrixAt(i, matrix.compose(position, quaternion, scale ?? unit)),
    );
    group.add(mesh);
  }
  return group;
}
