import * as T from 'three';
import { beveledBoxGeometry } from '@worldkit/environment/industrial';
import { indexedTriangles } from '../../../physics/collision-world.js';

// Match the individual JumpCanopy centres in Helion's environment. On a
// bank the shade is up to 78 m from the road axis, so the spacing of its
// edges can differ substantially from the pitch measured on the track.
export function connectCanopies({ track, group, box, vaultsOnly = false }) {
  const beam = (parent, name, from, to, width, material) => {
    const a = new T.Vector3(...from),
      b = new T.Vector3(...to),
      d = b.clone().sub(a);
    const member = box(
      parent,
      name,
      [width, d.length(), width],
      a.lerp(b, 0.5).toArray(),
      material,
      0.3,
    );
    member.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
  };
  // The coolant takeoff shares the knee of the lower return. Fold the pipes
  // over the forward face into the saddle, clear of the inboard guide lamps.
  function servicePost(root, pier, x, y, sign, deep) {
    for (const offset of [-0.84, 0.84]) {
      box(
        root,
        'Shield coolant riser',
        [0.95, y + 10, 1.12],
        [pier + offset, (y - 10) / 2, -2.35],
        'copper',
        0.15,
      );
    }
    box(root, 'Coolant takeoff', [5.5, 4.6, 6.3], [pier, -10, 0], 'alloy');
    box(root, 'Saddle manifold', [5.5, 4.9, 6.4], [pier, y, 0], 'graphite');
    box(
      root,
      'Saddle supply',
      [Math.abs(pier - x), 1.14, 1.32],
      [(pier + x) / 2, y, -2.13],
      'copper',
    );
    // The lipped casting, gasket and recessed diffuser all face the course.
    for (const h of [4, 16]) {
      box(root, 'Riser clamp', [6.5, 1.8, 6.4], [pier, h, 0], 'alloy');
    }
    box(
      root,
      'Service lantern body',
      [1.3, 11, 4.8],
      [pier - sign * 2.36, 10, 0],
      'copper',
    );
    box(
      root,
      'Lantern gasket',
      [0.5, 9.2, 3.6],
      [pier - sign * 3, 10, 0],
      'graphite',
    );
    box(
      root,
      'Recessed running light',
      [0.36, 7.2, 1.32],
      [pier - sign * 3.21, 10, 0],
      'amber',
    );
    box(root, 'Header flange', [5.8, 1.15, 6.75], [pier, y - 1.1, 0], 'alloy');
    box(
      root,
      'Saddle inspection housing',
      [5.8, 1.3, 3.85],
      [sign * 30.6, y - 2, 0],
      'graphite',
    );
    box(
      root,
      'Saddle downlight',
      [4.5, 0.5, 1.6],
      [sign * 30.6, y - 2.69, 0],
      'amber',
    );
    if (deep) {
      box(
        root,
        'Marker socket',
        [4.5, 2.6, 0.5],
        [pier, 29.7, -2.92],
        'graphite',
      );
      box(root, 'Stay pressure joint', [5.8, 4.7, 6.1], [pier, 51, 0], 'alloy');
      box(root, 'Stay joint seal', [6.1, 1.8, 6.4], [pier, 51, 0], 'graphite');
    }
  }
  function span(
    start,
    end,
    {
      height,
      edge,
      pitch,
      refuge = false,
      suspended = false,
      stagger = false,
      vault = false,
    },
  ) {
    const count = Math.ceil((end - start) / pitch);
    const step = (end - start) / count;
    const deep = height > 50;
    const previous = new Map();
    for (let i = 0; i < count; i++) {
      const frame = track.sample(start + (i + 0.5) * step);
      const root = new T.Group();
      root.position.copy(frame.position);
      root.quaternion.copy(frame.quaternion);
      group.add(root);
      const point = (x, y) =>
        frame.position
          .clone()
          .addScaledVector(frame.right, x)
          .addScaledVector(frame.up, y)
          .toArray();
      for (const sign of refuge ? [-1] : [-1, 1]) {
        const x = edge * sign,
          y = height - 1;
        const seat = point(x, y);
        const returnPipe = deep ? point(x + sign * 1.65, y - 1.15) : null;
        const last = previous.get(sign);
        if (last) {
          beam(group, 'Continuous shield sill', last.seat, seat, 3, 'alloy');
          if (deep) {
            // Leave the original light slots between plates open.
            const upper = point(x, y + 8);
            beam(
              group,
              'High shield truss chord',
              last.upper,
              upper,
              2.7,
              'graphite',
            );
            beam(group, 'Shield diagonal', last.seat, upper, 1.55, 'copper');
            beam(
              group,
              'Truss return pipe',
              last.returnPipe,
              returnPipe,
              1.12,
              'copper',
            );
          }
        }
        previous.set(sign, { seat, upper: point(x, y + 8), returnPipe });
        box(root, 'Shield shoe', [5.2, 4, 6], [x, y, 0], 'graphite');
        // Offset the final portal pair to leave the view toward the
        // prominence lookout open at the end of the heated detour.
        const anchor = stagger && i >= 9 ? (i - 1) % 3 === 0 : i % 3 === 0;
        if (!anchor && !(i === count - 1 && i % 3 === 2)) continue;
        if (suspended) {
          beam(
            root,
            'Detour drop rod',
            [x, y, 0],
            [-18.7, 35.4, 0],
            2.2,
            'alloy',
          );
          continue;
        }
        if (deep)
          box(
            root,
            'Recessed shoe light',
            [3.4, 0.7, 3],
            [x, y - 2.13, 0],
            'amber',
          );
        // An offset bracket carries the narrow flare refuge from the
        // negative side only. Both sides of the actual vault stay open.
        const pier = sign * 36;
        // Vault supports and drop rods must stay identical to their rigid
        // contact geometry, including any missed-jump trajectory.
        if (!vault) servicePost(root, pier, x, y, sign, deep);
        beam(root, 'Shield saddle', [x, y, 0], [pier, y, 0], 3.5, 'alloy');
        beam(
          root,
          'Thermal canopy post',
          [pier, y, 0],
          [pier, -31, 0],
          4,
          'graphite',
        );
        beam(root, 'Keel tie', [sign * 19, -31, 0], [pier, -31, 0], 4, 'alloy');
        beam(
          root,
          'Compression return',
          [sign * 19, -31, 0],
          [pier, -10, 0],
          3,
          'copper',
        );
        beam(
          root,
          'Post knee',
          [pier, y - 13, 0],
          [sign * 26, y, 0],
          2.6,
          'copper',
        );
        if (deep) {
          beam(
            root,
            'High shield stay',
            [pier, 28, 0],
            [x, y + 8, 0],
            2.8,
            'alloy',
          );
          box(root, 'Compression sleeve', [6, 7, 6], [pier, 28, 0], 'alloy');
          box(
            root,
            'Insulating collar',
            [6.4, 2, 6.4],
            [pier, 27, 0],
            'copper',
          );
          box(root, 'Marker lamp', [2.6, 1.1, 0.52], [pier, 29.7, -3], 'amber');
        }
      }
    }
  }
  for (const zone of track.thermalZones) {
    if (!['shelter', 'flare', 'furnace'].includes(zone.kind)) continue;
    const refuge = zone.kind === 'flare',
      furnace = zone.kind === 'furnace';
    const suspended =
      refuge &&
      track.jumps.some(
        (j) => zone.start > j.takeoff - 60 && zone.end < j.landingEnd + 40,
      );
    if (vaultsOnly && !suspended) continue;
    span(zone.start, zone.end, {
      pitch: 44,
      height: zone.id === 'wall-shade' ? 78 : furnace ? 27 : 24,
      edge: refuge ? 13.4 : furnace ? 20 : 22,
      refuge,
      suspended,
    });
  }
  for (const jump of track.jumps)
    span(jump.takeoff - 60, jump.landingEnd + 40, {
      vault: true,
      pitch: 34,
      height: 36.4,
      edge: 18.7,
      stagger: jump.id === 'prominence-vault',
    });

  for (const vault of track.jumps) {
    for (const distance of [
      vault.takeoff - 11,
      vault.landingStart + 5,
      vault.recovery + 3,
    ]) {
      const frame = track.sample(distance);
      const bracket = new T.Group();
      bracket.position.copy(frame.position);
      bracket.quaternion.copy(frame.quaternion);
      group.add(bracket);
      // Fit the landing guide with a socket, shrouded signal and tie
      // back into the outboard spine. Keep its original crown visible.
      box(
        bracket,
        'Vault beacon foot',
        [3.7, 2, 4],
        [18.4, 0.4, 0],
        'graphite',
      );
      box(
        bracket,
        'Recessed guide',
        [1, 4.6, 2.5],
        [17.78, 4.2, 0],
        'graphite',
      );
      for (const sign of [-1, 1]) {
        box(
          bracket,
          'Guide lens',
          [0.36, 3.6, 0.21],
          [17.79, 4.2, sign * 1.27],
          'amber',
          0.025,
        );
        box(
          bracket,
          'Steel guide shoe',
          [2.6, 0.48, 2.8],
          [18.4, 4.1 + sign * 2.6, 0],
          'alloy',
        );
      }
      beam(
        bracket,
        'Beacon angle',
        [18.4, 0.3, 0],
        [15, -2.1, 0],
        1.25,
        'alloy',
      );
    }
  }
}

// Only the supports in the two airborne corridors need rigid contact.
// Use the same transforms and casting profiles as the render pass and
// never grant magnetic support to the structural faces.
export function createHelionCanopySolids(track) {
  const group = new T.Group();
  connectCanopies({
    track,
    group,
    vaultsOnly: true,
    box(parent, name, size, position, material, radius = 0.8) {
      const part = new T.Object3D();
      part.name = name;
      part.position.set(...position);
      part.userData.casting = { size, radius };
      parent.add(part);
      return part;
    },
  });
  group.updateMatrixWorld(true);
  const triangles = [];
  group.traverse((part) => {
    const casting = part.userData.casting;
    if (!casting) return;
    const { size, radius } = casting;
    const g = beveledBoxGeometry(
      ...size,
      Math.min(radius, ...size.map((d) => d * 0.16)),
    );
    const p = g.attributes.position;
    const id = 'helion-canopy-' + part.name.toLowerCase().replaceAll(' ', '-');
    triangles.push(
      ...indexedTriangles(
        p.array,
        Array.from({ length: p.count }, (_, i) => i),
        { id, kind: 'structure' },
        part.matrixWorld,
      ),
    );
    g.dispose();
  });
  return triangles;
}
