import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  bindRainCauseway,
  createStormLantern,
} from '@worldkit/environment/industrial';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';
import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { sweepGeometry } from '../../../track/geometry.js';
import { framePoint } from '../../../track/frames.js';
import { createAsphalt } from '../../../track/asphalt.js';
import { createHelionCeramicMaps } from '../../helion/track/ceramic-maps.js';

export function roadIntervals(track) {
  const out = [];
  let start = -70;
  for (const j of track.jumps) {
    out.push({ start, end: j.takeoff });
    start = j.landingStart;
  }
  out.push({ start, end: track.length });
  return out;
}
// Keep the finest faces under the corkscrew. Each receiving straight has
// constant slope and crossfall for most of its length. Keep neighbouring
// edge stations identical in the render and in the physical sheet.
function runningDeck(track, range, half, twisting) {
  const profile = [
    [-half, 0],
    [half, 0],
  ];
  if (track.closed)
    return sweepGeometry(track, profile, {
      ...range,
      step: twisting ? 1.5 : range.step,
      transverseStep: twisting ? 1 : 2,
    });
  const { start, end } = range;
  const startJump = track.jumps.find((j) => j.landingStart === start);
  const limits = [start, end];
  if (startJump) limits.push(Math.min(startJump.landingEnd - 25, 19190));
  if (twisting)
    limits.push(track.inversion.start - 100, track.inversion.end + 100);
  limits.sort((a, b) => a - b);
  const segments = limits.slice(1).map((b, i) => {
    const a = limits[i];
    const coil = a < track.inversion.end && b > track.inversion.start;
    const flat = i === 0 && startJump;
    return sweepGeometry(track, profile, {
      ...range,
      start: a,
      end: b,
      step: flat ? 16 : coil ? 1.5 : 4,
      transverseStep: flat ? 5 : coil ? 1 : 2,
    });
  });
  if (segments.length === 1) return segments[0];
  const result = mergeGeometries(segments);
  for (const segment of segments) segment.dispose();
  return result;
}
// Break up the 22 km instance rows. The gutter hardware is subpixel well
// before the lamps disappear into fog. Keep full rows for collision export.
function localInstances(mesh) {
  const batches = [];
  const source = mesh.instanceMatrix.array.slice();
  const scratch = new T.Vector3(),
    origin = new T.Vector3();
  for (let start = 0; start < mesh.count;) {
    const bounds = new T.Box3();
    let end = start;
    while (end < mesh.count) {
      scratch.fromArray(source, 16 * end + 12);
      if (end === start) origin.copy(scratch);
      if (origin.distanceToSquared(scratch) > 580 ** 2) break;
      bounds.expandByPoint(scratch);
      end++;
    }
    batches.push({
      bounds,
      data: source.subarray(16 * start, 16 * end),
      visible: true,
    });
    start = end;
  }
  mesh.computeBoundingSphere();
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const reach = /grates|catchFrames|channelWater|drainPipes/.test(mesh.name)
    ? 690
    : 2300;
  return (eye) => {
    let changed = false;
    for (const batch of batches) {
      const visible = batch.bounds.distanceToPoint(eye) < reach;
      if (visible !== batch.visible) changed = true;
      batch.visible = visible;
    }
    if (!changed) return;
    mesh.count = 0;
    for (const batch of batches) {
      if (!batch.visible) continue;
      mesh.instanceMatrix.array.set(batch.data, mesh.count * 16);
      mesh.count += batch.data.length / 16;
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
}

export function createNightweirRoad({
  track,
  shape = false,
  renderer = null,
  collectSolid = null,
}) {
  const group = new T.Group();
  group.name = 'Nightweir / wet municipal causeway';
  const geometries = new Set(),
    materials = new Set(),
    half = track.width / 2;
  const mat = (name, values) => {
    const m = new T.MeshStandardMaterial({ name, ...values });
    materials.add(m);
    return m;
  };
  // Each seventh grate carries a paired lantern. Keep the post cap, throw
  // and reflected streak in the local road frame, even through a full roll.
  const pitch = 84,
    first = 78,
    height = 8.3,
    offset = half + 3.8;
  const asphalt =
    !shape && !collectSolid && renderer
      ? createAsphalt(renderer, track.width, {
          uvLength: 12,
          label: 'Nightweir',
          moisture: 0.32,
        })
      : null;
  const deck =
    asphalt?.material ??
    mat('Nightweir / neutral driving sheet', {
      color: '#455057',
      roughness: 0.75,
    });
  if (asphalt) {
    deck.normalScale.set(0.58, 0.58);
    bindRainCauseway(deck, {
      width: track.width,
      lanes: 3,
      first,
      pitch,
      height,
      offset,
      bounded: !track.closed,
    });
    if (!track.closed)
      appendShaderPatch(deck, '/nightweir-wet-edge', (shader) => {
        // On the horizon the helper pixels of a 2x2 derivative quad can
        // collapse to the same paving coordinate. A zero basis must not feed
        // non-finite HDR values into the bloom chain across the windscreen.
        shader.fragmentShader = replaceShader(
          shader.fragmentShader,
          '#include <opaque_fragment>',
          `if(any(isnan(outgoingLight))||any(isinf(outgoingLight)))outgoingLight=diffuseColor.rgb*.4;
        #include <opaque_fragment>`,
        );
      });
  }

  const concrete = mat('Nightweir / damp precast curb', {
    color: '#87908c',
    roughness: 0.82,
    metalness: 0.025,
  });
  const iron = mat('Nightweir / blackened drain castings', {
    color: '#28353a',
    roughness: 0.4,
    metalness: 0.76,
  });
  const rust = mat('Nightweir / oxide bridge steel', {
    color: '#853824',
    roughness: 0.57,
    metalness: 0.6,
  });
  const lamp = mat('Nightweir / warm road lantern glass', {
    color: '#e9b474',
    emissive: '#ffac4c',
    emissiveIntensity: 3.9,
    roughness: 0.36,
  });
  const drainWater = mat('Nightweir / retained gutter water', {
    color: '#14282d',
    roughness: 0.18,
    metalness: 0.25,
  });
  const red = mat('Nightweir / outboard spillway indicators', {
    color: '#c45032',
    emissive: '#913018',
    emissiveIntensity: 0.6,
    roughness: 0.55,
  });
  const concreteMaps =
    !shape && !collectSolid
      ? createHelionCeramicMaps(renderer, [concrete])
      : null;
  const add = (name, g, m, info, side = 1) => {
    // The outward profiles mirror across the road. Restore front faces on
    // the mirrored render sheet without changing any collision triangles.
    if (side < 0 && !collectSolid) {
      const index = g.index.array;
      for (let i = 0; i < index.length; i += 3) {
        const firstVertex = index[i];
        index[i] = index[i + 1];
        index[i + 1] = firstVertex;
      }
      g.computeVertexNormals();
    }
    geometries.add(g);
    const mesh = new T.Mesh(g, m);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.roadSurface = mesh.userData.drivingSurface =
      info?.kind === 'deck';
    group.add(mesh);
    if (info && collectSolid) collectSolid({ name, geometry: g, ...info });
    return mesh;
  };
  for (const [i, run] of roadIntervals(track).entries()) {
    const range = { ...run, step: 4, uvScale: 12 },
      route = { start: Math.max(0, run.start), end: run.end };
    const twisting = track.inversions.some(
      (roll) => roll.start < run.end && roll.end > run.start,
    );
    const sheet = add(
      'Asphalt deck ' + i,
      runningDeck(track, range, half, twisting),
      deck,
      { kind: 'deck', ...route },
    );
    if (!track.closed && !shape && !collectSolid) {
      // No lamp exists over an open gap, or on the start extension. Bound
      // the projected pool of light by the actual posts on this deck.
      // Mark only the takeoff and receiving edges of physical gaps.
      const limits = new T.Float32BufferAttribute(
        sheet.geometry.attributes.position.count * 4,
        4,
      );
      const from = Math.max(0, Math.ceil((run.start - first) / pitch)),
        to = Math.floor((run.end - first) / pitch);
      const arrival = i === 0 ? run.start - 100 : run.start,
        launch = i === track.jumps.length ? run.end + 100 : run.end;
      for (let k = 0; k < limits.count; k++)
        limits.setXYZW(k, from, to, arrival, launch);
      sheet.geometry.setAttribute('postRange', limits);
    }
    add(
      'Bridge steel soffit ' + i,
      sweepGeometry(
        track,
        [
          [half, 0],
          [half + 1, -1.8],
          [half - 2, -5.5],
          [-half + 2, -5.5],
          [-half - 1, -1.8],
          [-half, 0],
        ],
        range,
      ),
      rust,
      { kind: 'structure', ...route },
    );
    for (const side of [-1, 1]) {
      const curb = add(
        'Precast curb ' + i + ' ' + side,
        sweepGeometry(
          track,
          [
            [side * half, 0],
            [side * (half + 0.3), 1.0],
            [side * (half + 1.3), 1.2],
            [side * (half + 1.8), 0.7],
            [side * (half + 1.8), -2.7],
          ],
          range,
        ),
        concrete,
        { kind: 'rail', roadBoundary: true, ...route },
        side,
      );
      // Precast carries its own physical substrate scale; asphalt retains its 2.05 m repeat.
      const uv = curb.geometry.attributes.uv,
        coord = curb.geometry.attributes.roadCoord;
      for (let k = 0; k < uv.count; k++)
        uv.setXY(k, uv.getX(k) * 1.8, coord.getX(k));
      add(
        'Open storm gutter ' + i + ' ' + side,
        sweepGeometry(
          track,
          [
            [side * (half + 1.5), 0.35],
            [side * (half + 2), -1.8],
            [side * (half + 4.2), -1.9],
            [side * (half + 4.8), 0.4],
          ],
          range,
        ),
        iron,
        { kind: 'structure', ...route },
        side,
      );
    }
    for (const s of [run.start, run.end]) {
      const f = track.sample(s),
        g = new T.PlaneGeometry(track.width, 5.5);
      g.applyMatrix4(
        new T.Matrix4().compose(
          framePoint(f, 0, -2.75),
          f.quaternion,
          new T.Vector3(1, 1, 1),
        ),
      );
      add(
        'Finite bridge end ' + i + ' ' + s,
        g,
        iron,
        { kind: 'structure', ...route },
        s === run.start ? -1 : 1,
      );
    }
  }
  const unit = new T.BoxGeometry(1, 1, 1),
    formed = new RoundedBoxGeometry(1, 1, 1, 1, 0.06);
  geometries.add(unit);
  geometries.add(formed);
  const lists = {
    grates: [],
    posts: [],
    hoods: [],
    glass: [],
    markers: [],
    underframes: [],
    channelWater: [],
    catchFrames: [],
    drainPipes: [],
  };
  const fixtures = [];
  const place = (list, f, x, y, z, w, h, d) =>
    list.push(
      new T.Matrix4().compose(
        framePoint(f, x, y).addScaledVector(f.tangent, z),
        f.quaternion,
        new T.Vector3(w, h, d),
      ),
    );
  for (let s = 6; s < track.length; s += 12) {
    if (track.isGap(s)) continue;
    const f = track.sample(s);
    for (const side of [-1, 1]) {
      for (const dz of [-0.7, 0, 0.7])
        place(lists.grates, f, side * (half + 3.1), 0.3, dz, 3.2, 0.22, 0.24);
      if (Math.round(s / 12) % 4 === 0)
        place(lists.markers, f, side * (half + 1.2), 1.35, 0, 0.45, 0.28, 2.4);
    }
    if (f.up.y > 0.75) {
      for (const side of [-1, 1])
        place(
          lists.channelWater,
          f,
          side * (half + 3.1),
          -1.63,
          0,
          2.15,
          0.04,
          11.8,
        );
    }
    if (s >= first && (s - first) % pitch === 0) {
      if (f.up.y > 0.75) {
        for (const side of [-1, 1]) {
          for (const dz of [-2, 2])
            place(
              lists.catchFrames,
              f,
              side * (half + 3.1),
              -0.5,
              dz,
              3.8,
              2.6,
              0.45,
            );
          place(
            lists.catchFrames,
            f,
            side * (half + 4.7),
            -0.5,
            0,
            0.45,
            2.6,
            4.3,
          );
          place(lists.drainPipes, f, side * (half + 3.2), -4.5, 0, 1.4, 6, 1.4);
        }
      }
      for (const side of [-1, 1]) {
        place(lists.posts, f, side * offset, 4.1, 0, 0.6, 8.2, 0.7);
        place(lists.hoods, f, side * offset, height, 0, 3.4, 0.9, 2.5);
        place(lists.glass, f, side * offset, height - 0.45, 0, 2.6, 0.14, 1.8);
        // Aim the warm fill just inside the rail to light the apron.
        fixtures.push(framePoint(f, side * (half + 0.15), height - 1.55));
      }
      place(lists.underframes, f, 0, -6.8, 0, track.width + 10, 2.6, 3.5);
    }
  }
  for (const [id, material] of [
    ['grates', iron],
    ['posts', iron],
    ['hoods', iron],
    ['glass', lamp],
    ['markers', red],
    ['underframes', rust],
    ['channelWater', drainWater],
    ['catchFrames', iron],
    ['drainPipes', rust],
  ]) {
    const list = lists[id],
      // Drain gratings and thin channel water are below the parapet.
      // A bevel on every single bar costs more than the entire deck.
      profile = ['hoods', 'glass'].includes(id) ? formed : unit,
      mesh = new T.InstancedMesh(profile, material, list.length);
    mesh.name = 'Nightweir / ' + id;
    list.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.castShadow = id !== 'glass';
    mesh.receiveShadow = true;
    group.add(mesh);
    if (
      collectSolid &&
      ['posts', 'hoods', 'underframes', 'catchFrames', 'drainPipes'].includes(
        id,
      )
    )
      list.forEach((matrix, i) =>
        collectSolid({
          name: id + ' ' + i,
          geometry: unit,
          matrix,
          kind: 'structure',
        }),
      );
  }
  if (!shape && !collectSolid) {
    const finishes = { steel: rust, paint: rust, fixture: lamp, dark: iron };
    const transform = new T.Matrix4();
    for (const { kind, geometry } of createStormLantern()) {
      const material = finishes[kind];
      geometries.add(geometry);
      const row = new T.InstancedMesh(geometry, material, lists.hoods.length);
      row.name = 'Nightweir / inspection lantern ' + kind;
      lists.hoods.forEach((matrix, i) =>
        row.setMatrixAt(
          i,
          transform.extractRotation(matrix).copyPosition(matrix),
        ),
      );
      group.add(row);
    }
  }
  // The downstream road runs for 22 km. Culled stretches still own
  // their exact collision skin, pickup projection and review geometry.
  const stretches = track.closed
    ? []
    : group.children.filter((mesh) => !mesh.isInstancedMesh);
  for (const mesh of stretches) mesh.geometry.computeBoundingBox();
  const rows =
    renderer && !track.closed && !collectSolid
      ? group.children.filter((m) => m.isInstancedMesh).map(localInstances)
      : [];
  fadeSunShadowEdges(group, { boundPointLights: true });
  const lamps = Array.from({ length: track.closed ? 6 : 4 }, () => {
    const l = new T.PointLight('#ffe1b7', 0, 90, 2);
    group.add(l);
    return l;
  });
  let disposed = false;
  return {
    group,
    ready: Promise.all([asphalt?.ready, concreteMaps?.ready]),
    setReflection(texture) {
      for (const m of [deck, concrete, iron, rust, drainWater]) {
        m.envMap = texture;
        m.envMapIntensity = 0.75;
        m.needsUpdate = true;
      }
    },
    update({ camera } = {}) {
      if (!camera) return;
      for (const select of rows) select(camera.position);
      for (const mesh of stretches)
        mesh.visible =
          mesh.geometry.boundingBox.distanceToPoint(camera.position) < 4700;
      const near = fixtures
        .map((p) => ({ p, d: p.distanceToSquared(camera.position) }))
        .sort((a, b) => a.d - b.d);
      lamps.forEach((l, i) => {
        const f = near[i];
        // Preserve the warmed shader's light count as fixtures enter/leave range.
        l.intensity = f && f.d < 180 * 180 ? 108 : 0;
        if (f) l.position.copy(f.p);
      });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      group.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
      });
      asphalt?.dispose();
      concreteMaps?.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      group.clear();
    },
  };
}
