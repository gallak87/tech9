import * as T from 'three';
import { createRouteClearance } from '../../../environment/placement.js';
import {
  createTrenchWall,
  createGorgonian,
  createPlateCoral,
} from './trench.js';
import { createCoastalBasalt } from './basalt.js';
import { createObservatoryPier, createObservatoryRoof } from './observatory.js';
import {
  createReefSpire,
  createBasaltShelf,
  createReefRoot,
  createReefRock,
  createReefSponge,
  createReefRibbon,
} from './organic.js';

export function seededRandom(seed = 41391) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// Reserve extra vertical/lateral room around both actual airborne intervals.
export function createNacreClearance(track) {
  const route = createRouteClearance(track);
  const flights = (track.jumps ?? []).map((jump) => {
    // The new spans run diagonally across the bay. Test each candidate
    // in runway coordinates to avoid fencing off the whole headland.
    const { position, tangent, right } = track.sample(jump.takeoff);
    const bounds = new T.Box3();
    for (let s = jump.takeoff - 35; s <= jump.landingEnd + 56; s += 5)
      bounds.expandByPoint(track.sample(s).position);
    bounds.min.add(new T.Vector3(-48, -65, -48));
    bounds.max.add(new T.Vector3(48, 32, 48));
    const far = track
      .sample(jump.landingEnd)
      .position.clone()
      .sub(position)
      .dot(tangent);
    const intersectsBox = (box) => {
      if (box.min.y > bounds.max.y || box.max.y < bounds.min.y) return false;
      const x = (box.min.x + box.max.x) * 0.5 - position.x;
      const z = (box.min.z + box.max.z) * 0.5 - position.z;
      const dx = (box.max.x - box.min.x) * 0.5;
      const dz = (box.max.z - box.min.z) * 0.5;
      const axis = (v) => x * v.x + z * v.z;
      const extent = (v) => dx * Math.abs(v.x) + dz * Math.abs(v.z);
      return (
        Math.abs(axis(right)) <= 48 + extent(right) &&
        axis(tangent) + extent(tangent) >= -56 &&
        axis(tangent) - extent(tangent) <= far + 56
      );
    };
    return { min: bounds.min, max: bounds.max, intersectsBox };
  });
  const candidate = new T.Box3();
  return {
    route,
    flights,
    clears(x, z, radius, minY, maxY) {
      if (
        !route.clears(
          x,
          z,
          radius * 2 + 8,
          radius * 2 + 8,
          maxY + 4,
          0,
          minY - 4,
        )
      )
        return false;
      candidate.min.set(x - radius, minY, z - radius);
      candidate.max.set(x + radius, maxY, z + radius);
      return flights.every((bounds) => !bounds.intersectsBox(candidate));
    },
  };
}

// A fractured block with a buried foot for the scattered talus.
function talusBlock() {
  const block = new T.BufferGeometry();
  const points = [
    [-1, -1, 0],
    [-0.14, -0.85, -0.95],
    [0.88, -0.69, -0.1],
    [0.06, -0.87, 0.89],
    [-0.76, 0.37, 0.12],
    [-0.19, 0.49, -0.68],
    [0.59, 0.18, -0.23],
    [0.31, 0.54, 0.56],
    [-0.21, 0.97, -0.19],
  ];
  block.setAttribute(
    'position',
    new T.Float32BufferAttribute(points.flat(), 3),
  );
  const indices = [0, 1, 2, 0, 2, 3];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    indices.push(i, i + 4, j, j, i + 4, j + 4, j + 4, i + 4, 8);
  }
  block.setIndex(indices);
  const facets = block.toNonIndexed();
  block.dispose();
  facets.computeVertexNormals();
  return facets;
}

