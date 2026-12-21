import { inlayShoulders } from './inlays.js';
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
  curbInner: 26,
  sailInnerAtCameraHeight: 30,
  sailOuter: 40,
  sailHeight: 15,
  cameraHalfWidth: 28,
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
// already beyond ±30m. The road and its visible bronze structure end at each lip.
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
  for (const map of maps) map.repeat.x = track.width / 0.8;
  const graphite = material({
    name: 'Zephyr / coated structural graphite twill',
    color: shape ? 0x52636b : 0x616d77,
    roughness: shape ? 0.52 : 0.5,
    metalness: shape ? 0.44 : 0.22,
    map: maps[0] ?? null,
    normalMap: maps[1] ?? null,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: maps[2] ?? null,
    envMapIntensity: 1,
  });
  const induction = material({
    color: shape ? 0x6f858b : 0x28444b,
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
    color: 0xb2ffdc,
    emissive: 0x5ef9be,
    emissiveIntensity: shape ? 0 : 1.25,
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
      curtains: track.jumps.map((j) => j.landingStart + 16),
      takeoffs: track.jumps.map((jump) => jump.takeoff),
    });
    inlayShoulders(graphite);
  }
  const rimLight = material({
    color: 0xffe8c4,
    emissive: 0xefaf62,
    emissiveIntensity: 0.68,
    roughness: 0.38,
  });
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
  const deckCuts = [-26, -24.4, -24, -5.15, -3.5, 3.5, 5.15, 24, 24.4, 26];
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
        { ...range, step: 3, transverseStep: 2.4, uvScale: 2.5 },
      );
      const uv = geometry.attributes.uv;
      for (let j = 0; j < uv.count; j++)
        uv.setX(j, (a + 26 + uv.getX(j) * (b - a)) / track.width);
      addGeometry('Woven deck with inset induction bands', geometry, surface, {
        drivingSurface: true,
        roadSurface: true,
      });
    }
  }
  strip(
    'Bronze folded bridge shoulders',
    [
      [26, -0.08],
      [26, -2.2],
      [10, -4.2],
      [0, -8],
      [-10, -4.2],
      [-26, -2.2],
      [-26, -0.08],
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
      [26, 0],
      [26, 1.04],
      [26.18, 1.24],
      [26.92, 1.24],
      [27.1, 1.04],
      [27.1, 0],
      [26, 0],
    ].map(([x, y]) => [side * x, y]);
    if (side < 0) curbProfile.reverse();
    // The 3 m deck and the 5.2 m curb are independent collision skins.
    // A folded return below both closes sightlines through banked joints.
    const lip = [
      [25.63, -0.13],
      [26.42, -0.13],
      [26.42, 0.37],
    ].map(([x, y]) => [x * side, y]);
    if (side < 0) lip.reverse();
    strip('Bronze curb flashing', lip, bronzeDark, {}, 5.2);
    strip('Continuous pale compact curb', curbProfile, pale, {}, 5.2);
    strip(
      'Bronze curb cap',
      boxProfile(side * 26.55, 1.28, 1.25, 0.24),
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
        side * 27.1,
        -1.44,
        0,
        3.2,
        2.4,
        2.6,
        bronzeDark,
      );
      if (!shape)
        addBeam(
          'Diagonal bronze tension ties',
          framePoint(frame, side * 26.8, -1.6, 0),
          framePoint(frame, side * 2, -9.6, 0),
          0.52,
          0.75,
          bronze,
        );
    }
  }
  // The curb moves vertically as the deck rolls. Fit the long lamps and
  // their mounting channels at the same row spacing as the bronze cap.
  function curbFixture(s, x, y, w, h, length, surface) {
    const count = Math.ceil(length / 4.5);
    const part = new THREE.BoxGeometry(w, h, length, 1, 1, count);
    const frames = Array.from({ length: count + 1 }, (_, i) =>
      track.sample(s + (i / count - 0.5) * length),
    );
    const p = part.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const row = Math.round((p.getZ(i) / length + 0.5) * count);
      const point = framePoint(frames[row], x + p.getX(i), y + p.getY(i));
      p.setXYZ(i, point.x, point.y, point.z);
    }
    part.computeVertexNormals();
    addGeometry(
      surface === bronze
        ? 'Cast bronze lantern frames'
        : 'Recessed parapet lamps',
      part,
      surface,
    );
  }
  for (let s = 12; s < track.length; s += 38) {
    if (track.isGap(s) || track.isGap(s - 9) || track.isGap(s + 9)) continue;
    const { curvature } = track.sample(s);
    for (const side of [-1, 1]) {
      if (curvature * side < -0.0009) {
        curbFixture(s, side * 26.76, 1.49, 0.67, 0.71, 17.1, bronze);
        curbFixture(s, side * 26.25, 1.54, 0.46, 0.43, 16, rimLight);
      } else curbFixture(s, side * 26.29, 1.385, 0.54, 0.22, 3, rimLight);
    }
  }
  const shoe = createBasilicaShoeGeometry();
  const addShoe = (frame, side, width = 1) => {
    const part = shoe.clone().translate(-16, 0, 0).scale(width, 1, 1);
    if (side < 0) part.rotateY(Math.PI);
    matrix.makeRotationFromQuaternion(frame.quaternion);
    matrix.setPosition(framePoint(frame, side * 26, 0));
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
    if ((s > 1430 && s < 3600) || (s > 6470 && s < 8310)) continue;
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
        [28.1, 0.3, -9],
        [30.2, 3.3, -9],
        [34.5, 11, -4],
        [40, 15, 5],
        [36.5, 4, 11],
        [28.1, 0.3, 11],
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
        minimumLateral: 28.1,
        cameraHeightLateral: 30.2,
        outer: 40,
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
        51.7,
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
            side * 28.8,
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
            side * 28.8 + dx,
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
          side * 28.8,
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
          side * 28.8,
          7.5,
          -1.2,
          1.2,
          2.8,
          0.2,
          cue,
        );
      }
    }
    // Inlaid brass follows the outboard aisle of the final approach.
    // The two lines are nine metres apart and each points into clear air.
    if (jump === track.jumps[1]) {
      for (let s = jump.takeoff - 180; s < jump.takeoff - 8; s += 18) {
        const frame = track.sample(s);
        for (const x of [11, 20]) {
          addBox(
            'Cast bronze lantern frames',
            frame,
            x,
            0.025,
            0,
            0.74,
            0.05,
            15,
            bronze,
          );
          addBox(
            'Recessed parapet lamps',
            frame,
            x,
            0.067,
            1,
            0.29,
            0.04,
            10,
            rimLight,
          );
        }
      }
    }
    // Repeated lancets on the rising side of the sightline flank the
    // touchdown zone without putting a lintel over a boosted crossing.
    for (const side of [-1, 1]) {
      for (const [i, height] of (jump === track.jumps[0]
        ? [59, 35, 18]
        : [147, 110, 61, 26]
      ).entries()) {
        const frame = track.sample(jump.landingStart + 18 + i * 78);
        const x = side * 32;
        addBox(
          'Landing direction pillar',
          frame,
          x,
          height * 0.5 - 3,
          0,
          5,
          height + 6,
          5,
          bronzeDark,
        );
        addBox(
          'Cast bronze lantern frames',
          frame,
          x,
          height * 0.5,
          0,
          4.3,
          height,
          5.4,
          bronze,
        );
        addBox(
          'Backlit landing exit cue',
          frame,
          x,
          height * 0.54,
          -2.76,
          2.8,
          height * 0.88,
          0.24,
          cue,
        );
        for (const d of [-1, 1])
          addBeam(
            'Cast bronze lantern frames',
            framePoint(frame, x + d * 2.8, height - 2, 0),
            framePoint(frame, x, height + 7, 0),
            1,
            3,
            bronze,
          );
        addBox(
          'Landing direction pillar',
          frame,
          x * 0.89,
          -3,
          0,
          12,
          4,
          5,
          bronzeDark,
        );
        for (const y of [height * 0.18, height * 0.62, height - 1]) {
          addBox(
            'Cast bronze lantern frames',
            frame,
            x,
            y,
            0,
            6,
            0.95,
            6,
            bronze,
          );
        }
        addBox(
          'Backlit landing exit cue',
          frame,
          x,
          height - 1,
          -3.04,
          4,
          0.6,
          0.16,
          cue,
        );
      }
    }
    for (const side of [-1, 1]) {
      for (let s = jump.landingStart + 8; s < jump.landingEnd - 30; s += 24) {
        addBox(
          'Backlit landing exit cue',
          track.sample(s),
          side * 24.2,
          0.04,
          0,
          0.85,
          0.08,
          17,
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
