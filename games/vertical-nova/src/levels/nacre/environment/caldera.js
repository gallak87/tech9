import { groundFrame } from '../../../environment/placement.js';
import { nacreSeabedHeight } from './seabed.js';

// Lap metre, shore (+ is pilot left), stand-off, reserved radius, summit
// above sea level, fault strike relative to the road, outcrop profile.
const sites = [
  // The opening passage: one cleft in the sun and a high lee by Aegis.
  [272, 1, 185, 94, 207, 1.12, 'cleft'],
  [304, -1, 245, 112, 51, -0.36, 'ledge'],
  [597, -1, 251, 109, 240, -0.85, 'stack'],
  [754, -1, 179, 79, 65, 0.1, 'ledge'],
  [691, 1, 325, 170, 96, -0.21, 'ledge'],
  [925, 1, 385, 163, 324, 0.91, 'stack'],
  [1050, -1, 209, 84, 72, 0.85, 'ledge'],
  [1313, 1, 204, 115, 273, 1.29, 'cleft'],
  [1342, -1, 229, 102, 145, 0.32, 'stack'],

  // Leave open ocean around the observatory and both animal passages.
  // The two near pillars on the climb frame the lower rim from below.
  [6080, -1, 199, 91, 187, -0.24, 'stack'],
  [6380, 1, 226, 116, 250, 0.69, 'cleft'],
  [6530, -1, 215, 96, 68, -0.42, 'ledge'],
  [6950, -1, 365, 169, 164, -0.67, 'stack'],
  [7130, 1, 440, 215, 128, -0.27, 'ledge'],
  [7420, 1, 245, 108, 207, 1.13, 'cleft'],
  [7840, -1, 343, 108, 211, -0.47, 'stack'],
  [7910, 1, 246, 126, 150, 0.38, 'stack'],
  [8110, -1, 185, 87, 77, -0.29, 'ledge'],
  [8410, 1, 196, 93, 178, 0.27, 'cleft'],

  // Across the flight, the rim collapses into the sea straight ahead.
  // The remaining masses overlap at different depths either side of it.
  [6470, 1, 1150, 441, 289, 0.22, 'rim'],
  [7330, 1, 1190, 552, 384, -0.21, 'rim'],
  [7560, 1, 804, 413, 165, 0.47, 'rim'],
  [7745, 1, 943, 475, 375, -0.11, 'rim'],
  [7960, 1, 1490, 601, 153, -0.25, 'rim'],
  [8380, 1, 1060, 587, 364, -0.16, 'rim'],
  [420, 1, 1130, 540, 165, 0.3, 'rim'],
  [920, 1, 1280, 427, 233, -0.58, 'rim'],
  [1110, 1, 1872, 556, 481, 0.12, 'rim'],
  [4230, 1, 1320, 600, 243, -0.57, 'rim'],
  [3730, 1, 809, 448, 159, 0.31, 'rim'],
  [4530, 1, 1650, 526, 127, 0.31, 'rim'],
];

export function buildCaldera({
  track,
  batches,
  materials,
  place,
  coast,
  seabedY,
  waterY,
}) {
  for (const [s, side, offset, radius, summit, strike, profile] of sites) {
    const far = profile === 'rim';
    const ledge = profile === 'ledge';
    const cleft = profile === 'cleft';
    const p = place(
      s,
      side,
      offset,
      radius,
      seabedY - 64,
      waterY + summit,
      far
        ? 'distant-volcanic-island'
        : ledge
          ? 'volcanic-headland'
          : 'basalt-spire',
    );
    if (!p) continue;

    const { tangent } = groundFrame(track, s);
    const yaw = Math.atan2(tangent.x, tangent.z) - Math.PI / 2 + strike;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    function site(u, v) {
      const x = p.x + radius * (u * cos + v * sin);
      const z = p.z + radius * (v * cos - u * sin);
      return { x, z, root: nacreSeabedHeight(track, x, z) - 14 };
    }
    function mass(shape, u, v, width, depth, rise, turn, tint) {
      const point = site(u, v);
      coast(
        shape,
        point,
        point.root,
        waterY + rise * summit,
        width * radius,
        depth * radius,
        yaw + turn,
        tint,
      );
    }

    if (far) {
      // A low saddle connects a windward scarp and a receding peak.
      // Reverse the dip on the far side of the breach in the rim.
      const turn = Math.cos(s) < 0 ? Math.PI : 0;
      mass('basaltB', 0, 0, 1, 0.81, 0.73, turn, '#92a2a6');
      mass(
        'basaltA',
        -0.33 * Math.cos(turn),
        -0.2,
        0.53,
        0.52,
        1,
        turn + 0.42,
        '#728992',
      );
    } else if (cleft) {
      // Two opposing fractured crowns share a single eroded wave shelf.
      mass('basaltA', -0.21, -0.06, 0.69, 0.74, 1, 0, '#90a2a8');
      mass('basaltA', 0.35, 0.1, 0.48, 0.56, 0.68, 2.76, '#738791');
      mass('basaltB', 0, 0, 1, 0.97, 0.16, 0.13, '#7f9196');
    } else if (ledge) {
      mass('basaltB', 0, 0, 1, 0.9, 1, 0, '#95a8ab');
    } else {
      mass('basaltA', 0, 0, 0.98, 0.92, 1, 0, '#85979f');
    }

    // Jointed basalt exposed along a slanting fault. Each narrow rib has
    // its own buried root and chipped tip. The irregular steps follow one
    // common dip and the broken outer row disappears into the surf.
    const count = far ? 4 : ledge ? 5 : 8;
    const dip = ledge || (far && Math.cos(s) < 0) ? 1 : -1;
    const face = side * (Math.cos(strike) < 0 ? -1 : 1);
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const u = dip * (1.28 * t - 0.62);
      const v = face * (0.43 + 0.13 * Math.sin(i * 1.48 + s));
      const { x, z, root } = site(u, v);
      const width = radius * (far ? 0.19 : 0.134 + 0.036 * Math.sin(s + i));
      const rake = 0.16 + 0.44 * t + 0.13 * Math.sin(s + i * 3.94);
      const height = waterY + summit * rake - root;
      batches.add(
        'reefSpire',
        materials.basalt,
        [x, root + height / 2, z],
        [width * 0.89, height, width],
        [0, yaw + 0.29, (-dip * radius * 0.075) / height],
        i % 3 === 1 ? '#82949e' : '#72828b',
      );
    }
  }
}
