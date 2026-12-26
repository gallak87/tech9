import { sampleHazardSurface } from '../../physics/hazard-surface.js';

export const VESPER_SAP_SEVERITY = 0.58;

// Lateral metres increase to the driver's left. Each section is a pair of
// wet shoulders with an optional tongue between the two dry channels. The
// driving test and the actual triangles use these same straight-sided spans.
function pour(id, drag, sections, inside = 0) {
  const spans = [];
  for (let i = 1; i < sections.length; i++) {
    const [start, ...a] = sections[i - 1];
    const [end, ...b] = sections[i];
    for (let j = 0; j < a.length; j += 2) {
      spans.push({
        start,
        end,
        min: a[j],
        max: a[j + 1],
        endMin: b[j],
        endMax: b[j + 1],
      });
    }
  }
  // Supply pilots with the intersection of the safe intervals throughout
  // the bend. Both lines allow a full-width ship to hold a constant offset.
  const channel = (index) => {
    const min = Math.max(...sections.map((row) => row[index]));
    const max = Math.min(...sections.map((row) => row[index + 1]));
    return [(min + max) / 2, (max - min) / 2];
  };
  const [resinCenter, resinHalfWidth] = channel(inside < 0 ? 4 : 2);
  const zone = {
    id,
    start: sections[0][0],
    end: sections.at(-1)[0],
    drag,
    resinCenter,
    resinHalfWidth,
    spans,
  };
  if (inside)
    [zone.insideCenter, zone.insideHalfWidth] = channel(inside < 0 ? 2 : 4);
  return zone;
}

export function createSapZones() {
  return [
    pour('saplight-flow', 4.2, [
      [660, -22, -6.5, 21, 22],
      [692, -22, -4, 19, 22],
      [742, -22, -5, 18.5, 22],
      [775, -22, -11.5, 19, 22],
      [800, -22, -22, 22, 22],
    ]),
    pour(
      'heartwood-flow',
      5.5,
      [
        [3000, -22, -20, -3, -3, 19, 22],
        [3012, -22, -19.5, -5.5, -0.5, 18.5, 22],
        [3060, -22, -18.5, -8.5, 2, 18.5, 22],
        [3140, -22, -19, -9.5, 2.5, 18.5, 22],
        [3190, -22, -19.5, -9, 1, 19, 22],
        [3250, -22, -21, -6.5, -1, 20.5, 22],
        [3280, -22, -22, -5, -5, 22, 22],
      ],
      -1,
    ),
    pour(
      'river-flow',
      4.8,
      [
        [7320, -22, -22, 5, 5, 22, 22],
        [7340, -22, -19, 0.5, 7.5, 19, 22],
        [7390, -22, -18.5, -2, 9, 18.5, 22],
        [7425, -22, -19.5, -2.5, 9.5, 19, 22],
        [7465, -22, -19, -1.5, 8.5, 20, 22],
        [7530, -22, -22, 2, 2, 22, 22],
      ],
      1,
    ),
  ];
}

export function sampleVesperSurface(track, state) {
  const s = ((state.distance % track.length) + track.length) % track.length;
  const zone = track.sapZones.find((z) => s >= z.start && s < z.end);
  const wet = zone?.spans.some((span) => {
    if (s < span.start || s >= span.end) return false;
    const t = (s - span.start) / (span.end - span.start);
    return (
      state.lateral > span.min + t * (span.endMin - span.min) &&
      state.lateral < span.max + t * (span.endMax - span.max)
    );
  });
  return {
    id: wet ? 'sap' : 'resin',
    zone: zone?.id ?? null,
    ...sampleHazardSurface(
      state.speed,
      VESPER_SAP_SEVERITY,
      wet ? zone.drag / 5.5 : 0,
    ),
  };
}