export function createBatches() {
  const group = new T.Group();
  const batches = new Map();
  const geometries = {
    basaltA: createCoastalBasalt('Stack'),
    basaltB: createCoastalBasalt('Ridge'),
    reefSpire: createReefSpire(),
    shoreShelf: createBasaltShelf(0.7),
    reefShelf: createBasaltShelf(2.1),
    reefRoot: createReefRoot(),
    reefRockA: createReefRock(0),
    reefRockB: createReefRock(2.6),
    reefSponge: createReefSponge(),
    observatoryPier: createObservatoryPier(),
    observatoryRoof: createObservatoryRoof(),
    observatoryRim: new T.TorusGeometry(1, 0.018, 4, 32),
    trenchWall: createTrenchWall(),
    talus: talusBlock(),
    plateCoral: createPlateCoral(),
    fan: createGorgonian(),
    canopyFan: createGorgonian(true),
    ribbon: createReefRibbon(),
    twig: new T.CylinderGeometry(0.4, 1, 1, 5),
    column: new T.CylinderGeometry(0.64, 1, 1, 7, 2),
    tube: new T.CylinderGeometry(1, 1, 1, 10),
    cone: new T.CylinderGeometry(0.1, 1, 1, 7),
    box: new T.BoxGeometry(1, 1, 1),
    rock: new T.IcosahedronGeometry(1, 1),
    orb: new T.SphereGeometry(1, 8, 4),
    lens: new T.SphereGeometry(1, 24, 12),
    shell: new T.SphereGeometry(1, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2),
    dome: new T.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    ring: new T.TorusGeometry(1, 0.07, 4, 24),
  };
  const matrix = new T.Matrix4();
  const scaleVector = new T.Vector3();
  const quaternion = new T.Quaternion();
  const up = new T.Vector3(0, 1, 0);
  function add(
    shape,
    material,
    position,
    size,
    rotation = [0, 0, 0],
    color = null,
  ) {
    const key = shape + '/' + material.uuid;
    if (!batches.has(key)) batches.set(key, { shape, material, entries: [] });
    quaternion.setFromEuler(new T.Euler(...rotation));
    matrix.compose(
      new T.Vector3(...position),
      quaternion,
      scaleVector.set(...size),
    );
    batches.get(key).entries.push({ matrix: matrix.clone(), color });
  }
  function beam(material, a, b, radius = 1, color = null, shape = 'tube') {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b);
    const direction = end.clone().sub(start);
    const key = shape + '/' + material.uuid;
    if (!batches.has(key)) batches.set(key, { shape, material, entries: [] });
    matrix.compose(
      start.add(end).multiplyScalar(0.5),
      quaternion.setFromUnitVectors(up, direction.clone().normalize()),
      scaleVector.set(radius, direction.length(), radius),
    );
    batches.get(key).entries.push({ matrix: matrix.clone(), color });
  }
  // Highest actual triangle hit at world X/Z, used to seat growth on a shelf.
  // Sampling is construction-only; no mesh, material or renderer is created.
  function surface(shape, position, size, rotation, x, z) {
    const geometry = geometries[shape];
    if (!geometry)
      throw new Error(`Unknown Nacre attachment geometry: ${shape}`);
    matrix.compose(
      new T.Vector3(...position),
      quaternion.setFromEuler(new T.Euler(...rotation)),
      scaleVector.set(...size),
    );
    return triangleSurface(geometry, matrix, x, z);
  }
  // Several trench walls overlap the outer gardens. A colony on one of
  // these shelves must emerge from the highest piece of stone at its root.
  function reefSurface(x, z) {
    let highest = null;
    for (const { shape, entries } of batches.values()) {
      if (
        shape !== 'trenchWall' &&
        shape !== 'reefRockA' &&
        shape !== 'reefRockB'
      )
        continue;
      for (const entry of entries) {
        const geometry = geometries[shape];
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        entry.bounds ??= geometry.boundingBox
          .clone()
          .applyMatrix4(entry.matrix);
        const y = triangleSurface(geometry, entry.matrix, x, z, entry.bounds);
        if (y !== null && (highest === null || y > highest)) highest = y;
      }
    }
    return highest;
  }
  function triangleSurface(geometry, matrix, x, z, bounds) {
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    bounds ??= geometry.boundingBox.clone().applyMatrix4(matrix);
    if (
      x < bounds.min.x ||
      x > bounds.max.x ||
      z < bounds.min.z ||
      z > bounds.max.z
    )
      return null;
    const ray = new T.Ray(
      new T.Vector3(x, bounds.max.y + 1, z),
      new T.Vector3(0, -1, 0),
    );
    ray.applyMatrix4(matrix.clone().invert());
    const vertices = geometry.getAttribute('position'),
      index = geometry.index;
    const a = new T.Vector3(),
      b = new T.Vector3(),
      c = new T.Vector3(),
      hit = new T.Vector3();
    const count = index?.count ?? vertices.count;
    let highest = null;
    for (let i = 0; i < count; i += 3) {
      a.fromBufferAttribute(vertices, index ? index.getX(i) : i);
      b.fromBufferAttribute(vertices, index ? index.getX(i + 1) : i + 1);
      c.fromBufferAttribute(vertices, index ? index.getX(i + 2) : i + 2);
      if (!ray.intersectTriangle(a, b, c, false, hit)) continue;
      const y = hit.applyMatrix4(matrix).y;
      if (highest === null || y > highest) highest = y;
    }
    return highest;
  }
  function finish(name) {
    group.name = name;
    let triangles = 0;
    let primitives = 0;
    const used = new Set();
    for (const { shape, material, entries } of batches.values()) {
      const geometry = geometries[shape];
      used.add(shape);
      const mesh = new T.InstancedMesh(geometry, material, entries.length);
      mesh.name = name + ' / ' + shape + ' / ' + material.name;
      const hasColors = entries.some((entry) => entry.color);
      for (let i = 0; i < entries.length; i += 1) {
        mesh.setMatrixAt(i, entries[i].matrix);
        if (hasColors)
          mesh.setColorAt(i, new T.Color(entries[i].color ?? '#ffffff'));
      }
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
      primitives += entries.length;
      triangles +=
        ((geometry.index?.count ?? geometry.attributes.position.count) / 3) *
        entries.length;
    }
    for (const [shape, geometry] of Object.entries(geometries))
      if (!used.has(shape)) geometry.dispose();
    group.userData.metrics = {
      meshCount: group.children.length,
      triangleCount: triangles,
      primitiveCount: primitives,
    };
    return group;
  }
  return { add, beam, surface, reefSurface, finish };
}
