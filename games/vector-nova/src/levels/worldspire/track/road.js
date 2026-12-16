import * as T from 'three';
import {
  createBridgeClasp,
  createMineralBeacon,
  finishMineralBridge,
} from '@worldkit/environment/basilica';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createWorldspireFinish, setMetreUV } from './finish.js';
import {
  sweepGeometry,
  boxProfile,
  beamTransform,
} from '../../../track/geometry.js';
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
  if (!shape && !collectSolid)
    finishMineralBridge({ deck: ivory, coping: edge, halfWidth: half });
  const socket = mat('Worldspire / cast bronze beacon socket', {
    vertexColors: true,
    metalness: 0.64,
    roughness: 0.38,
  });
  const teal = mat('Worldspire / cool portal guidance', {
    vertexColors: true,
    emissive: '#6ecfc3',
    emissiveIntensity: 1.56,
    roughness: 0.5,
  });
  const mineral = mat('Worldspire / cleft obsidian', {
    color: '#c1b7bc',
    roughness: 0.32,
    metalness: 0.08,
    clearcoat: 0.72,
    clearcoatRoughness: 0.18,
  });
  const jade = mat('Worldspire / recessed jade inclusions', {
    color: '#82aea0',
    roughness: 0.21,
    metalness: 0.12,
    clearcoat: 0.8,
    clearcoatRoughness: 0.17,
    emissive: '#194b39',
    emissiveIntensity: 0.12,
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
  for (const [i, run] of roadIntervals(track).entries()) {
    const range = { ...run, step: 4, uvScale: 12 },
      route = { start: Math.max(0, run.start), end: run.end };
    // A changing bank twists even a short panel. Keep the diagonals short
    // across the entire width, including the slaloms between jumps.
    function deck(start, end, step, suffix = '') {
      if (end <= start) return;
      add(
        'Deck ' + i + suffix,
        sweepGeometry(
          track,
          [
            [-half, 0],
            [half, 0],
          ],
          { start, end, step, transverseStep: 1, uvScale: range.uvScale },
        ),
        ivory,
        { kind: 'deck', start: Math.max(0, start), end },
      );
    }
    // Keep matching columns at the joins. The gentle landing fans and
    // braking straight need fewer rows. Resume fine spacing before the
    // heading lock releases in the final 30 m of each receiver.
    const turnStart = i ? track.jumps[i - 1].landingEnd - 50 : run.start;
    const turnEnd = Math.min(run.end, track.finishDistance);
    deck(run.start, turnStart, 8, ' receiver');
    deck(turnStart, turnEnd, 3);
    deck(turnEnd, run.end, 8, ' runout');
    add(
      'Keel ' + i,
      sweepGeometry(
        track,
        [
          [half, 0],
          [half + 1, -2],
          [half - 3, -7],
          [-half + 3, -7],
          [-half - 1, -2],
          [-half, 0],
        ],
        range,
      ),
      dark,
      { kind: 'structure', ...route },
    );
    for (const side of [-1, 1]) {
      add(
        'Coping ' + i + ' ' + side,
        sweepGeometry(
          track,
          boxProfile(side * (half + 0.8), 0.65, 1.6, 1.3),
          range,
        ),
        edge,
        { kind: 'rail', roadBoundary: true, ...route },
      );
      add(
        'Mineral cleft ' + i + ' ' + side,
        sweepGeometry(
          track,
          [
            [side * (half + 1.6), 0.25],
            [side * (half + 2.2), -0.65],
            [side * (half + 4.1), -1.6],
            [side * (half + 4.8), 1.25],
            [side * (half + 5.5), -3.1],
            [side * (half + 1.4), -4.2],
          ],
          range,
        ),
        mineral,
        { kind: 'structure', ...route },
      );
      add(
        'Bronze rim ' + i + ' ' + side,
        sweepGeometry(
          track,
          boxProfile(side * (half + 3.0), -3.4, 1.1, 2.6),
          range,
        ),
        bronze,
      );
    }
    for (const s of [run.start, run.end]) {
      const f = track.sample(s),
        g = new T.PlaneGeometry(track.width, 7);
      const matrix = new T.Matrix4().compose(
        framePoint(f, 0, -3.5),
        f.quaternion,
        new T.Vector3(1, 1, 1),
      );
      g.applyMatrix4(matrix);
      add('Deck end ' + i + ' ' + s, g, dark, { kind: 'structure', ...route });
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
    const transforms = [],
      seats = [],
      collars = [],
      trims = [];
    const spacing = 90;
    const buttress = track.jumps.find((j) => j.id === 'buttress-cut');
    const mantle = track.sections.find((section) => section.id === 'mantle');
    for (let s = spacing / 2; s < track.length; s += spacing) {
      if (
        track.isGap(s) ||
        track.inversions.some((r) => s > r.start - 130 && s < r.end + 130)
      )
        continue;
      const f = track.sample(s),
        p = framePoint(f, 0, -14),
        r = Math.hypot(p.x, p.z);
      if (r < track.spireRadius(p.y) + 55) continue;
      // Reach through the wider crown clefts to the buried mineral. At the
      // Buttress Cut, seat both banks in the thin shelf above the Heart.
      const upper = s < mantle.start;
      const radius = upper ? 0.3 : 0.58;
      const drop = upper ? r * 0.85 + 120 : r * 0.65 + 100;
      const anchor = new T.Vector3(
        p.x * radius,
        Math.max(-240, p.y - drop),
        p.z * radius,
      );
      if (s > track.inversion.end && s < buttress.takeoff)
        anchor.set(p.x * 0.5, p.y - r * 0.5, p.z * 0.5);
      else if (
        s >= buttress.landingStart &&
        s < buttress.landingEnd + spacing / 2
      )
        anchor.sub(p).setLength(130).add(p);
      const arm = beamTransform(anchor, p, 8, 14);
      // Bank the upper shoe with the keel and stop short of each jump lip.
      const lip = track.jumps.find((j) => j.takeoff > s);
      const depth = lip ? Math.min(20, 2 * (lip.takeoff - s - 0.5)) : 20;
      seats.push(
        new T.Matrix4().compose(
          anchor,
          arm.quaternion,
          new T.Vector3(13, 4, 20),
        ),
        new T.Matrix4().compose(
          framePoint(f, 0, -10.5),
          f.quaternion,
          new T.Vector3(15, 9, depth),
        ),
      );
      // Dark inset joints and bright bronze lips wrap the whole girder.
      // Each lip overlaps the central casting, leaving no shared end faces.
      if (!collectSolid && !shape) {
        const span = arm.scale.y;
        const step = span / Math.ceil(span / 55);
        for (let offset = 22; offset < span - 9; offset += step) {
          const center = p.clone().lerp(anchor, offset / span);
          collars.push(
            new T.Matrix4().compose(
              center,
              arm.quaternion,
              new T.Vector3(8.7, 3.7, 14.95),
            ),
          );
          const axial = new T.Vector3(0, 1.94, 0).applyQuaternion(
            arm.quaternion,
          );
          for (const side of [-1, 1])
            trims.push(
              new T.Matrix4().compose(
                center.clone().addScaledVector(axial, side),
                arm.quaternion,
                new T.Vector3(8.95, 0.65, 15.15),
              ),
            );
        }
      }
      transforms.push(
        new T.Matrix4().compose(arm.position, arm.quaternion, arm.scale),
      );
    }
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
    for (let s = 10; s < track.length; s += 24) {
      if (track.isGap(s)) continue;
      const f = track.sample(s);
      for (const side of [-1, 1]) {
        clasps.push(
          new T.Matrix4().compose(
            framePoint(f, side * (half + 3.25), -0.34),
            f.quaternion,
            new T.Vector3(4, 0.38, 1.8),
          ),
        );
        if (Math.sin(s * 0.137 + side) > -0.15)
          inclusions.push(
            new T.Matrix4().compose(
              framePoint(f, side * (half + 3.15), -1.35),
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
    if (!collectSolid) {
      const marks = [];
      for (const j of track.jumps) {
        for (const s of [j.takeoff - 22, j.landingStart + 12]) {
          const f = track.sample(s);
          for (const side of [-1, 1]) {
            const p = framePoint(f, side * (half + 3), 0);
            marks.push(
              new T.Matrix4().compose(p, f.quaternion, new T.Vector3(1, 1, 1)),
            );
          }
        }
      }
      const { housing, lens } = createMineralBeacon();
      for (const [geometry, material, label] of [
        [housing, socket, 'marker housings'],
        [lens, teal, 'launch and landing markers'],
      ]) {
        geometries.add(geometry);
        const set = new T.InstancedMesh(geometry, material, marks.length);
        marks.forEach((m, i) => set.setMatrixAt(i, m));
        set.name = 'Worldspire / ' + label;
        set.receiveShadow = material === socket;
        group.add(set);
      }
    }
    const finish = track.sample(track.finishDistance);
    const line = new T.Mesh(new T.PlaneGeometry(track.width, 5), bronze);
    geometries.add(line.geometry);
    line.name = 'Worldspire / Root Gate finish';
    line.position.copy(framePoint(finish, 0, 0.08));
    line.quaternion.copy(finish.quaternion);
    line.rotateX(-Math.PI / 2);
    group.add(line);
  }
  return {
    group,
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
