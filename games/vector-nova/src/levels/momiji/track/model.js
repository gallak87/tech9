import { Box3 } from 'three';
import { bankedCircuit } from '../../../track/banked-circuit.js';
import { momijiRoute } from './route.js';

const names = {
  pass: 'Momiji Pass',
  torii: 'Torii Walk',
  ichi: 'First Bell',
  ni: 'Second Bell',
  san: 'Third Bell',
  cedars: 'Cedar Hollow',
  cascade: 'The Cascade',
  bridge: 'Vermilion Bridge',
  lake: 'Lake Flight',
  pagoda: 'Pagoda Island',
  shore: 'Shoreline',
  onsen: 'Hot Springs',
  bamboo: 'Bamboo Run',
  wall: 'Bamboo Wall',
  ridge: 'Ginkgo Ridge',
};

export function createMomijiTrack() {
  const route = momijiRoute();
  const { length, landmarks: m, points, bells, jump } = route;
  const width = 38;
  const { sample, sampleSurface, wrap } = bankedCircuit(
    route,
    width,
    () => true,
  );
  const isGap = (d) => {
    const s = wrap(d);
    return s > jump.takeoff && s < jump.landingStart;
  };
  const ids = Object.keys(m);
  const sections = ids.map((id, i) => {
    const start = m[id],
      end = m[ids[i + 1]] ?? length;
    const showcase = bells.some((b) => b.id === id)
      ? start + 38
      : id === jump.id
        ? start
        : (start + end) / 2;
    return { id, name: names[id], start, end, showcase };
  });
  const showcases = sections.map(({ id, name, showcase }) => ({
    id,
    name,
    distance: showcase,
  }));
  const checkpoints = [
    0,
    m.torii,
    ...bells.map((b) => b.end + 20),
    m.cascade,
    m.bridge,
    m.pagoda,
    m.shore + 120,
    m.onsen,
    m.bamboo,
    m.wall,
    m.ridge,
  ].map((distance, index) => {
    const { position, quaternion } = sample(distance);
    return { distance, s: distance, index, position, quaternion };
  });
  const scenarios = {
    staging: { distance: 0, speed: 0 },
    inspection: { distance: 46, speed: 0 },
    'finish-approach': { distance: length - 160, speed: 105 },
    'lake-approach': { distance: m.bridge + 10, speed: 111 },
    'lake-launch': { distance: m.lake - 0.5, speed: 150 },
    'lake-short': { distance: m.lake - 0.5, speed: 42 },
    'lake-landing': { distance: m.shore - 165, speed: 128 },
  };
  for (const b of bells)
    scenarios[b.id + '-approach'] = {
      distance: b.captureStart - 35,
      speed: 124,
    };
  for (const { id, distance } of showcases)
    scenarios[id + '-showcase'] = { distance, speed: 0 };
  const bounds = new Box3();
  for (const { position } of points) bounds.expandByPoint(position);
  bounds.expandByScalar(width / 2 + 6);
  return {
    id: 'momiji-pass',
    name: 'Momiji Pass',
    geometryVersion: 'momiji-v2',
    closed: true,
    length,
    width,
    bounds,
    groundY: 0,
    landmarks: m,
    sections,
    checkpoints,
    showcases,
    scenarios,
    pace: Object.freeze({
      cruiseScale: 1.32,
      boostScale: 1.38,
      aerodynamicDragScale: 0.78,
      overspeedDeceleration: 0.7,
    }),
    bells,
    sample,
    sampleSurface,
    aiSurfacePreview: true,
    deviceProjection: 'rendered-surface',
    supportedRanges: [
      { start: 0, end: m.lake },
      { start: m.pagoda, end: length },
    ],
    jumps: [
      {
        ...jump,
        label: names.lake,
        hero: true,
        halfWidth: width / 2,
        recovery: m.shore - 80,
        launchAlignment: 154,
        targetSpeed: 150,
      },
    ],
    isGap,
    surfaceCoverage: (d) => (isGap(d) ? 0 : 1),
    review: {
      kind: 'bare-track',
      description:
        'Three magnetic bell hairpins, a lake jump, the bamboo wall and a full roll above Ginkgo Ridge.',
    },
  };
}
