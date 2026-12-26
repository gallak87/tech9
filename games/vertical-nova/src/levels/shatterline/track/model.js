import * as T from 'three';
import { surveyMountain } from './fall-line.js';
import { SHATTERLINE_PACE } from '../pace.js';
import { createTubeSurface } from './tube-surface.js';
import { roadIntervals } from './road-runs.js';
import { rotationProgress } from './weave-axis.js';
import { SamplingCache, copySample } from './sampling-cache.js';

const SOURCE_LENGTH = 11050;
const WIDTH = 50;
const OVERTURN = Object.freeze({
  rollLength: 399,
  tubeLength: 865,
  transitionLength: 215,
});
const clamp = T.MathUtils.clamp;
const districts = [
  {
    id: 'summit-chute',
    name: 'Summit Chute',
    start: 80,
    end: 270,
    kind: 'sweep',
  },
  {
    id: 'service-corkscrew',
    name: 'Service Corkscrew',
    start: 2810,
    end: 2940,
    kind: 'corkscrew',
    turns: 2,
  },
  {
    id: 'overturn-descent',
    name: 'Overturn Weave',
    start: 5480,
    end: 5630,
    kind: 'tube',
  },
];
const SOURCE_JUMPS = [
  ['first-break', 'First Break', 450],
  ['ridge-skip', 'Ridge Skip', 1050],
  ['severance', 'The Severance', 1750, true],
  ['service-transfer', 'Service Transfer', 3100],
  ['cut-crossing', 'Cut Crossing', 3750],
  ['crown-shot', 'The Crown Shot', 4400, true],
  ['coil-break', 'Coil Break', 5780],
  ['offset-one', 'Avalanche Break', 6410],
  ['offset-two', 'Avalanche Cut', 7040],
  ['fracture-leap', 'Fracture Leap', 7670],
  ['last-relay', 'Scissor Transfer', 8300],
  ['horizon-transfer', 'Horizon Transfer', 9050, true],
];

