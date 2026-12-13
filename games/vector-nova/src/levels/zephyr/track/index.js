import { finishHabitatSignal } from '@worldkit/environment/habitat';
import {
  createZephyrWeave,
  finishBasilicaRaceway,
  createBasilicaShoeGeometry,
} from '@worldkit/environment/basilica';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  boxProfile,
  beamTransform,
  sweepGeometry,
} from '../../../track/geometry.js';
import { finishZephyrMaterial } from '../environment/materials.js';
import { framePoint } from '../../../track/frames.js';
import { finishZephyrLighting } from '../environment/lighting.js';
export { createZephyrTrack } from './model.js';

export const ZEPHYR_ROAD_CLEARANCE = Object.freeze({
  curbInner: 16,
  sailInnerAtCameraHeight: 20,
  sailOuter: 30,
  sailHeight: 15,
  cameraHalfWidth: 18,
  supportTop: -2.2,
});

export function zephyrSupportedRanges(track) {
  const ranges = [];
  let start = 0;
  for (const jump of track.jumps) {
    ranges.push({ start, end: jump.takeoff });
    start = jump.landingStart;
  }
  ranges.push({ start, end: track.length });
  return ranges;
}

// Sails never lean into the raceway: at chase-camera height their inner face is
// already beyond ±20m. The road and its visible bronze structure end at each lip.
export function createZephyrRoad(track, { shape = false, settings = {} } = {}) {
  const group = new THREE.Group();
  if (!shape)
    group.userData.finishDevice = (device, materials) => {
      if (device.id === 'halo-exit-ion')
        for (const m of Object.values(materials)) finishHabitatSignal(m);
    };
  group.name = shape
    ? 'Zephyr / route massing'
    : 'Zephyr / woven bridges and bronze keels';
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  const material = (parameters) => {
    const result = new THREE.MeshStandardMaterial(parameters);
    materials.add(result);
    return result;
  };
  const maps = shape ? [] : createZephyrWeave();
  maps.forEach((texture) => textures.add(texture));
  const graphite = material({
    name: 'Zephyr / coated structural graphite twill',
    color: shape ? 0x52636b : 0xa4a8aa,
    roughness: shape ? 0.52 : 0.5,
    metalness: shape ? 0.44 : 0.22,
    map: maps[0] ?? null,
    normalMap: maps[1] ?? null,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: maps[2] ?? null,
    envMapIntensity: 1,
  });
  const induction = material({
    color: shape ? 0x6f858b : 0x455e64,
    roughness: 0.62,
    metalness: 0.45,
  });
  const bronze = material({
    color: shape ? 0x7f8c91 : 0xb38456,
    roughness: 0.56,
    metalness: 0.67,
  });
  const bronzeDark = material({
    color: shape ? 0x4b5a60 : 0x554230,
    roughness: 0.72,
    metalness: 0.56,
  });
  const pale = material({
    color: shape ? 0xaab7ba : 0xd2c9b3,
    roughness: 0.86,
    metalness: 0.08,
  });
  const silk = material({
    color: shape ? 0x8f9b9f : 0xd6c9aa,
    roughness: 0.95,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const cue = material({
    color: 0xd6e5d9,
    emissive: 0x86b4ae,
    emissiveIntensity: shape ? 0 : 0.34,
    roughness: 0.68,
  });
  if (!shape) {
    bronze.name = 'Zephyr bridge bronze';
    bronzeDark.name = 'Zephyr bridge bronze shadow';
    pale.name = 'Zephyr worn bridge limestone';
    for (const surface of [bronze, bronzeDark, pale])
      finishZephyrMaterial(surface);
    finishBasilicaRaceway({
      graphite,
      induction,
      silk,
      halo: track.sections.find((s) => s.id === 'halo'),
      ascent: track.sections.find((s) => s.id === 'cloudspire'),
      curtains: (track.curtains ?? []).map((c) => c.s),
      takeoffs: track.jumps.map((jump) => jump.takeoff),
    });
  }
  const buckets = new Map();
  function addGeometry(name, geometry, surface, data = {}) {
    const key = `${name}:${surface.uuid}`;
    if (!buckets.has(key))
      buckets.set(key, { name, material: surface, geometries: [], data });
    buckets.get(key).geometries.push(geometry);
  }
  const ranges = zephyrSupportedRanges(track);
  const strip = (name, profile, surface, extra = {}, step = 4.5) => {
    for (const range of ranges)
      addGeometry(
        name,
        sweepGeometry(track, profile, { ...range, step, uvScale: 2.5 }),
        surface,
        extra,
      );
  };
  // A single partitioned deck shares every longitudinal row. Induction bands
  // are part of the surface, so bank transitions cannot expose coplanar stripes.
  // Small transverse cells keep whole-hull clearance smooth through the wall
  // ride while sharing these exact faces with continuous native road support.
  const deckCuts = [-16, -14.4, -14, -5.15, -3.5, 3.5, 5.15, 14, 14.4, 16];
  for (let i = 0; i < deckCuts.length - 1; i++) {
    const a = deckCuts[i],
      b = deckCuts[i + 1];
    const surface =
      i === 1 || i === 7 ? pale : i === 3 || i === 5 ? induction : graphite;
    for (const range of ranges) {
      const geometry = sweepGeometry(
        track,
        [
          [a, 0],
          [b, 0],
        ],
        { ...range, step: 3, transverseStep: 1, uvScale: 2.5 },
      );
      const uv = geometry.attributes.uv;
      for (let j = 0; j < uv.count; j++)
        uv.setX(j, (a + 16 + uv.getX(j) * (b - a)) / 32);
      addGeometry('Woven deck with inset induction bands', geometry, surface, {
        drivingSurface: true,
        roadSurface: true,
      });
    }
  }
  strip(
    'Bronze folded bridge shoulders',
    [
      [16, -0.08],
      [16, -2.2],
      [10, -4.2],
      [0, -8],
      [-10, -4.2],
      [-16, -2.2],
      [-16, -0.08],
    ],
    bronzeDark,
  );
  strip(
    'Deep bronze load-bearing keel',
    [
      [-2.7, -4.1],
      [-1, -12],
      [1, -12],
      [2.7, -4.1],
    ],
    bronze,
  );
  for (const side of [-1, 1]) {
    const curbProfile = [
      [16, 0],
      [16, 1.04],
      [16.18, 1.24],
      [16.92, 1.24],
      [17.1, 1.04],
      [17.1, 0],
      [16, 0],
    ].map(([x, y]) => [side * x, y]);
    if (side < 0) curbProfile.reverse();
    // The 3 m deck and the 5.2 m curb are independent collision skins.
    // A folded return below both closes sightlines through banked joints.
    const lip = [
      [15.63, -0.13],
      [16.42, -0.13],
      [16.42, 0.37],
    ].map(([x, y]) => [x * side, y]);
    if (side < 0) lip.reverse();
    strip('Bronze curb flashing', lip, bronzeDark, {}, 5.2);
    strip('Continuous pale compact curb', curbProfile, pale, {}, 5.2);
    strip(
      'Bronze curb cap',
      boxProfile(side * 16.55, 1.28, 1.25, 0.24),
      bronze,
    );
  }
  const box = new THREE.BoxGeometry(1, 1, 1);
  const quaternion = new THREE.Quaternion();
  const matrix = new THREE.Matrix4();
  const addBox = (name, frame, x, y, z, width, height, depth, surface) => {
    matrix.compose(
      framePoint(frame, x, y, z),
      frame.quaternion,
      new THREE.Vector3(width, height, depth),
    );
    addGeometry(name, box.clone().applyMatrix4(matrix), surface);
  };
  const addBeam = (name, a, b, width, depth, surface) => {
    const transform = beamTransform(a, b, width, depth);
    matrix.compose(transform.position, transform.quaternion, transform.scale);
    addGeometry(name, box.clone().applyMatrix4(matrix), surface);
  };
  for (let s = 20; s < track.length; s += 38) {
    if (track.isGap(s) || track.isGap(s - 5) || track.isGap(s + 5)) continue;
    const frame = track.sample(s);
    for (const side of [-1, 1]) {
      addBox(
        'Articulated curb saddles',
        frame,
        side * 17.1,
        -0.9,
        0,
        3.2,
        2.4,
        2.6,
        bronzeDark,
      );
      if (!shape)
        addBeam(
          'Diagonal bronze tension ties',
          framePoint(frame, side * 16.8, -1.6, 0),
          framePoint(frame, side * 2, -9.6, 0),
          0.52,
          0.75,
          bronze,
        );
    }
  }
  const shoe = createBasilicaShoeGeometry();
  const addShoe = (frame, side, width = 1) => {
    const part = shoe.clone().translate(-16, 0, 0).scale(width, 1, 1);
    if (side < 0) part.rotateY(Math.PI);
    matrix.makeRotationFromQuaternion(frame.quaternion);
    matrix.setPosition(framePoint(frame, side * 16, 0));
    addGeometry(
      'Cast bronze bridge sockets',
      part.applyMatrix4(matrix),
      bronze,
    );
  };
  const sailSpacing = settings.quality === 'low' ? 112 : 84;
  const sailEnvelope = [];
  for (let s = 40; s < track.length; s += sailSpacing) {
    if (
      track.isGap(s) ||
      track.jumps.some(
        (jump) => s > jump.takeoff - 55 && s < jump.landingStart + 110,
      )
    )
      continue;
    // Cathedral windows need open architecture views. Interior curbs remain.
    if (
      s > track.landmarks.roseWindow.s - 60 &&
      s < track.jumps[1].takeoff + 30
    )
      continue;
    for (const side of [-1, 1]) {
      if (
        side < 0 &&
        s > track.landmarks.cloudspire.start - 40 &&
        s < track.landmarks.cloudspire.end + 60
      )
        continue;
      const offset = side > 0 ? 0 : 19;
      const station = s + offset;
      if (track.isGap(station)) continue;
      const frame = track.sample(station);
      // Each foot has its own station. A rigid 20 m tangent made the
      // trailing pin float above, and sometimes inside, the banked curb.
      for (const z of [-9, 11]) addShoe(track.sample(station + z), side);
      const points = [
        [18.1, 0.3, -9],
        [20.2, 3.3, -9],
        [24.5, 11, -4],
        [30, 15, 5],
        [26.5, 4, 11],
        [18.1, 0.3, 11],
      ].map(([x, y, z]) => framePoint(track.sample(station + z), side * x, y));
      // Curved stitched gores leave the lower edge and alternate frames open.
      // Each transverse slice bows outward; no fabric enters the chase tube.
      const fullPanel = Math.floor(s / sailSpacing) % 3 !== 1;
      if (!shape && fullPanel) {
        const vertices = [],
          uv = [],
          indices = [];
        for (let row = 0; row <= 12; row++) {
          const t = row / 12;
          const lower = points[1].clone().lerp(points[5], t);
          const upper = points[2]
            .clone()
            .lerp(points[3], Math.min(1, t * 2))
            .lerp(points[4], Math.max(0, t * 2 - 1));
          for (let col = 0; col <= 6; col++) {
            const u = col / 6;
            const p = lower
              .clone()
              .lerp(upper, u)
              .addScaledVector(
                frame.right,
                side * Math.sin(t * Math.PI) * Math.sin(u * Math.PI) * 1.8,
              );
            vertices.push(...p.toArray());
            uv.push(t, u);
          }
        }
        for (let row = 0; row < 12; row++)
          for (let col = 0; col < 6; col++) {
            const i = row * 7 + col;
            indices.push(i, i + 1, i + 8, i, i + 8, i + 7);
          }
        const panel = new THREE.BufferGeometry();
        panel.setAttribute(
          'position',
          new THREE.Float32BufferAttribute(vertices, 3),
        );
        panel.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        panel.setIndex(indices);
        panel.computeVertexNormals();
        addGeometry('Curved stitched sailcloth gores', panel, silk);
      }
      for (const [a, b] of [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
        [4, 5],
      ])
        addBeam('Bronze sail spars', points[a], points[b], 0.44, 0.55, bronze);
      for (const [a, b] of fullPanel && !shape
        ? [[1, 5]]
        : [
            [1, 4],
            [0, 3],
            [2, 5],
          ])
        addBeam(
          'Sail tension cables',
          points[a],
          points[b],
          0.07,
          0.07,
          bronzeDark,
        );
      for (const p of [points[0], points[3], points[5]]) {
        const collar = new THREE.OctahedronGeometry(0.6, 0);
        collar.translate(p.x, p.y, p.z);
        addGeometry('Bronze spar attachment knuckles', collar, bronze);
      }
      sailEnvelope.push({
        s,
        side,
        minimumLateral: 18.1,
        cameraHeightLateral: 20.2,
        outer: 30,
        height: 15,
      });
    }
  }
  for (const jump of track.jumps) {
    for (const distance of [jump.takeoff - 3, jump.landingStart + 3]) {
      const frame = track.sample(distance);
      addBox(
        'Pale jump threshold plate',
        frame,
        0,
        0.08,
        0,
        31.7,
        0.14,
        1.1,
        pale,
      );
      for (const side of [-1, 1]) {
        addShoe(frame, side, 1.45);
        for (const [height, w, h, d] of [
          [0.76, 2.3, 1.14, 2.62],
          [1.56, 2.12, 0.61, 2.43],
          [5.9, 2.08, 0.54, 2.65],
          [9.02, 2.13, 0.36, 2.71],
        ])
          addBox(
            'Cast bronze lantern frames',
            frame,
            side * 18.8,
            height,
            0,
            w,
            h,
            d,
            bronze,
          );
        for (const dx of [-0.72, 0.72])
          addBox(
            'Cast bronze lantern frames',
            frame,
            side * 18.8 + dx,
            5.35,
            -1.23,
            0.22,
            7.27,
            0.37,
            bronze,
          );
        addBox(
          'Landing direction pillar',
          frame,
          side * 18.8,
          4.4,
          0,
          1.8,
          9,
          2.3,
          bronzeDark,
        );
        addBox(
          'Backlit landing exit cue',
          frame,
          side * 18.8,
          7.5,
          -1.2,
          1.2,
          2.8,
          0.2,
          cue,
        );
      }
    }
    // Only the unshaded route study needs separate jump marks.
    if (!shape) continue;
    for (let s = jump.takeoff - 105; s < jump.takeoff - 12; s += 22) {
      const frame = track.sample(s);
      for (const side of [-1, 1]) {
        quaternion
          .copy(frame.quaternion)
          .multiply(
            new THREE.Quaternion().setFromAxisAngle(
              new THREE.Vector3(0, 1, 0),
              side * -0.65,
            ),
          );
        matrix.compose(
          framePoint(frame, side * 10.3, 0.09),
          quaternion,
          new THREE.Vector3(0.75, 0.14, 6.2),
        );
        addGeometry(
          'Broad jump approach chevrons',
          box.clone().applyMatrix4(matrix),
          pale,
        );
      }
    }
  }
  box.dispose();
  shoe.dispose();
  for (const bucket of buckets.values()) {
    const geometry = mergeGeometries(bucket.geometries, false);
    for (const part of bucket.geometries) part.dispose();
    geometry.computeBoundingSphere();
    geometries.add(geometry);
    const mesh = new THREE.Mesh(geometry, bucket.material);
    mesh.name = bucket.name;
    mesh.receiveShadow = true;
    Object.assign(mesh.userData, bucket.data);
    group.add(mesh);
  }
  group.userData.supportedRanges = ranges;
  group.userData.sailEnvelope = sailEnvelope;
  group.userData.roadIdentity =
    'graphite structural weave / bronze keel / outward sails';
  finishZephyrLighting(group);
  let disposed = false;
  return {
    group,
    setReflection(texture) {
      if (disposed || shape) return;
      for (const surface of [graphite, induction]) {
        surface.envMap = texture;
        surface.envMapIntensity = surface === graphite ? 1.3 : 1.1;
        surface.needsUpdate = true;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const geometry of geometries) geometry.dispose();
      for (const surface of materials) surface.dispose();
      for (const owned of textures) owned.dispose();
      geometries.clear();
      materials.clear();
      textures.clear();
    },
  };
}
