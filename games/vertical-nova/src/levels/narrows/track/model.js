import { Box3 } from 'three';
import { bankedCircuit } from '../../../track/banked-circuit.js';
import { hazardAtPanel } from '../hazards.js';
import { expressRules } from '../trains.js';
import { narrowsRoute } from './route.js';

const names = {
  market: 'Temple Street',
  arcade: 'The Galleria',
  train: 'Kowloon Express',
  cut: 'Rail Cut',
  viaduct: 'Exchange',
  tower: 'Tower Helix',
  balconies: 'Balcony Dive',
  junction: 'Midnight Junction',
  dragon: 'Twin Dragons',
  return: 'Polarity Gate',
  spiral: 'Sky Coil',
  roofs: 'The Roof Gardens',
  harbour: 'Harbour Bend',
  leap: 'Harbour Leap',
  quay: 'Kowloon Quay',
  hook: 'Lantern Hook',
  home: 'Market Return',
};
const width = 38;
const cruiseScale = 1.8;
export function createNarrowsTrack() {
  const route = narrowsRoute(),
    roof = narrowsRoute(true);
  const { length, landmarks: m } = route;
  const { sample, sampleSurface, wrap } = bankedCircuit(
    route,
    width,
    () => true,
  );
  const ceiling = bankedCircuit(roof, width, () => true);
  const sections = Object.keys(m).map((id, i, ids) => {
    const start = m[id],
      end = m[ids[i + 1]] ?? length;
    return {
      id,
      start,
      end,
      name: names[id],
      showcase: id === 'leap' ? start : (start + end) / 2,
    };
  });
  // Match landmarks on the common timing axis. A shorter branch covers
  // more timing distance per real metre; it never grants a speed impulse.
  const spans = sections
    .filter((s) => s.start >= m.train && s.end <= m.spiral)
    .map(({ start, end, id }, i, all) => {
      const origin = roof.landmarks[id];
      const scale =
        (roof.landmarks[all[i + 1]?.id ?? 'spiral'] - origin) / (end - start);
      return { start, end, origin, scale };
    });
  const onCeiling = (s) => s >= m.train && s <= m.spiral;
  function upper(distance, lateral) {
    const s = wrap(distance);
    if (!onCeiling(s)) return null;
    const span = spans.find((a) => s <= a.end);
    const d = span.origin + (s - span.start) * span.scale;
    if (lateral === undefined) return ceiling.sample(d);
    const f = ceiling.sampleSurface(d, lateral);
    f.longitudinalMetric *= span.scale;
    return f;
  }
  const panels = ['train', 'viaduct', 'junction', 'return'].map((id) => ({
    id,
    returnOnly: id === 'return',
    start: m[id] + 26,
    end: m[id] + 134,
  }));
  const jump = {
    id: 'harbour',
    label: names.leap,
    takeoff: m.leap,
    landingStart: m.quay,
    landingEnd: m.hook,
    recovery: m.hook - 24,
    halfWidth: width / 2,
    drop: 94,
    gap: 168,
    launchAlignment: 122,
    targetSpeed: 181,
    hero: true,
  };
  const isGap = (d) => {
    const s = wrap(d);
    return s > jump.takeoff && s < jump.landingStart;
  };
  const checkpoints = [
    0,
    m.arcade,
    m.train - 60,
    m.cut + 362,
    m.tower,
    m.balconies,
    m.dragon,
    m.spiral + 25,
    m.spiral + 772,
    m.roofs,
    m.harbour,
    m.quay,
    m.hook + 360,
    m.home,
  ].map((distance, index) => {
    const { position, quaternion } = sample(distance);
    return { distance, s: distance, index, position, quaternion };
  });
  const scenarios = {
    staging: { distance: 0, speed: 0 },
    inspection: { distance: 55, speed: 0 },
    'finish-approach': { distance: length - 165, speed: 152 },
    'ceiling-dragon': { distance: m.dragon - 75, speed: 172 },
    'ceiling-train': {
      distance: m.cut - 95,
      speed: 195,
      lateral: expressRules.lane,
    },
    'ceiling-helix': { distance: m.tower + 12, speed: 192 },
    'helix-climb': { distance: m.tower + 34, speed: 211 },
    'balcony-dive': { distance: m.balconies - 52, speed: 212 },
    'dragon-arc': { distance: m.dragon + 186, speed: 200, lateral: -8 },
    'roof-roll': { distance: m.roofs - 70, speed: 206 },
    'harbour-approach': { distance: m.leap - 112, speed: 177 },
    'harbour-launch': { distance: m.leap - 0.5, speed: 190 },
    'harbour-short': { distance: m.leap - 0.5, speed: 50 },
    'harbour-landing': { distance: m.hook - 90, speed: 160 },
  };
  const showcases = sections.map(({ id, name, showcase: distance }) => ({
    id,
    name,
    distance: id === 'leap' ? distance - 45 : distance,
  }));
  for (const { id, distance } of showcases)
    scenarios[id + '-showcase'] = { distance, speed: 0 };
  for (const { id, start } of panels)
    scenarios[id + '-shift'] = { distance: start - 72, speed: 178 };
  const bounds = new Box3();
  for (const p of route.points) {
    bounds.expandByPoint(p.position);
    const u = upper(p.distance);
    if (u) bounds.expandByPoint(u.position);
  }
  bounds.expandByScalar(width / 2 + 5);
  const decks = [];
  for (const { id, start, end } of sections) {
    if (id === 'leap') continue;
    for (const upper of [false, true]) {
      if (upper && (start < m.train || end > m.spiral)) continue;
      decks.push({
        id: (upper ? 'ceiling-' : 'floor-') + id,
        upper,
        start,
        end,
      });
    }
  }
  const track = {
    decks,
    boundaryIntervals: [],
    overdrive: {
      id: 'dragon-overdrive',
      distance: m.dragon + 315,
      width: 22,
      length: 52,
      gain: 48,
    },
    aiAirbrake(state, driver, pose) {
      const s = wrap(state.distance);
      const p = panels.find((p) => s >= p.start + 18 && s <= p.start + 48);
      if (!p) return false;
      const inverted = pose?.surfaceId === 'ceiling';
      if (p.returnOnly) return inverted;
      if (p.id === 'train') return inverted !== driver.lane > 0;
      // Split the field. Most prefer the clear road while the faster
      // pilots will cut through the uncharged side of a broken feeder.
      const gate = hazardAtPanel(track, p.id, state.distance);
      const risk = p.id === 'junction' ? driver.lane > 0 : driver.pace > 0.96;
      return inverted !== (risk ? gate.upper : !gate.upper);
    },
    id: 'neon-narrows',
    name: 'Neon Narrows',
    geometryVersion: 'narrows-v2',
    closed: true,
    length,
    width,
    bounds,
    groundY: 0,
    pace: Object.freeze({
      cruiseScale,
      boostScale: 1.9,
      aerodynamicDragScale: 0.68,
      overspeedDeceleration: 0.6,
    }),
    sample,
    sampleSurface,
    wrap,
    upper,
    panels,
    landmarks: m,
    sections,
    showcases,
    checkpoints,
    scenarios,
    jumps: [jump],
    isGap,
    supportedRanges: [
      { start: 0, end: m.leap },
      { start: m.quay, end: length },
    ],
    aiSurfacePreview: true,
    // The banked turns and deep harbour receiver carry the faster cruise pace.
    aiHardSpeedScale: cruiseScale,
    deviceProjection: 'rendered-surface',
    surfaceCoverage: (d) => (isGap(d) ? 0 : 1),
    review: {
      kind: 'bare-track',
      description:
        'Four magnetic gates, braided expressways and the Harbour Leap.',
    },
  };
  const roofTrack = {
    ...track,
    surfaceCoverage: (d) => (onCeiling(wrap(d)) ? 1 : 0),
    sample: (d) => upper(d) ?? sample(d),
    sampleSurface: (d, l = 0) => upper(d, l) ?? sampleSurface(d, l),
  };
  track.forSurface = (id) => (id === 'ceiling' ? roofTrack : track);
  return track;
}
