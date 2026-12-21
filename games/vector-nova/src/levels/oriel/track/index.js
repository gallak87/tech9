import { shadeRunningSlab } from '../environment/solar.js';
import {
  createHabitatRimGeometry,
  finishHabitatRaceway,
  finishHabitatSignal,
} from '@worldkit/environment/habitat';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  sweepGeometry,
  boxProfile,
  beamTransform,
} from '../../../track/geometry.js';
import { framePoint } from '../../../track/frames.js';
import { finishHabitatMaterial } from '../environment/habitat.js';
import {
  orielIslandEdge,
  orielIslandGeometry,
  orielRoadBounds,
} from '../hazards.js';
export { createOrielTrack, ORIEL_HABITAT, ORIEL_WIDTH } from './model.js';

export function createOrielRoad(track, { shape = false } = {}) {
  const group = new THREE.Group();
  group.name = 'Oriel / limestone civic raceway';
  const geometries = new Set();
  const materials = new Set();
  const make = (name, parameters) => {
    const material = new THREE.MeshStandardMaterial({ name, ...parameters });
    materials.add(material);
    return material;
  };
  const limestone = make('Oriel / satin mineral-composite running slab', {
    color: shape ? 0x9da8a7 : 0xcac2c3,
    roughness: 0.51,
    metalness: 0.085,
  });
  const pale = make('Oriel / formed limestone parapet', {
    color: 0xe0d6ba,
    roughness: 0.7,
    metalness: 0.03,
  });
  const slate = make('Oriel / slate structural bed', {
    color: 0x3b5558,
    roughness: 0.61,
    metalness: 0.23,
  });
  const bronze = make('Oriel / seated bronze seam and load arm', {
    color: 0x90734c,
    roughness: 0.48,
    metalness: 0.68,
  });
  const turquoise = make('Oriel / recessed turquoise induction glass', {
    color: 0x3a9c98,
    emissive: 0x2b8884,
    emissiveIntensity: shape ? 0 : 0.52,
    roughness: 0.34,
    metalness: 0.3,
  });
  const warning = make('Oriel / amber launch threshold', {
    color: 0xe0a653,
    emissive: 0x7e5724,
    emissiveIntensity: shape ? 0 : 0.24,
    roughness: 0.55,
    metalness: 0.1,
  });
  const soil = make('Oriel / planted civic-island beds', {
    color: shape ? 0x566865 : 0x425c42,
    roughness: 0.96,
  });
  const islandFacing = make('Oriel / dressed stone island and launch pier', {
    color: 0xd2c8bf,
    roughness: 0.68,
    metalness: 0.04,
  });
  const rail = make('Oriel / chamfered stone rim', {
    color: 0xe1d0bb,
    roughness: 0.57,
    metalness: 0.04,
  });
  const inlay = make('Oriel / inset rim lens', {
    color: 0x45bdbc,
    emissive: 0x21e2da,
    emissiveIntensity: shape ? 0 : 0.79,
    roughness: 0.32,
    metalness: 0.21,
  });
  if (!shape) {
    group.userData.finishDevice = (device, materials) => {
      if (device.id !== 'oriel-sunline-launch-vector') return;
      for (const material of Object.values(materials))
        finishHabitatSignal(material);
    };
    finishHabitatRaceway({
      stone: limestone,
      inlay,
      rail,
      island: islandFacing,
      guideCentre: 18.69,
    });
    shadeRunningSlab(limestone, track);
    for (const material of materials)
      finishHabitatMaterial(material, { bounce: 0.2 });
  }
  const buckets = new Map();
  const add = (name, geometry, material, data = {}) => {
    const key = `${name}:${material.uuid}`;
    if (!buckets.has(key))
      buckets.set(key, { name, material, parts: [], data });
    buckets.get(key).parts.push(geometry);
  };
  const ranges = track.supportedRanges;
  const strip = (name, profile, material, data = {}, options = {}) => {
    for (const range of ranges)
      add(
        name,
        sweepGeometry(track, profile, {
          ...range,
          step: 3.5,
          uvScale: 1,
          ...options,
        }),
        material,
        data,
      );
  };
  // One partitioned top: the inlaid guides occupy their own slab faces rather
  // than floating above the road or fighting a coplanar underlying surface.
  for (const [a, b, material] of [
    [-20, -18.9, pale],
    [-18.9, -18.48, inlay],
    [-18.48, 18.48, limestone],
    [18.48, 18.9, inlay],
    [18.9, 20, pale],
  ])
    strip(
      'Supported mineral-composite road top',
      [
        [a, 0],
        [b, 0],
      ],
      material,
      { roadSurface: true, drivingSurface: true },
      { transverseStep: 2.5 },
    );
  strip(
    'Deep slate load-bearing bed',
    [
      [20, 0],
      [20, -1.9],
      [15, -4.5],
      [-15, -4.5],
      [-20, -1.9],
      [-20, 0],
    ],
    slate,
  );
  strip(
    'Bronze civic bridge keel',
    [
      [-2, -4.4],
      [-1.4, -8],
      [1.4, -8],
      [2, -4.4],
    ],
    bronze,
    {},
    { step: 5 },
  );
  for (const side of [-1, 1]) {
    const profile = boxProfile(side * 20.55, 0.62, 1.1, 1.24);
    for (const range of ranges) {
      const rim = sweepGeometry(track, profile, {
        ...range,
        step: 3.5,
        uvScale: 1,
      });
      // Each face has its own vertices. Retain the exact rail profile and
      // encode its height across both windings for the recessed fittings.
      const { rows } = rim.userData.sweep;
      const uv = rim.attributes.uv;
      for (let i = 0; i < uv.count; i++)
        uv.setX(i, profile[Math.floor(i / (2 * rows)) + (i % 2)][1]);
      add('Formed limestone parapet', rim, rail);
    }
    strip(
      'Bronze parapet cap',
      boxProfile(side * 20.55, 1.28, 1.18, 0.16),
      bronze,
    );
  }
  const box = new THREE.BoxGeometry(1, 1, 1);
  const transform = new THREE.Matrix4();
  const addBox = (name, frame, x, y, z, width, height, depth, material) => {
    transform.compose(
      framePoint(frame, x, y, z),
      frame.quaternion,
      new THREE.Vector3(width, height, depth),
    );
    add(name, box.clone().applyMatrix4(transform), material);
  };
  const beam = (name, a, b, width, depth, material) => {
    const pose = beamTransform(a, b, width, depth);
    transform.compose(pose.position, pose.quaternion, pose.scale);
    add(name, box.clone().applyMatrix4(transform), material);
  };
  for (const island of track.challenges) {
    const outer = island.side * 20.55;
    const heights = [0, 1.8, 1.8, 0, 0];
    const divider = orielIslandGeometry(track, island, (s) => {
      const edge = orielIslandEdge(island, s);
      return [
        [edge, 0],
        [edge, 1.8],
        [outer, 1.8],
        [outer, 0],
        [edge, 0],
      ];
    });
    const { uv, roadCoord } = divider.attributes;
    const faceSize = uv.count / (heights.length - 1);
    for (let i = 0; i < uv.count; i++) {
      const height = heights[Math.floor(i / faceSize) + (i % 2)];
      // The first face starts at the exact inner edge at every station.
      const width = Math.abs(outer - roadCoord.getY((i % faceSize) - (i % 2)));
      uv.setXY(i, height, island.kind === 'launch' ? width : 0);
    }
    add(
      'Solid limestone civic chicane and launch divider',
      divider,
      islandFacing,
      { challengeBarrier: true },
    );
    add(
      'Civic-island bronze coping',
      orielIslandGeometry(track, island, (s) => {
        const edge = orielIslandEdge(island, s);
        const width = Math.min(0.54, Math.abs(outer - edge) * 0.25);
        const at = (fraction, y) => [edge + island.side * width * fraction, y];
        return [
          at(0.03, 1.76),
          at(0.03, 1.86),
          at(0.21, 1.93),
          at(0.89, 1.93),
          at(1, 1.79),
        ];
      }),
      bronze,
    );
    add(
      'Recessed amber civic-island guidance',
      orielIslandGeometry(track, island, (s) => {
        const edge = orielIslandEdge(island, s);
        return [
          [edge - island.side * 0.45, 0.045],
          [edge - island.side * 0.05, 0.045],
        ];
      }),
      island.kind === 'launch' ? warning : turquoise,
    );
    add(
      'Amber civic-divider warning band',
      orielIslandGeometry(track, island, (s) => {
        const edge = orielIslandEdge(island, s) - island.side * 0.025;
        return [
          [edge, 0.67],
          [edge, 1.02],
        ];
      }),
      warning,
    );
    if (island.kind !== 'garden') continue;
    for (let s = island.start - 90; s < island.start + 35; s += 24) {
      const frame = track.sample(s);
      const lane = -island.side * 10.5;
      for (const direction of [-1, 1])
        beam(
          'Amber garden-chicane approach arrows',
          framePoint(frame, lane + direction * 3, 0.065, -2),
          framePoint(frame, lane, 0.065, 2),
          0.55,
          0.055,
          warning,
        );
    }
    add(
      'Seated civic-island planting bed',
      orielIslandGeometry(track, island, (s) => {
        const edge = orielIslandEdge(island, s);
        const inset = Math.min(1.1, Math.abs(outer - edge) * 0.3);
        return [
          [edge + island.side * inset, 1.815],
          [outer - island.side * inset, 1.815],
        ];
      }),
      soil,
    );
  }
  const rimJoint = createHabitatRimGeometry();
  for (let s = 24; s < track.length; s += 78) {
    if (track.jumps.some((j) => s > j.takeoff - 8 && s < j.landingStart + 12))
      continue;
    const frame = track.sample(s);
    for (const side of [-1, 1]) {
      transform.makeRotationFromQuaternion(frame.quaternion);
      transform.setPosition(framePoint(frame, side * 20, 0));
      const joint = rimJoint.clone();
      if (side < 0) joint.rotateY(Math.PI);
      add(
        'Bronze parapet foundation joints',
        joint.applyMatrix4(transform),
        bronze,
      );
      beam(
        'Seated bronze load arm',
        framePoint(frame, side * 20, -1.1),
        framePoint(frame, side * 7.5, -6.3),
        0.6,
        0.9,
        bronze,
      );
    }
  }
  for (let s = 40; s < track.length; s += 100) {
    if (
      track.isGap(s) ||
      track.jumps.some((j) => s > j.takeoff - 20 && s < j.landingStart + 12)
    )
      continue;
    const f = track.sample(s);
    const bounds = orielRoadBounds(track, s);
    const glyphLane = bounds ? (bounds.min + bounds.max) / 2 : 0;
    for (const side of [-1, 1]) {
      const q = f.quaternion
        .clone()
        .multiply(
          new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(0, 1, 0),
            side * 0.65,
          ),
        );
      transform.compose(
        framePoint(f, glyphLane + side * 1.1, 0.055),
        q,
        new THREE.Vector3(0.23, 0.045, 2.1),
      );
      add(
        'Small forward bronze road glyphs',
        box.clone().applyMatrix4(transform),
        bronze,
      );
    }
  }
  for (const jump of track.jumps) {
    // A seated transom closes the otherwise open end of the slate beam.
    // All fascia faces are behind the catch plane and below the road surface.
    const catchFrame = track.sample(jump.landingStart);
    for (const [width, height, y, z, depth, mat] of [
      [39.95, 1.65, -0.87, 1.5, 2.84, bronze],
      [36.6, 2.5, -2.86, 1.74, 3.35, slate],
      [34, 1.8, -4.36, 2.15, 3.65, bronze],
      [32, 1.6, -2.64, 0.051, 0.09, inlay],
      [36, 0.48, -0.49, 0.059, 0.1, turquoise],
    ])
      addBox(
        'Turquoise receiving beacon crosshead',
        catchFrame,
        0,
        y,
        z,
        width,
        height,
        depth,
        mat,
      );
    for (let x = -15; x <= 15; x += 5)
      addBox(
        'Bronze receiving beacon ribs',
        catchFrame,
        x,
        -2.94,
        0.24,
        0.45,
        3.45,
        0.48,
        bronze,
      );
    for (const [distance, material] of [
      [jump.takeoff - 1.2, warning],
      [jump.landingStart + 1.2, turquoise],
    ]) {
      const f = track.sample(distance);
      addBox(
        'Transfer threshold inlay',
        f,
        0,
        0.035,
        0,
        39.6,
        0.06,
        1.35,
        material,
      );
      for (const side of [-1, 1]) {
        addBox(
          'Limestone receiving beacon base',
          f,
          side * 23.2,
          2.6,
          0,
          2.7,
          6,
          3.6,
          pale,
        );
        // The wider foot keys into the slate deck under the gap marker.
        for (const [x, y, width, height, depth] of [
          [22.1, -0.63, 5.42, 0.88, 4.08],
          [23.2, 5.44, 3.06, 0.36, 3.91],
          [23.2, 6.24, 2.36, 0.16, 2.86],
        ])
          addBox(
            'Cast transfer beacon mounts',
            f,
            side * x,
            y,
            0,
            width,
            height,
            depth,
            bronze,
          );
        for (const end of [-1, 1]) {
          addBox(
            'Transfer beacon recess',
            f,
            side * 23.2,
            2.72,
            end * 1.8,
            1.16,
            4.22,
            0.12,
            slate,
          );
          addBox(
            'Turquoise receiving beacon',
            f,
            side * 23.2,
            2.72,
            end * 1.88,
            0.49,
            3.61,
            0.095,
            turquoise,
          );
        }
        addBox(
          'Turquoise receiving beacon',
          f,
          side * 23.2,
          5.9,
          0,
          1.5,
          0.6,
          2.1,
          turquoise,
        );
      }
    }
    for (let s = jump.takeoff - 66; s < jump.takeoff - 16; s += 21) {
      const f = track.sample(s);
      for (const side of [-1, 1]) {
        const q = f.quaternion
          .clone()
          .multiply(
            new THREE.Quaternion().setFromAxisAngle(
              new THREE.Vector3(0, 1, 0),
              side * 0.66,
            ),
          );
        transform.compose(
          framePoint(f, side * 5, 0.06),
          q,
          new THREE.Vector3(0.7, 0.06, 5),
        );
        add(
          'Broad amber launch chevrons',
          box.clone().applyMatrix4(transform),
          warning,
        );
      }
    }
  }
  box.dispose();
  rimJoint.dispose();
  for (const bucket of buckets.values()) {
    const geometry = mergeGeometries(bucket.parts, false);
    for (const part of bucket.parts) part.dispose();
    geometry.computeBoundingSphere();
    geometries.add(geometry);
    const mesh = new THREE.Mesh(geometry, bucket.material);
    mesh.name = bucket.name;
    mesh.receiveShadow = true;
    Object.assign(mesh.userData, bucket.data);
    group.add(mesh);
  }
  group.userData.roadIdentity =
    'satin limestone / turquoise inlay / slate civic bow / bronze load arms';
  group.userData.supportedRanges = ranges;
  let disposed = false;
  return {
    group,
    setReflection(texture) {
      if (disposed) return;
      for (const material of materials) {
        material.envMap = texture;
        material.envMapIntensity =
          material === bronze ? 0.75 : material === limestone ? 0.96 : 0.45;
        material.needsUpdate = true;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      geometries.clear();
      materials.clear();
    },
  };
}
