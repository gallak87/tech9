import * as T from 'three';
import scarpKit from '../../../../assets/levels/saffron/scarps-meshes.json' with { type: 'json' };
import {
  horizontalFrame,
  instanced,
  matrixAt,
  randomSequence,
} from './geometry.js';

import { buildFossilPlacements } from './placements.js';

const UP = new T.Vector3(0, 1, 0);
const corridor = new T.Box3(
  new T.Vector3(-34, -14, -8),
  new T.Vector3(34, 32, 8),
);

// Fixed compositional groups connect the colossal remains to buried shoulders.
// The grazer side of Vista and the skull's internal descent remain open.
export function buildDesertScarpPlacements(track, survey) {
  const families = [[], [], []];
  const frames = survey.samples.map(({ s }) => {
    const f = track.sample(s);
    const matrix = matrixAt(f.position, new T.Vector3(1, 1, 1), f.quaternion);
    return {
      box: corridor.clone().applyMatrix4(matrix),
      inverse: matrix.clone().invert(),
    };
  });
  function seat(family, position, scale, rotation, ceiling = Infinity) {
    const source = scarpKit.families[family];
    let floor = Infinity;
    for (let i = 0; i < source.positions.length; i += 3) {
      if (source.positions[i + 1] > -0.19) continue;
      const foot = new T.Vector3(...source.positions.slice(i, i + 3))
        .multiply(scale)
        .applyQuaternion(rotation);
      floor = Math.min(
        floor,
        survey.heightAt(position.x + foot.x, position.z + foot.z) - foot.y,
      );
    }
    position.y = floor - 8;
    const matrix = matrixAt(position, scale, rotation);
    const points = [];
    for (let i = 0; i < source.positions.length; i += 3)
      points.push(
        new T.Vector3(...source.positions.slice(i, i + 3)).applyMatrix4(matrix),
      );
    const bounds = new T.Box3().setFromPoints(points);
    const drop = Math.max(0, bounds.max.y - ceiling);
    if (drop) {
      position.y -= drop;
      matrix.setPosition(position);
      for (const point of points) point.y -= drop;
      bounds.translate(new T.Vector3(0, -drop, 0));
    }
    const nearby = frames.filter((frame) => frame.box.intersectsBox(bounds));
    const triangle = new T.Triangle();
    for (const frame of nearby) {
      const local = points.map((point) =>
        point.clone().applyMatrix4(frame.inverse),
      );
      for (let i = 0; i < source.indices.length; i += 3) {
        triangle.set(
          ...source.indices.slice(i, i + 3).map((index) => local[index]),
        );
        if (corridor.intersectsTriangle(triangle)) return null;
      }
    }
    if (!points.some((p) => p.y > survey.heightAt(p.x, p.z))) return null;
    families[family].push(matrix);
    return matrix;
  }
  const specs = [
    [145, -1, 195, 82, 116, 125, -0.12],
    [310, 1, 240, 94, 88, 145, 0.22],
    [620, -1, 220, 80, 100, 130, 0.2],
    [970, 1, 230, 108, 135, 160, -0.16],
    [1190, 1, 205, 85, 112, 138, 0.08],
    [1810, 1, 275, 105, 97, 180, -0.14],
    [2210, 1, 245, 90, 130, 145, 0.32],
    [2840, -1, 230, 95, 95, 155, -0.18],
    [3120, 1, 230, 90, 103, 120, 0.12],
    [3460, -1, 250, 110, 83, 165, -0.26],
    [4010, 1, 235, 100, 114, 150, 0.12],
    [4360, -1, 220, 85, 103, 130, -0.22],
    [4595, 1, 250, 112, 125, 160, 0.1],
    [4910, 1, 220, 78, 80, 125, -0.18],
    [5270, 1, 212, 115, 113, 173, 0.15],
    [5660, -1, 230, 117, 155, 209, 0.08],
    [6030, 1, 256, 115, 127, 170, -0.24],
    [6340, -1, 255, 147, 162, 173, -0.11],
    [6760, 1, 230, 87, 105, 155, -0.12],
    [7620, 1, 212, 111, 136, 175, 0.12],
    [8530, 1, 244, 96, 84, 101, -0.16],
    [9230, 1, 278, 121, 172, 121, 0.23],
    [9800, -1, 204, 105, 124, 106, 0.09],
    [10140, 1, 227, 110, 141, 218, -0.13],
    [10450, -1, 204, 105, 96, 156, -0.26],
    [10900, 1, 256, 125, 176, 199, 0.29],
    [11260, -1, 219, 93, 137, 140, -0.15],
    // One fault line rises beside the first gap, then sinks under sand.
    // Its two broken toes flank the inside of the final sunlit bank.
    [3930, 1, 316, 188, 172, 272, 0.42],
    [4130, 1, 378, 235, 147, 203, 0.13],
    [4340, 1, 405, 202, 116, 259, 0.37],
    [10320, 1, 252, 138, 116, 155, -0.25],
    [10830, -1, 340, 187, 154, 262, 0.57],
    // Broad stone seats where the roll's blade and the first arch emerge.
    [8780, 1, 310, 105, 222, 146, 0.21],
    [1150, -1, 92, 38, 44, 54, 0.13],
  ];
  for (const [
    index,
    [s, side, lateral, width, height, depth, yaw],
  ] of specs.entries()) {
    const frame = horizontalFrame(track, s);
    const position = frame.position
      .clone()
      .addScaledVector(frame.right, side * lateral);
    const rotation = frame.quaternion
      .clone()
      .multiply(
        new T.Quaternion().setFromAxisAngle(UP, yaw + (side < 0 ? Math.PI : 0)),
      );
    seat(index % 3, position, new T.Vector3(width, height, depth), rotation);
    // Keep low ledges where silhouettes face the track. The opposite
    // shoulders already sit in talus and need no extra rock layer.
    if (index % 2) continue;
    const toe = position
      .clone()
      .addScaledVector(frame.forward, depth * 0.45)
      .addScaledVector(frame.right, -side * width * 0.33);
    seat(
      (index + 1) % 3,
      toe,
      new T.Vector3(width * 0.9, height * 0.32, depth * 0.8),
      rotation,
    );
  }
  // Low erosional shoulders connect the closest living-scale cortical roots
  // to the surveyed ground. These six cuffs remain below the pore bands.
  const fossils = buildFossilPlacements(track, survey);
  const cuffs = [];
  const rib = fossils.rib_1[0];

  if (rib)
    cuffs.push({
      matrix: rib,
      station: 2020,
      rib: true,
    });
  const jump = track.jumps.find((entry) => !entry.optional);
  const station = jump.takeoff - 27;
  const f = track.sample(station);
  const target = f.position.clone().addScaledVector(f.up, -8.5);
  for (const family of ['vertebra', 'vertebra_1', 'vertebra_2']) {
    const matrix = fossils[family].find(
      (matrix) =>
        new T.Vector3().setFromMatrixPosition(matrix).distanceTo(target) < 0.1,
    );
    if (matrix) cuffs.push({ matrix, station, rib: false });
  }
  for (const cuff of cuffs) {
    const position = new T.Vector3(),
      scale = new T.Vector3(),
      rotation = new T.Quaternion();
    cuff.matrix.decompose(position, rotation, scale);
    const frame = horizontalFrame(track, cuff.station);
    for (const side of cuff.rib ? [1] : [-1, 1]) {
      const foot = new T.Vector3(
        cuff.rib ? side * 94 : side * 51,
        cuff.rib ? -37 : -8,
        cuff.rib ? 12 : -22,
      ).applyMatrix4(cuff.matrix);
      foot.addScaledVector(frame.right, side * 3);
      const facing = frame.quaternion
        .clone()
        .multiply(
          new T.Quaternion().setFromAxisAngle(
            UP,
            side < 0 ? Math.PI + 0.12 : -0.12,
          ),
        );
      const ceiling = position.y + scale.y * (cuff.rib ? 17 : 16);
      seat(
        cuff.rib ? 1 : 0,
        foot,
        new T.Vector3(22, cuff.rib ? 18 : 44, cuff.rib ? 34 : 32),
        facing,
        ceiling,
      );
      const apron = foot
        .clone()
        .addScaledVector(frame.forward, cuff.rib ? 16 : 18)
        .addScaledVector(frame.right, side * 10);
      seat(
        cuff.rib ? 2 : 1,
        apron,
        new T.Vector3(
          cuff.rib ? 27 : 31,
          cuff.rib ? 10 : 30,
          cuff.rib ? 35 : 36,
        ),
        facing,
        ceiling - 5,
      );
    }
  }
  return families;
}

