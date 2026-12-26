import { boxProfile, sweepGeometry } from '../../../track/geometry.js';
import { framePoint } from '../../../track/frames.js';
import { HELION_ECLIPSE } from '../thermal.js';

// The canopy follows the airborne chord. Following the sunken detour would
// drop the second roof below the boosted flight before touchdown.
function vaultSpan(track, jump) {
  const lip = track.sample(jump.takeoff);
  return {
    length: track.length,
    sample(s) {
      const displacement = track.sample(s).position.sub(lip.position);
      const position = lip.position
        .clone()
        .addScaledVector(lip.tangent, displacement.dot(lip.tangent));
      return { ...lip, position };
    },
  };
}

export function addHelionCanopies({ track, colors, box, beam, skin, solids }) {
  const { graphite, copper, alloy, mint, amber } = colors;
  const half = track.width / 2;
  const roofs = [],
    caps = [],
    services = [],
    strips = [];
  for (const jump of track.jumps) {
    const shade = track.thermalZones.find(
      (zone) =>
        zone.kind === 'shelter' &&
        zone.start <= jump.takeoff &&
        zone.end >= jump.landingStart,
    );
    const start = Math.min(shade?.start ?? Infinity, jump.takeoff - 74),
      end = Math.max(shade?.end ?? -Infinity, jump.landingEnd + 32);
    const span = vaultSpan(track, jump);
    const sweep = (profile) =>
      sweepGeometry(span, profile, { start, end, step: 10 });
    roofs.push(sweep(boxProfile(0, 40, half * 2 + 13, 3)));
    if (!solids)
      for (const side of [-1, 1]) {
        caps.push(sweep(boxProfile(side * (half + 6), 40, 2, 4.7)));
        services.push(sweep(boxProfile(side * 13, 38.1, 4.6, 1.5)));
        strips.push(sweep(boxProfile(side * 13, 37.22, 0.9, 0.39)));
      }
    const count = Math.ceil((end - start) / 82);
    for (let i = 0; i <= count; i++) {
      const s = start + ((end - start) * i) / count;
      const frame = span.sample(s);
      box(
        'Vault saddle',
        alloy,
        frame,
        [0, 38, 0],
        [2 * half + 15, 2, 5],
        'helion-canopy-saddle',
      );
      for (const side of [-1, 1]) {
        const x = side * (half + 6);
        if (!solids) {
          box('Vault rib', copper, frame, [side * 18, 37.1, 0], [35, 1.4, 1.6]);
          box(
            'Recessed vault guide / ' + side,
            side === 1 ? amber : mint,
            frame,
            [side * 18, 36.42, 0],
            [10, 0.16, 0.81],
          );
        }
        if (s > jump.takeoff && s < jump.landingStart) continue;
        const ground = track.sample(s);
        const base = framePoint(ground, x, -5);
        const head = framePoint(frame, x, 40);
        beam(
          'Thermal arch posts',
          graphite,
          base,
          head,
          4,
          5,
          'helion-canopy-column',
        );
        beam(
          'Canopy ties',
          copper,
          base,
          framePoint(ground, side * (half - 4), -5),
          3,
          6,
          'helion-canopy-tie',
        );
        beam(
          'Vault braces',
          alloy,
          framePoint(frame, x, 23),
          framePoint(frame, side * 21, 38),
          2.4,
          3,
          'helion-canopy-brace',
        );
        const y = base.distanceTo(head);
        if (!solids) {
          box('Vault joint', alloy, frame, [x, 23, 0], [5.2, 4, 5.8]);
          box(
            'Radiator conduit',
            copper,
            frame,
            [x, 40 - y * 0.5, 2.6],
            [3.1, y, 1.4],
          );
          box('Saddle reinforcement', alloy, ground, [x, 2, 0], [5.2, 17, 6]);
          box('Tapered arch foot', graphite, ground, [x, 2, 0], [5.4, 12, 6.2]);
          box(
            'Recessed arch guide / ' + side,
            side === 1 ? amber : mint,
            ground,
            [x, 2, -3.13],
            [2.2, 9, 0.21],
          );
        }
      }
    }
  }
  if (roofs.length)
    skin(
      'Vault eclipse roof',
      roofs,
      graphite,
      'helion-canopy-roof',
    ).castShadow = true;
  if (solids) return;
  const awnings = [],
    filters = [];
  for (const zone of track.thermalZones) {
    if (
      zone.kind === 'cooling' ||
      track.jumps.some(
        (j) => zone.start <= j.takeoff && zone.end >= j.landingStart,
      )
    )
      continue;
    const { start, end } = zone;
    const refuge = zone.kind !== 'shelter';
    const y = refuge ? 23 : zone.id === 'wall-shade' ? 65 : 47;
    const x = -half - 6;
    const edge = refuge ? HELION_ECLIPSE.shelterEdge : -x;
    const sweep = (profile) =>
      sweepGeometry(track, profile, { start, end, step: 5 });
    if (refuge)
      awnings.push(sweep(boxProfile((edge + x) / 2, y, edge - x, 2.8)));
    else {
      filters.push(
        sweep([
          [x, y],
          [edge, y],
        ]),
      );
      for (const offset of [-1, 1]) {
        services.push(sweep(boxProfile(16 * offset, y, 1.8, 1.9)));
        strips.push(sweep(boxProfile(16 * offset, y - 1, 0.28, 0.3)));
      }
      for (let s = start + 15; s < end; s += 16) {
        box(
          'Laminated shade seam',
          graphite,
          track.sample(s),
          [0, y, 0],
          [edge - x, 1, 0.74],
        );
      }
    }
    caps.push(sweep(boxProfile(edge - 0.8, y, 1.6, 3.6)));
    services.push(sweep(boxProfile(x + 2.4, y - 1, 5.4, 3)));
    strips.push(sweep(boxProfile(edge - 0.85, y - 1.98, 0.92, 0.46)));
    const n = Math.ceil((end - start) / (refuge ? 64 : 96));
    for (let i = 0; i <= n; i++) {
      const s = start + ((end - start) * i) / n;
      const f = track.sample(s);
      box(
        'Ceramic eave joint',
        alloy,
        f,
        [(x + edge) / 2, y - 1, 0],
        [edge - x, 2.6, 3.7],
      );
      for (const u of refuge ? [x] : [x, -x]) {
        const side = Math.sign(u);
        box('Eave pier', graphite, f, [u, y * 0.5 - 2, 0], [4, y + 8, 5]);
        box('Return sleeve', alloy, f, [u, 3, 0], [5.5, 12, 6.1]);
        box('Coolant inlet', copper, f, [u, y * 0.5, -2.45], [2, y, 1.3]);
        box('Shoe', copper, f, [side * 29, -4.6, 0], [14, 4.1, 7.2]);
        box('Shade lamp', mint, f, [u, 3, -3.16], [1.45, 7, 0.24]);
        beam(
          'Compression strut',
          alloy,
          framePoint(f, u, y - 13),
          framePoint(f, u - side * 13, y - 1),
          2,
          2.2,
        );
      }
    }
  }
  if (filters.length) skin('Smoked thermal glass', filters, colors.filter);
  if (awnings.length)
    skin('Graphite shutter eaves', awnings, graphite).castShadow = true;
  skin('Copper downturned lips', caps, copper);
  skin('Insulated cooling circuit', services, graphite);
  skin('Recessed cold-side light', strips, mint);
}
