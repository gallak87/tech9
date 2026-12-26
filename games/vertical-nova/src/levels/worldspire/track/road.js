import * as T from 'three';
import {
  createBridgeClasp,
  finishMineralBridge,
} from '@worldkit/environment/basilica';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createWorldspireFinish, setMetreUV, inlayCourse } from './finish.js';
import { sweepGeometry, boxProfile } from '../../../track/geometry.js';
import { roadVisibility } from './visibility.js';
import { addMarkers } from './markers.js';
import { carrierTransforms } from './carriers.js';
import { framePoint } from '../../../track/frames.js';

export function roadIntervals(track) {
  const out = [];
  let start = -70;
  for (const jump of track.jumps) {
    out.push({ start, end: jump.takeoff });
    start = jump.landingStart;
  }
  out.push({ start, end: track.length });
  return out;
}
export function createWorldspireRoad({
  track,
  shape = false,
  collectSolid = null,
  renderer = null,
}) {
  const group = new T.Group();
  group.name = 'Worldspire / ivory magnetic causeway';
  const geometries = new Set(),
    materials = new Set(),
    half = track.width / 2;
  const mat = (name, options) => {
    const M =
      /mineral ceramic|formed coping|cleft obsidian|jade inclusions/.test(
        name,
      ) && !shape
        ? T.MeshPhysicalMaterial
        : T.MeshStandardMaterial;
    const m = new M({ name, ...options });
    materials.add(m);
    return m;
  };
  const ivory = mat('Worldspire / sealed mineral ceramic', {
    color: shape ? '#a4abae' : '#e4d7bf',
    roughness: 0.68,
    metalness: 0.035,
  });
  if (!shape && !collectSolid) {
    ivory.clearcoat = 0.45;
    ivory.clearcoatRoughness = 0.245;
    ivory.normalScale.set(0.48, 0.48);
    ivory.clearcoatNormalScale.set(0.18, 0.18);
  }
  const bronze = mat('Worldspire / bronze folded carriers', {
    color: '#ac8057',
    roughness: 0.44,
    metalness: 0.61,
  });
  const dark = mat('Worldspire / charcoal ceramic keel', {
    color: '#24222b',
    roughness: 0.62,
    metalness: 0.3,
  });
  const edge = mat('Worldspire / bronze formed coping', {
    color: '#825d46',
    roughness: 0.5,
    metalness: 0.6,
  });
  if (!shape && !collectSolid) {
    finishMineralBridge({ deck: ivory, coping: edge, halfWidth: half });
    inlayCourse(ivory, track);
  }
  const socket = mat('Worldspire / cast bronze beacon socket', {
    vertexColors: true,
    metalness: 0.64,
    roughness: 0.38,
  });
  const teal = mat('Worldspire / cool portal guidance', {
    vertexColors: true,
    color: '#066756',
    emissive: '#0fffd0',
    emissiveIntensity: 1.85,
    roughness: 0.5,
  });
  const amber = mat('Worldspire / amber departure cores', {
    color: '#ff963b',
    emissive: '#ff832b',
    emissiveIntensity: 2.1,
    roughness: 0.5,
  });
  const mineral = mat('Worldspire / cleft obsidian', {
    color: '#a99fa9',
    roughness: 0.32,
    metalness: 0.08,
    ...(!shape && { clearcoat: 0.72, clearcoatRoughness: 0.18 }),
  });
  const jade = mat('Worldspire / recessed jade inclusions', {
    color: '#86d3bc',
    roughness: 0.21,
    metalness: 0.12,
    ...(!shape && { clearcoat: 0.8, clearcoatRoughness: 0.17 }),
    emissive: '#194b39',
    emissiveIntensity: 0.48,
  });
  const finishMaps =
    !shape && !collectSolid
      ? createWorldspireFinish(renderer, [ivory, edge], [mineral])
      : null;
  if (!shape) {
    edge.clearcoat = 0.2;
    edge.clearcoatRoughness = 0.4;
    edge.normalScale.set(0.4, 0.4);
  }
  const add = (name, geo, m, info) => {
    geometries.add(geo);
    if (!shape && [ivory, mineral].includes(m)) setMetreUV(geo);
    // Unfold the four 1.6 x 1.3 m coping faces around the same perimeter.
    if (!shape && m === edge) setMetreUV(geo, [0, 1.6, 2.9, 4.5]);
    const o = new T.Mesh(geo, m);
    o.name = name;
    o.castShadow = true;
    o.receiveShadow = true;
    o.userData.drivingSurface = info?.kind === 'deck';
    o.userData.roadSurface = info?.kind === 'deck';
    group.add(o);
    if (info && collectSolid) collectSolid({ name, geometry: geo, ...info });
    return o;
  };
  // Split the plain shelves from the twisting limbs. Use identical profiles
  // and station rows for the shoulder, keel and support surface. Changing
  // banks need fine diagonal spacing across all 54 metres of ceramic.
  for (const [i, run] of roadIntervals(track).entries()) {
    const turnStart = i ? track.jumps[i - 1].landingEnd - 50 : run.start;
    const turnEnd = Math.min(run.end, track.finishDistance);
    const limits = [run.start, turnStart];
    const n = Math.ceil((turnEnd - turnStart) / 1850);
    for (let j = 1; j < n; j++)
      limits.push(turnStart + ((turnEnd - turnStart) * j) / n);
    limits.push(turnEnd, run.end);
    for (let j = 1; j < limits.length; j++) {
      const start = limits[j - 1],
        end = limits[j];
      if (start >= end) continue;
      const name = i + '-' + j;
      const flat = end <= turnStart || start >= turnEnd;
      const range = { start, end, step: flat ? 12 : 3 };
      const route = { start: Math.max(0, start), end };
      add(
        'Deck ' + name,
        sweepGeometry(
          track,
          [
            [-half, 0],
            [half, 0],
          ],
          {
            ...range,
            transverseStep: flat ? 4.5 : 1.5,
          },
        ),
        ivory,
        { kind: 'deck', ...route },
      );
      add(
        'Keel ' + name,
        sweepGeometry(
          track,
          [
            [half, 0],
            [half + 2.2, -2],
            [half - 3, -7],
            [-half + 3, -7],
            [-half - 2.2, -2],
            [-half, 0],
          ],
          range,
        ),
        dark,
        { kind: 'structure', ...route },
      );
      for (const side of [-1, 1]) {
        add(
          'Coping ' + name + ' ' + side,
          sweepGeometry(
            track,
            boxProfile(side * (half + 0.8), 0.65, 1.6, 1.3),
            range,
          ),
          edge,
          { kind: 'rail', roadBoundary: true, ...route },
        );
        const channel = [
          [side * (half + 1.56), 0.25],
          [side * (half + 2.2), -0.59],
          [side * (half + 4.2), -0.59],
          [side * (half + 4.8), 1.41],
          [side * (half + 5.6), 0.86],
          [side * (half + 5.8), -2.7],
          [side * (half - 1.1), -4.7],
        ];
        if (side < 0) channel.reverse();
        add(
          'Mineral cleft ' + name + ' ' + side,
          sweepGeometry(track, channel, range),
          mineral,
          { kind: 'structure', ...route },
        );
      }
    }
    const outline = new T.Shape();
    outline.moveTo(-half, 0);
    outline.lineTo(-half - 2.2, -2);
    outline.lineTo(-half + 3, -7);
    outline.lineTo(half - 3, -7);
    outline.lineTo(half + 2.2, -2);
    outline.lineTo(half, 0);
    for (const s of [run.start, run.end]) {
      const f = track.sample(s);
      const g = new T.ShapeGeometry(outline);
      if (s === run.start) g.rotateY(Math.PI);
      g.applyQuaternion(f.quaternion);
      g.translate(f.position.x, f.position.y, f.position.z);
      add('Deck end ' + i + ' ' + s, g, dark, {
        kind: 'structure',
        start: Math.max(0, run.start),
        end: run.end,
      });
    }
  }
  // Repeated broad load arms attach every exposed length to the actual spire.
  {
    const box = new T.BoxGeometry(1, 1, 1);
    const formed = new RoundedBoxGeometry(1, 1, 1, 1, 0.08);
    geometries.add(formed);
    const crystal = new T.DodecahedronGeometry(0.64, 0);
    const facets = [];
    for (let i = 0; i < crystal.attributes.normal.count; i++) {
      const n = crystal.attributes.normal;
      const v =
        0.22 +
        0.78 *
          Math.pow(
            Math.max(0, n.getX(i) * 0.7 + n.getY(i) * 0.45 + n.getZ(i) * 0.4),
            2,
          );
      facets.push(v, v, v);
    }
    crystal.setAttribute('color', new T.Float32BufferAttribute(facets, 3));
    jade.vertexColors = true;
    geometries.add(crystal);
    const profile = new T.Shape();
    [
      [-0.5, -0.5],
      [0.5, -0.5],
      [0.5, -0.32],
      [0.16, -0.32],
      [0.16, 0.32],
      [0.5, 0.32],
      [0.5, 0.5],
      [-0.5, 0.5],
      [-0.5, 0.32],
      [-0.16, 0.32],
      [-0.16, -0.32],
      [-0.5, -0.32],
    ].forEach(([x, z], i) => (i ? profile.lineTo(x, z) : profile.moveTo(x, z)));
    profile.closePath();
    const armSection = new T.ExtrudeGeometry(profile, {
      depth: 0.96,
      bevelEnabled: true,
      bevelSize: 0.018,
      bevelThickness: 0.02,
      bevelSegments: 1,
      steps: 1,
    });
    armSection.rotateX(Math.PI / 2);
    armSection.translate(0, 0.48, 0);
    geometries.add(armSection);
    geometries.add(box);
    const {
      arms: transforms,
      shoes: seats,
      collars,
      rims: trims,
    } = carrierTransforms(track, roadIntervals(track));
    if (collars.length) {
      const collarMetal = mat('Worldspire / oxidised bronze', {
        color: '#694c3c',
        metalness: 0.54,
        roughness: 0.55,
      });
      for (const [name, list, material] of [
        ['splices', collars, collarMetal],
        ['rims', trims, bronze],
      ]) {
        const parts = new T.InstancedMesh(box, material, list.length);
        parts.name = 'Worldspire / carrier ' + name;
        list.forEach((m, i) => parts.setMatrixAt(i, m));
        parts.receiveShadow = true;
        group.add(parts);
      }
    }
    const arms = new T.InstancedMesh(armSection, bronze, transforms.length);
    transforms.forEach((m, i) => arms.setMatrixAt(i, m));
    arms.name = 'Worldspire / radial bronze load arms';
    arms.castShadow = arms.receiveShadow = true;
    group.add(arms);
    const shoes = new T.InstancedMesh(formed, dark, seats.length);
    seats.forEach((m, i) => shoes.setMatrixAt(i, m));
    shoes.name = 'Worldspire / seated load-arm shoes';
    shoes.castShadow = true;
    shoes.receiveShadow = true;
    group.add(shoes);
    if (collectSolid)
      seats.forEach((matrix, i) =>
        collectSolid({
          name: 'Radial seat ' + i,
          geometry: box,
          matrix,
          kind: 'structure',
        }),
      );
    if (collectSolid)
      transforms.forEach((matrix, i) =>
        collectSolid({
          name: 'Radial load arm ' + i,
          geometry: box,
          matrix,
          kind: 'structure',
        }),
      );
    // Seated bronze bridge clasps cross the recessed mineral cleft. They remain
    // outside the coping and below its crown, so they never decorate the lane.
    const clasp = createBridgeClasp();
    geometries.add(clasp);
    const clasps = [],
      inclusions = [];
    for (let s = 10; s < track.length; s += 26) {
      if (track.isGap(s) || track.isGap(s + 7) || track.isGap(s - 7)) continue;
      const f = track.sample(s);
      for (const side of [-1, 1]) {
        clasps.push(
          new T.Matrix4().compose(
            framePoint(f, side * (half + 3.25), 0.26),
            f.quaternion,
            new T.Vector3(4, 0.38, 1.8),
          ),
        );
        if (Math.sin(s * 0.137 + side) > -0.15)
          inclusions.push(
            new T.Matrix4().compose(
              framePoint(f, side * (half + 3.15), -0.16),
              f.quaternion,
              new T.Vector3(1.25, 0.7, 3.5 + (Math.sin(s * 0.14) + 1) * 2),
            ),
          );
      }
    }
    for (const [name, list, material] of [
      ['Worldspire / cleft bridge clasps', clasps, bronze],
      ['Worldspire / sub-surface jade', inclusions, jade],
    ]) {
      const detail = new T.InstancedMesh(
        material === jade ? crystal : clasp,
        material,
        list.length,
      );
      list.forEach((m, i) => detail.setMatrixAt(i, m));
      detail.name = name;
      detail.castShadow = true;
      detail.receiveShadow = true;
      group.add(detail);
    }
  }
  addMarkers({
    track,
    group,
    geometries,
    collectSolid,
    socket,
    teal,
    amber,
    bronze,
    dark,
    materials: !shape && !collectSolid ? materials : null,
  });
  return {
    group,
    update:
      renderer && !shape && !collectSolid
        ? roadVisibility(group, geometries)
        : undefined,
    ready: finishMaps?.ready?.then(() => {
      jade.normalMap = ivory.normalMap;
      jade.normalScale.set(0.42, 0.42);
      jade.needsUpdate = true;
      for (const m of [bronze, dark]) {
        m.normalMap = ivory.normalMap;
        m.normalScale.set(0.22, 0.22);
        m.roughnessMap = ivory.roughnessMap;
        m.needsUpdate = true;
      }
    }),
    setReflection(texture) {
      for (const m of [ivory, edge, bronze, mineral, jade, socket]) {
        m.envMap = texture;
        m.envMapIntensity = 0.75;
        m.needsUpdate = true;
      }
    },
    dispose() {
      group.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
      });
      finishMaps?.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      group.clear();
    },
  };
}
