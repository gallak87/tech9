import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { beveledBoxGeometry } from '@worldkit/environment/industrial';
import { createAshPlume } from '@worldkit/environment/volcanic';
import { framePoint } from '../../track/frames.js';
import {
  CINDERCOIL_RULES as rules,
  breathInterval,
  warningStation,
  ventStation,
} from './mechanics.js';

// Each bank contains three pressure stacks. The illuminated slots repeat on
// the approach post, where a pilot can still commit to either side of the turn.
export function createPressureVents(track, zone, flowTime, lavaMaterial) {
  const group = new T.Group();
  group.name = 'Cindercoil / ' + zone.id + ' pressure stacks';
  const { side } = zone;
  const { halfDeck, breaths } = rules;
  const marker = track.sample(warningStation(zone));
  const iron = 0x322e34,
    oxide = 0xa6432d,
    ivory = 0xdfd8c8,
    recess = 0x151820;
  const hardware = [],
    slots = [],
    mouths = [],
    spouts = [];
  const casing = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.23,
    roughness: 0.63,
  });
  function part(frame, x, y, z, geometry, color) {
    if (color !== undefined && geometry.index) {
      const expanded = geometry.toNonIndexed();
      geometry.dispose();
      geometry = expanded;
    }
    geometry.applyQuaternion(frame.quaternion);
    geometry.translate(...framePoint(frame, x * side, y, z).toArray());
    if (color !== undefined) {
      const tint = new T.Color(color);
      const colors = new T.BufferAttribute(
        new Float32Array(geometry.attributes.position.count * 3),
        3,
      );
      for (let i = 0; i < colors.count; i++)
        colors.setXYZ(i, tint.r, tint.g, tint.b);
      geometry.setAttribute('color', colors);
      hardware.push(geometry);
    }
    return geometry;
  }
  function box(frame, color, x, y, z, width, height, depth) {
    const shape =
      color === undefined
        ? new T.BoxGeometry(width, height, depth)
        : beveledBoxGeometry(width, height, depth, 0.19);
    return part(frame, x, y, z, shape, color);
  }
  function add(name, parts, material) {
    const mesh = new T.Mesh(mergeGeometries(parts), material);
    for (const geometry of parts) geometry.dispose();
    mesh.name = name;
    group.add(mesh);
    return mesh;
  }
  // A broken porcelain datum across the whole deck and two white bookends.
  const white = new T.MeshStandardMaterial({
    color: 0xfff8ee,
    emissive: 0xdfebff,
    emissiveIntensity: 0.82,
  });
  const datum = [];
  for (let i = -5; i <= 5; i++)
    datum.push(box(marker, undefined, 4 * i, 0.055, 0, 3.75, 0.04, 1.35));
  for (const sign of [-1, 1]) {
    box(marker, iron, sign * (halfDeck + 2), 4.5, 0, 2.4, 12, 2.5);
    datum.push(
      box(marker, undefined, sign * (halfDeck + 2), 7, -1.28, 1.8, 6.6, 0.2),
    );
  }
  add('Cindercoil / white decision mark', datum, white);
  box(marker, iron, halfDeck + 5.8, 7.1, 0, 6, 7.9, 2.4);
  box(marker, oxide, halfDeck + 5.65, 11.2, 0, 6.6, 0.48, 3.2);
  box(marker, ivory, halfDeck + 5.65, 3.1, 0, 6.6, 0.48, 3.2);
  box(marker, oxide, halfDeck + 5.6, 1, 0, 1.5, 4.5, 1.4);
  box(marker, iron, halfDeck + 3.25, -1.35, 0, 7.5, 1.44, 3.2);

  for (let i = 0; i < breaths; i++) {
    const frame = track.sample(ventStation(zone, i));
    mouths.push(frame);
    // Tie into the keel below the pressure door. Its ceramic lip projects over
    // the rail, with a narrow outlet feeding the floor on the exposed side.
    box(frame, iron, 28, -2.5, 0, 11, 3.2, 15);
    box(frame, oxide, 30, 1.1, 0, 9, 6.8, 13.2);
    box(frame, ivory, 29.5, 5.1, 0, 9.4, 2.5, 13.5);
    box(frame, recess, 26.5, 5.7, 0, 7.1, 2, 7.8);
    for (const sign of [-1, 1]) {
      box(frame, iron, 29.7, 5.15, 6.86 * sign, 7.8, 1.68, 0.34);
      for (let j = 0; j < 8; j++)
        box(frame, oxide, 26.5 + 0.9 * j, 5.15, 7.05 * sign, 0.29, 1.45, 0.28);
      box(frame, iron, 23.7, 5.8, 5.34 * sign, 1.38, 2.45, 0.48);
      box(frame, iron, 27.7, 2.65, 5.6 * sign, 4, 11, 1.65);
      box(frame, ivory, 23.9, 5.8, 4.48 * sign, 2.75, 3.2, 1.55);
    }
    for (const [y, top, bottom, height, color] of [
      [8.9, 4.45, 5.2, 6.2, iron],
      [6.45, 5.51, 5.51, 0.43, oxide],
      [7.25, 5.25, 5.3, 0.3, iron],
      [10.55, 5.13, 5.13, 0.66, iron],
      [11.1, 4.75, 4.7, 1.1, ivory],
      [11.65, 4.22, 4.22, 0.31, iron],
      [13.1, 3.85, 3.75, 3, recess],
      [15.6, 4.65, 4, 2.3, oxide],
      [14.42, 4.32, 4.32, 0.3, iron],
      [16.26, 4.7, 4.7, 0.18, ivory],
      [16.7, 4.85, 4.85, 0.63, iron],
      [17.03, 4.04, 4.04, 0.1, recess],
    ])
      part(
        frame,
        30,
        y,
        0,
        new T.CylinderGeometry(top, bottom, height, 16),
        color,
      );
    const lamps = [
      box(
        marker,
        undefined,
        halfDeck + 5.85,
        4.9 + 2.2 * i,
        -1.24,
        4.7,
        1.48,
        0.24,
      ),
      box(frame, undefined, 22.92, 6.4, 0, 0.25, 0.48, 7.65),
    ];
    for (let j = 0; j < 12; j++) {
      const angle = (j * Math.PI) / 6;
      const dx = Math.cos(angle),
        dz = Math.sin(angle);
      const panel = new T.BoxGeometry(0.34, 2.25, 1.4);
      lamps.push(
        part(
          frame,
          30 + 3.96 * dx,
          13.08,
          3.96 * dz,
          panel.rotateY(-angle * side),
        ),
      );
      part(
        frame,
        30 + 4.55 * dx,
        8.58,
        4.55 * dz,
        beveledBoxGeometry(1.48, 3.7, 0.52, 0.12).rotateY(-angle * side),
        oxide,
      );
      part(
        frame,
        30 + 4.28 * dx,
        15.52,
        4.28 * dz,
        beveledBoxGeometry(0.69, 1.85, 0.46, 0.1).rotateY(-angle * side),
        iron,
      );
    }
    slots.push(
      add(
        'Cindercoil / pressure slots ' + (i + 1),
        lamps,
        new T.MeshBasicMaterial(),
      ),
    );
    spouts.push(outlet(frame, side));
  }
  add('Cindercoil / flanged pressure cylinders', hardware, casing);
  const streams = add(
    'Cindercoil / pressure door outflow',
    spouts,
    lavaMaterial,
  );
  const { geometry, material } = createAshPlume({
    time: flowTime,
    heated: true,
  });
  // A short warm column emerges through the top of each drum. Keep the
  // emission on the low side, silhouetted against the crater wall.
  material.opacity = 0.8;
  material.color.setHex(0xe3d6cd);
  const maximum = breaths * 4;
  const ages = new T.InstancedBufferAttribute(new Float32Array(maximum), 1);
  geometry.setAttribute('plumeAge', ages);
  const exhaust = new T.InstancedMesh(geometry, material, maximum);
  exhaust.name = 'Cindercoil / vent breaths';
  exhaust.userData.reflectionExclude = exhaust.userData.aoExclude = true;
  exhaust.instanceMatrix.setUsage(T.DynamicDrawUsage);
  group.add(exhaust);
  const pose = new T.Object3D();

  function update(cue, settings) {
    streams.visible = cue.coverage > 0.025;
    const layers = settings.quality === 'low' ? 2 : 4;
    let count = 0;
    for (const [index, vent] of mouths.entries()) {
      const color = slots[index].material.color;
      if (cue.active) color.setRGB(2.8, 0.17, 0.025);
      else if (index < cue.breaths) color.setRGB(3.5, 1.06, 0.1);
      else color.setRGB(0.095, 0.042, 0.03);
      if (index >= cue.breaths) continue;
      const elapsed = cue.phase - index * breathInterval;
      for (let j = 0; j < layers; j++) {
        const age = settings.reducedMotion
          ? (j + 0.5) / layers
          : (elapsed + 0.33 - (0.46 * j) / layers) / 1.65;
        if (age <= 0 || age >= 1) continue;
        const size = 3.8 + 7.2 * age;
        pose.position.copy(framePoint(vent, side * (30 + age * 5), 17, 0));
        pose.position.y += 1.4 + age * 32;
        pose.scale.set(size, 1.45 * size, size);
        pose.rotation.set(index + j, j * 0.2, j * 0.35);
        pose.updateMatrix();
        exhaust.setMatrixAt(count, pose.matrix);
        ages.setX(count++, age);
      }
    }
    exhaust.visible = count > 0;
    exhaust.count = count;
    if (count) {
      exhaust.instanceMatrix.needsUpdate = ages.needsUpdate = true;
      exhaust.computeBoundingSphere();
    }
  }
  return {
    group,
    update,
    dispose() {
      exhaust.dispose();
      for (const mesh of group.children) {
        mesh.geometry.dispose();
        if (mesh.material !== lavaMaterial) mesh.material.dispose();
      }
      group.clear();
    },
  };
}

function outlet(frame, side) {
  const positions = [],
    uv = [],
    edges = [],
    lengths = [],
    indices = [];
  let along = 0;
  const path = [
    [24, 5.45],
    [22.65, 5.04],
    [22.5, 4],
    [22.42, 1.4],
    [22.2, 0.18],
  ];
  for (const [i, [x, y]] of path.entries()) {
    if (i) along += Math.hypot(x - path[i - 1][0], y - path[i - 1][1]);
    for (const edge of [-1, 1]) {
      const z = edge * (3.4 + 0.17 * i);
      positions.push(...framePoint(frame, x * side, y, z).toArray());
      edges.push(edge);
      uv.push(z, along);
      lengths.push(along);
    }
    const a = 2 * i;
    if (i) indices.push(a - 2, a - 1, a, a - 1, a + 1, a);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute(
    'cinderAlong',
    new T.Float32BufferAttribute(lengths, 1),
  );
  geometry.setAttribute('cinderEdge', new T.Float32BufferAttribute(edges, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
