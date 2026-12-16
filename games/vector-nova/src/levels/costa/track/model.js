import { Box3 } from 'three';
import { bankedCircuit } from '../../../track/banked-circuit.js';
import { split } from '../bridges.js';
import { costaRoute } from './route.js';
const names = {
  riviera: 'Riviera Grande',
  lemon: 'Lemon Steps',
  porto: 'Ponte del Porto',
  regatta: 'Regatta Row',
  piazza: 'Piazza del Sole',
  orchid: 'Orchid Bay',
  regina: 'Ponte Regina',
  palace: 'Palace Quay',
  capo: 'Capo Azzurro',
  pines: 'Parasol Pines',
  spire: 'Sky Ribbon',
  limone: 'Via Limone',
  vineyard: 'Vineyard Switchbacks',
  campanile: 'Campanile',
  corniche: 'La Corniche',
  azur: 'Azure Gate',
};
export function createCostaTrack() {
  const route = costaRoute(),
    { length, landmarks: m, points } = route,
    width = 44;
  const { sample, sampleSurface, wrap } = bankedCircuit(
    route,
    width,
    (s) => s >= m.capo && s < m.limone,
  );
  const jumps = route.jumps.map((j, i) => ({
    ...j,
    label: names[j.id],
    hero: true,
    optional: true,
    halfWidth: width / 2,
    recovery: j.landingEnd - 48,
    launchAlignment: 165,
    targetSpeed: i ? 145 : 133,
  }));
  const isGap = (d) => {
    const s = wrap(d);
    return jumps.some((j) => s > j.takeoff && s < j.landingStart);
  };
  const supportedRanges = [];
  let edge = 0;
  for (const jump of jumps) {
    supportedRanges.push({ start: edge, end: jump.takeoff });
    edge = jump.landingStart;
  }
  supportedRanges.push({ start: edge, end: length });
  const ids = Object.keys(m);
  const startOf = (id) => m[id] - (jumps.some((j) => j.id === id) ? 234 : 0);
  const sections = ids.map((id, i) => {
    const start = startOf(id),
      end = ids[i + 1] ? startOf(ids[i + 1]) : length;
    return {
      id,
      name: names[id],
      start,
      end,
      showcase: jumps.some((j) => j.id === id)
        ? m[id] - 155
        : (start + end) * 0.5,
    };
  });
  const showcases = sections.map(({ id, name, showcase }) => ({
    id,
    name,
    distance: showcase,
  }));
  const checkpoints = [
    0,
    m.lemon,
    m.regatta,
    m.piazza + 55,
    m.orchid,
    m.regina - 340,
    m.palace,
    m.capo + 150,
    m.pines,
    m.spire + 350,
    m.limone,
    m.vineyard,
    m.campanile,
    m.corniche,
    m.azur,
  ].map((distance, index) => {
    const { position, quaternion } = sample(distance);
    return { distance, s: distance, index, position, quaternion };
  });
  const scenarios = {
    staging: { distance: 0, speed: 0 },
    inspection: { distance: 45, speed: 0 },
    'finish-approach': { distance: length - 180, speed: 125 },
  };
  for (const { id, distance } of showcases)
    scenarios[id + '-showcase'] = { distance, speed: 0 };
  for (const j of jumps) {
    scenarios[j.id + '-approach'] = { distance: j.takeoff - 223, speed: 121 };
    scenarios[j.id + '-launch'] = {
      distance: j.takeoff - 0.5,
      speed: j.targetSpeed,
    };
    scenarios[j.id + '-short'] = { distance: j.takeoff - 0.5, speed: 40 };
    scenarios[j.id + '-landing'] = { distance: j.landingEnd - 120, speed: 129 };
  }
  const bounds = new Box3();
  for (const p of points) bounds.expandByPoint(p.position);
  bounds.expandByScalar(width / 2 + 6);
  return {
    id: 'costa-aurea',
    name: 'Costa Aurea',
    geometryVersion: 'costa-v1',
    closed: true,
    length,
    width,
    bounds,
    landmarks: m,
    sections,
    checkpoints,
    showcases,
    scenarios,
    pace: Object.freeze({
      cruiseScale: 1.65,
      boostScale: 1.7,
      aerodynamicDragScale: 0.72,
      overspeedDeceleration: 0.6,
    }),
    sample,
    sampleSurface,
    aiSurfacePreview: true,
    deviceProjection: 'rendered-surface',
    supportedRanges,
    jumps,
    isGap,
    surfaceCoverage: (d, x = 0) => (isGap(d) && x < split ? 0 : 1),
    review: {
      kind: 'bare-track',
      description:
        'Two lifting harbour bridges, a headland wall ride and the vineyard inversion.',
    },
  };
}