function createRockGeometry(resources, source) {
  const geometry = resources.geometry(new T.BufferGeometry());
  for (const [attribute, values] of [
    ['position', source.positions],
    ['normal', source.normals],
    ['color', source.colors],
  ])
    geometry.setAttribute(attribute, new T.Float32BufferAttribute(values, 3));
  geometry.setIndex(source.indices);
  return geometry;
}

export function createDesertScarps(track, survey, materials, resources) {
  const group = new T.Group();
  group.name =
    'Saffron / buried fractured escarpments and connected fossil shoulders';
  for (const [family, transforms] of buildDesertScarpPlacements(
    track,
    survey,
  ).entries()) {
    const source = scarpKit.families[family];
    const mesh = instanced(
      group,
      `Saffron / authored fractured escarpment ${family}`,
      createRockGeometry(resources, source),
      materials.bedrock,
      transforms,
    );
    if (mesh) mesh.castShadow = true;
  }
  return group;
}

// Each spur sheds a handful of companion slabs, then a much finer fan of
// scree. All sizes use the scarp kit's same mineral and fractured planes.
export function createTalus(group, banks, survey, materials, resources) {
  const random = randomSequence(0xbe27);
  const batches = scarpKit.talus.map((source) => {
    const feet = new Map();
    let radius = 0;
    for (let i = 0; i < source.positions.length; i += 3) {
      const vertex = new T.Vector3().fromArray(source.positions, i);
      radius = Math.max(radius, Math.hypot(vertex.x, vertex.z));
      if (vertex.y === -1) feet.set(`${vertex.x},${vertex.z}`, vertex);
    }
    return {
      source,
      feet: [...feet.values()],
      radius,
      transforms: [],
      colors: [],
    };
  });
  for (const { position, forward, outward, height, length } of banks) {
    const strike = Math.atan2(forward.x, forward.z) + (random() - 0.5);
    const breadth = Math.min(height, 20);
    const stain = 0.68 + random() * 0.38;
    function piece(family, along, cross, size) {
      const batch = batches[family];
      const origin = position
        .clone()
        .addScaledVector(forward, along)
        .addScaledVector(outward, cross);
      const scale = new T.Vector3(
        size * (0.54 + random() * 0.46),
        size * (0.5 + random() * 0.9),
        size * (0.74 + random() * 0.61),
      );
      const radius = batch.radius * Math.max(scale.x, scale.z);
      if (!survey.clears(origin, radius)) return;
      const yaw = strike + (random() - 0.5) * [0.54, 1.5, 6.28][family];
      const rotation = new T.Quaternion().setFromAxisAngle(UP, yaw);
      origin.y = survey.heightAt(origin.x, origin.z) - 0.13 * scale.y;
      for (const foot of batch.feet) {
        const point = foot.clone().multiply(scale).applyQuaternion(rotation);
        const ground = survey.heightAt(origin.x + point.x, origin.z + point.z);
        origin.y = Math.min(origin.y, ground - point.y * 0.85);
      }
      batch.transforms.push(matrixAt(origin, scale, rotation));
      batch.colors.push(
        new T.Color().setScalar(stain * (0.69 + random() * 0.53)),
      );
    }
    piece(0, -length * 0.19, 0, height * 1.07);
    piece(0, -length * 0.06, -breadth * 0.36, height * 0.78);
    for (let j = 0; j < 3; j++) {
      const along = (random() - 0.58) * length * 0.71;
      const cross = (random() - 0.75) * breadth * 2.2;
      piece(1, along, cross, breadth * (0.15 + random() * 0.42));
      for (let k = 0; k < 4; k++) {
        const spread = 0.18 + random() ** 2;
        piece(
          2,
          along + (random() - 0.5) * spread * 52,
          cross + (random() - 0.82) * spread * 29,
          (0.3 + random() ** 2 * 2.6) * (1.15 - spread * 0.64),
        );
      }
    }
  }
  let count = 0;
  for (const { source, transforms, colors } of batches) {
    const mesh = instanced(
      group,
      'Saffron / fractured sediment ' + source.name,
      createRockGeometry(resources, source),
      materials.bedrock,
      transforms,
    );
    if (!mesh) continue;
    for (const [i, color] of colors.entries()) mesh.setColorAt(i, color);
    mesh.castShadow = true;
    count += transforms.length;
  }
  return count;
}