export function createShatterlineTrack() {
  const {
    length,
    positionAt,
    rawPoint,
    distanceAt,
    sourceAt,
    cantAt,
    tangentAt,
    spineZAt,
    sourceAtSpineZ,
  } = surveyMountain();
  const profiles = districts.map((section) => ({
    ...section,
    drop: rawPoint(section.start).y - rawPoint(section.end).y,
  }));
  const sourceJumps = SOURCE_JUMPS.map(([id, label, h, hero = false]) => ({
    id,
    label,
    h,
    hero,
    gap: hero ? 470 : id === 'last-relay' ? 170 : 90,
    receivingEnd: hero ? 1050 : id === 'last-relay' ? 450 : 380,
    lipDegrees: T.MathUtils.radToDeg(Math.asin(tangentAt(distanceAt(h)).y)),
  }));
  const [serviceStart, serviceEnd, overturnStart, overturnEnd] = [
    2810, 2940, 5480, 5630,
  ].map(distanceAt);
  const rollAt = (s) => {
    if (s >= serviceStart && s <= serviceEnd) {
      const u = (s - serviceStart) / (serviceEnd - serviceStart);
      return (
        2 *
        Math.PI *
        (rotationProgress(u / 0.554) + rotationProgress((u - 0.554) / 0.446))
      );
    }
    if (s >= overturnStart && s <= overturnEnd) {
      const local = s - overturnStart,
        span = overturnEnd - overturnStart;
      const weaveStart = OVERTURN.rollLength + OVERTURN.tubeLength;
      return (
        Math.PI *
        (rotationProgress(local / OVERTURN.rollLength) -
          2 *
            rotationProgress(
              (local - weaveStart) / (span - 2 * weaveStart),
              0.12,
            ) +
          rotationProgress(
            (local - span + OVERTURN.rollLength) / OVERTURN.rollLength,
          ))
      );
    }
    return cantAt(s);
  };
  function computeFrame(s) {
    const d = clamp(s, 0, length);
    const tangent = tangentAt(d),
      roll = rollAt(d),
      bank = Math.atan2(Math.sin(roll), Math.cos(roll));
    const right = new T.Vector3(tangent.z, 0, -tangent.x)
      .normalize()
      .applyAxisAngle(tangent, roll);
    const up = tangent.clone().cross(right).normalize();
    const position = positionAt(d);
    // The 2x2 grid is physically staged behind the timed start, never at the finish.
    if (s < 0) position.addScaledVector(tangent, Math.max(-80, s));
    return {
      position,
      tangent,
      right,
      up,
      bank,
      roll,
    };
  }
  const frameCache = new SamplingCache(8192);
  const referenceFrameAt = (s) => {
    const retained = frameCache.get(s);
    return retained ?? frameCache.set(s, computeFrame(s));
  };
  const sample = (s) => {
    const frame = referenceFrameAt(s);
    // Tube geometry needs the basis and position, not a second finite
    // difference for curvature or a quaternion. Complete those fields only
    // for public road-frame queries, sharing their exact results thereafter.
    frame.quaternion ??= new T.Quaternion().setFromRotationMatrix(
      new T.Matrix4().makeBasis(frame.right, frame.up, frame.tangent),
    );
    if (frame.curvature === undefined) {
      const d = clamp(s, 0, length);
      frame.curvature = tangentAt(Math.min(length, d + 1))
        .sub(tangentAt(Math.max(0, d - 1)))
        .multiplyScalar(0.5)
        .dot(frame.right);
    }
    return copySample(frame);
  };
  const jumps = sourceJumps.map((j) => ({
    id: j.id,
    label: j.label,
    hero: j.hero,
    takeoff: distanceAt(j.h),
    landingStart: distanceAt(j.h + j.gap),
    landingEnd: distanceAt(
      j.id === 'horizon-transfer' ? 10400 : j.h + j.receivingEnd,
    ),
    recovery: distanceAt(j.h + j.receivingEnd - 65),
    halfWidth: WIDTH / 2,
    targetSpeed: 190,
    lipDegrees: j.lipDegrees,
    sourceTakeoff: j.h,
    sourceLanding: j.h + j.gap,
    launchAlignment: j.hero ? 250 : 145,
  }));
  const tubeDefinitions = [
    {
      id: 'overturn-tube-1',
      start: overturnStart + OVERTURN.rollLength,
      end: overturnStart + OVERTURN.rollLength + OVERTURN.tubeLength,
      nominalReferenceRoll: Math.PI,
      axisBend: 'left',
    },
    {
      id: 'overturn-tube-2',
      start: overturnEnd - OVERTURN.rollLength - OVERTURN.tubeLength,
      end: overturnEnd - OVERTURN.rollLength,
      nominalReferenceRoll: -Math.PI,
      axisBend: 'right',
    },
  ].map((tube) => ({
    ...tube,
    sourceStart: sourceAt(tube.start),
    sourceEnd: sourceAt(tube.end),
  }));
  const tubeSurface = createTubeSurface({
    sample: referenceFrameAt,
    tubes: tubeDefinitions,
    exposedStart: overturnStart,
    exposedEnd: overturnEnd,
    entryLength: OVERTURN.transitionLength,
    exitLength: OVERTURN.transitionLength,
    referenceLane: 'ceiling',
    width: WIDTH,
    roadIntervals: roadIntervals({ jumps, length, tubes: tubeDefinitions }),
  });
  const tubes = tubeSurface.descriptors;
  const overturn = Object.freeze({
    id: 'overturn-descent',
    start: overturnStart,
    end: overturnEnd,
    sourceStart: 5480,
    sourceEnd: 5630,
    weaveStart: tubes[0].end,
    weaveEnd: tubes[1].start,
    rollSegments: Object.freeze([
      {
        id: 'inverted-entry',
        start: overturnStart,
        end: tubes[0].start,
        from: 0,
        to: Math.PI,
      },
      {
        id: 'opposite-dive',
        start: tubes[0].end,
        end: tubes[1].start,
        from: Math.PI,
        to: -Math.PI,
      },
      {
        id: 'upright-outlet',
        start: tubes[1].end,
        end: overturnEnd,
        from: -Math.PI,
        to: 0,
      },
    ]),
  });
  const finishDistance = distanceAt(10420);
  const descents = profiles.map((section) => ({
    id: section.id,
    name: section.name,
    kind: section.kind,
    sourceStart: section.start,
    sourceEnd: section.end,
    start: distanceAt(section.start),
    end: distanceAt(section.end),
    addedDrop: section.drop,
    turns: section.turns ?? (section.kind === 'inversion' ? 1 : 0),
    ...(section.kind === 'tube'
      ? {
          absoluteTurns: 2,
          rollSegments: overturn.rollSegments,
          rollInEnd: tubes[0].start,
          holdEnd: tubes[1].end,
        }
      : {}),
  }));
  const inversions = descents.filter(
    (section) =>
      section.kind === 'corkscrew' ||
      section.kind === 'inversion' ||
      section.kind === 'tube',
  );
  const variations = [
    {
      id: 'avalanche-sweep',
      name: 'Avalanche Sweep',
      sourceStart: 6160,
      sourceEnd: 7420,
      kind: 'banked-sweep',
      addedDrop: rawPoint(6160).y - rawPoint(7420).y,
    },
    {
      id: 'scissor-dive',
      name: 'Scissor Dive',
      sourceStart: 7420,
      sourceEnd: 8850,
      kind: 'underpass',
      addedDrop: rawPoint(7420).y - rawPoint(8850).y,
    },
  ].map((section) => {
    const start = distanceAt(section.sourceStart),
      end = distanceAt(section.sourceEnd),
      bounds = new T.Box3();
    for (let distance = start; distance <= end; distance += 8)
      bounds.expandByPoint(positionAt(distance));
    bounds.expandByPoint(positionAt(end));
    bounds.expandByScalar(WIDTH / 2 + 45);
    return { ...section, start, end, bounds };
  });
  const crossings = [];
  const firstBend = { start: 7760, end: 8050 },
    lowerBend = { start: 8110, end: 8170 };
  const cross2 = (a, b) => a.x * b.z - a.z * b.x;
  for (let upper = firstBend.start; upper < firstBend.end; upper += 0.5) {
    const a = rawPoint(upper),
      b = rawPoint(upper + 0.5),
      ab = b.clone().sub(a);
    for (let lower = lowerBend.start; lower < lowerBend.end; lower += 0.5) {
      const c = rawPoint(lower),
        d = rawPoint(lower + 0.5),
        cd = d.clone().sub(c),
        determinant = cross2(ab, cd);
      if (Math.abs(determinant) < 1e-8) continue;
      const ac = c.clone().sub(a),
        upperT = cross2(ac, cd) / determinant,
        lowerT = cross2(ac, ab) / determinant;
      if (upperT < 0 || upperT >= 1 || lowerT < 0 || lowerT >= 1) continue;
      const upperSource = upper + 0.5 * upperT,
        lowerSource = lower + 0.5 * lowerT,
        upperPoint = rawPoint(upperSource),
        lowerPoint = rawPoint(lowerSource);
      crossings.push({
        id: 'scissor-underpass',
        upperSource,
        lowerSource,
        upperDistance: distanceAt(upperSource),
        lowerDistance: distanceAt(lowerSource),
        upperPoint,
        lowerPoint,
        verticalClearance: upperPoint.y - lowerPoint.y,
        // Conservative road, 12 m lamps and chase/craft envelopes on both decks.
        envelopeClearance: upperPoint.y - lowerPoint.y - WIDTH - 32,
      });
    }
  }
  const definitions = [
    ['summit', 'Summit Array', 0, 40],
    ['summit-chute', 'Summit Chute', 80, 180],
    ['summit-run', 'Summit Array', 270, 800],
    ['severance', 'Severance Reach', 1450, 1600],
    ['service-corkscrew', 'Service Corkscrew', 2810, 2875],
    ['service', 'Service Cut', 2940, 3470],
    ['crown', 'Crown Valley', 4130, 4230],
    ['overturn-descent', 'Overturn Weave', 5480, 5555],
    ['fracture', 'Fracture Run', 5630, 6000],
    ['avalanche-sweep', 'Avalanche Sweep', 6160, 6850],
    ['scissor-dive', 'Scissor Dive', 7420, 8110],
    ['horizon', 'Horizon Array', 8850, 8920],
  ];
  const sections = definitions.map(([id, name, start, showcase], i) => ({
    id,
    name,
    start: distanceAt(start),
    end:
      i + 1 < definitions.length ? distanceAt(definitions[i + 1][2]) : length,
    showcase: distanceAt(showcase),
    representative: true,
  }));
  const scenarios = {
    staging: { distance: 0, speed: 0 },
    inspection: { distance: 40, speed: 0 },
    'finish-approach': { distance: finishDistance - 120, speed: 140 },
    'tube-entry': { distance: overturn.start - 80, speed: 150 },
    'tube-mid': {
      distance: (tubes[0].entryEnd + tubes[0].exitStart) / 2,
      speed: 150,
    },
    'tube-ceiling': {
      distance: (tubes[0].entryEnd + tubes[0].exitStart) / 2,
      lateral: 0,
      speed: 150,
    },
    'tube-weave': { distance: tubes[0].end - 80, lateral: 0, speed: 150 },
    'tube-exit': { distance: tubes[1].exitStart - 100, lateral: 0, speed: 150 },
    'tube-collector-wall': {
      distance: tubes[0].exitStart - 100,
      lateral: 0.7 * Math.PI * tubes[0].radius,
      speed: 150,
    },
  };
  for (const [index, tube] of tubes.entries()) {
    scenarios[`tube-${index + 1}-entry`] = {
      distance: tube.start - 80,
      lateral: 0,
      speed: 150,
    };
    scenarios[`tube-${index + 1}-mid`] = {
      distance: (tube.entryEnd + tube.exitStart) / 2,
      lateral: 0,
      speed: 150,
    };
    scenarios[`tube-${index + 1}-exit`] = {
      distance: tube.exitStart - 100,
      lateral: 0,
      speed: 150,
    };
  }
  for (const section of sections)
    scenarios[`${section.id}-showcase`] = {
      distance: section.showcase,
      speed: 0,
    };
  for (const section of descents) {
    scenarios[`${section.id}-approach`] = {
      distance: section.start - 65,
      speed: 140,
    };
    scenarios[`${section.id}-showcase`] = {
      distance: (section.start + section.end) / 2,
      speed: 0,
    };
  }
  for (const section of variations)
    scenarios[`${section.id}-approach`] = {
      distance: section.start - 65,
      speed: 140,
    };
  if (crossings.length)
    scenarios['scissor-underpass-approach'] = {
      distance: crossings[0].lowerDistance - 180,
      speed: 140,
    };
  for (const jump of jumps) {
    scenarios[`${jump.id}-approach`] = {
      distance: jump.takeoff - 180,
      speed: 112 * SHATTERLINE_PACE.cruiseScale,
      lateral: 0,
      heading: 0,
    };
    scenarios[`${jump.id}-launch`] = {
      distance: jump.takeoff - 0.8,
      speed: jump.targetSpeed,
      lateral: 0,
      heading: 0,
    };
    scenarios[`${jump.id}-short`] = {
      distance: jump.takeoff - 0.8,
      speed: 55,
      lateral: 0,
      heading: 0,
    };
    scenarios[`${jump.id}-landing`] = {
      distance: jump.landingEnd - 90,
      speed: 0,
      lateral: 0,
      heading: 0,
    };
  }
  const checkpointDistances = [
    0,
    ...jumps.map((j) => j.landingStart),
    finishDistance,
  ];
  const checkpoints = checkpointDistances.map((distance, index) => ({
    index,
    distance,
    s: distance,
    position: sample(distance).position,
    quaternion: sample(distance).quaternion,
  }));
  const bounds = new T.Box3();
  for (let s = 0; s <= length; s += 8) bounds.expandByPoint(sample(s).position);
  for (const tube of tubes) {
    for (let s = tube.start; s <= tube.end; s += 8) {
      const { halfWidth } = tubeSurface.profileAt(s);
      for (let column = 0; column <= 16; column++)
        bounds.expandByPoint(
          tubeSurface.sampleSurface(s, halfWidth * (column / 8 - 1)).position,
        );
    }
  }
  bounds.expandByScalar(WIDTH / 2 + 4);
  const isGap = (s) => jumps.some((j) => s > j.takeoff && s < j.landingStart);
  const nearestSourceAt = (position, { sourceHint } = {}) => {
    const score = (source) => {
      const p = rawPoint(source);
      return (
        (p.x - position.x) ** 2 +
        (p.z - position.z) ** 2 +
        (Number.isFinite(position.y) ? (p.y - position.y) ** 2 : 0)
      );
    };
    let bestSource = 0,
      bestScore = Infinity;
    for (let source = 0; source <= SOURCE_LENGTH; source += 5) {
      const value = score(source);
      if (
        value < bestScore - 1e-6 ||
        (Math.abs(value - bestScore) <= 1e-6 &&
          Number.isFinite(sourceHint) &&
          Math.abs(source - sourceHint) < Math.abs(bestSource - sourceHint))
      ) {
        bestSource = source;
        bestScore = value;
      }
    }
    let lo = Math.max(0, bestSource - 5),
      hi = Math.min(SOURCE_LENGTH, bestSource + 5);
    for (let i = 0; i < 30; i++) {
      const a = lo + (hi - lo) / 3,
        b = hi - (hi - lo) / 3;
      if (score(a) < score(b)) hi = b;
      else lo = a;
    }
    return (lo + hi) / 2;
  };
  return {
    id: 'shatterline-mass-driver',
    name: 'Shatterline',
    closed: false,
    geometryVersion: 'shatterline-ignition-v2',
    aiScaleWithPace: true,
    aiCornerLoad: { easy: 20, medium: 37 },
    descentGrade: (rawPoint(0).y - rawPoint(10420).y) / finishDistance,
    pace: SHATTERLINE_PACE,
    length,
    width: WIDTH,
    finishDistance,
    groundY: -120,
    sample,
    sampleSurface: tubeSurface.sampleSurface,
    tubeProfile: tubeSurface.profileAt,
    tubes,
    tubeAt: tubeSurface.tubeAt,
    overturn,
    tubeMesh: tubeSurface.mesh,
    jumps,
    descents,
    inversions,
    variations,
    crossings,
    sections,
    checkpoints,
    scenarios,
    bounds,
    isGap,
    sourceAt,
    distanceAt,
    spineZAt,
    sourceAtSpineZ,
    // Compatibility aliases: these are spine coordinates, not physical road Z.
    worldZAt: spineZAt,
    sourceAtWorldZ: sourceAtSpineZ,
    pointAtSource: (source) => rawPoint(clamp(source, 0, SOURCE_LENGTH)),
    nearestSourceAt,
    sourceLength: SOURCE_LENGTH,
    surfaceCoverage: (s) => (isGap(s) ? 0 : 1),
    showcases: sections.map(({ id, name, showcase }) => ({
      id,
      name,
      distance: showcase,
    })),
    review: {
      kind: 'bare-track',
      description:
        'A mountain-scale downhill sprint: asymmetric double corkscrew, two curved transparent tubes joined by an exposed reverse corkscrew, banked Avalanche Sweep and crossing Scissor Dive, twelve physical gaps and three cross-valley flights.',
    },
  };
}
