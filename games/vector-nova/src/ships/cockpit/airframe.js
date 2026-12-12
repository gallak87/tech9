import { Group, Vector2 } from 'three';

// The Blender exporter records the visible triangle runs in each finish.
// Partition the *owned* chassis index once, keeping every vertex and triangle.
// The pilot draws the prefix, including for effects that borrow this geometry.
// A ghost, an inspector and the chase view always see the complete index.
function orderForPilot(geometry, ranges) {
  const index = geometry.index;
  const ordered = new index.array.constructor(index.count);
  let head = 0;
  let tail = ranges.reduce((sum, n, i) => sum + (i % 2 ? n : 0), 0);
  let cursor = 0;
  for (let i = 0; i < ranges.length; i += 2) {
    const start = ranges[i];
    const end = start + ranges[i + 1];
    if (
      start < cursor ||
      end > index.count ||
      start % 3 ||
      end % 3 ||
      !(end > start)
    )
      throw new Error('Invalid cockpit triangle selection');
    ordered.set(index.array.subarray(start, end), head);
    ordered.set(index.array.subarray(cursor, start), tail);
    head += end - start;
    tail += start - cursor;
    cursor = end;
  }
  ordered.set(index.array.subarray(cursor), tail);
  index.array.set(ordered);
  index.needsUpdate = true;
  return head;
}

export function bindAirframe(model, { airframe, hull }, { glass, uv }) {
  const { eye, ranges } = model.userData.pilotHull;
  const mount = new Group();
  mount.name = 'Hull relative to pilot';
  mount.rotation.y = Math.PI;
  mount.position.set(eye[0], -eye[1], eye[2]);
  model.add(mount);
  // The seat is fixed in hull coordinates even as the driver's head moves.
  mount.updateWorldMatrix(true, false);

  const batches = [];
  const names = new Set(Object.keys(ranges));
  let pane;
  hull.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const { geometry, material } = mesh;
    const runs = ranges[material.name];
    const count = runs ? orderForPilot(geometry, runs) : 0;
    if (runs) names.delete(material.name);
    if (material.transparent && count) pane = mesh;
    batches.push({ geometry, material, count });
  });
  if (
    names.size ||
    !pane ||
    pane.geometry.attributes.position.count !== uv.count
  )
    throw new Error('Cockpit selection does not match the live hull');
  pane.geometry.setAttribute('uv', uv);
  const exteriorGlass = pane.material;
  const { max } = pane.geometry.boundingBox;
  const canopyScale = new Vector2(1 / max.x, 1 / (max.z - eye[2]));
  let world;

  // Borrow the live branch only for this draw. Simulation, ghost capture,
  // weather and the world renderer all see a normal, intact ship between
  // draws. The cockpit's own lights use the same probe rotated into eye space.
  return {
    pilot: {
      canopyScale,
      worldToHull: mount.matrixWorld.clone().invert(),
      // Expanded hit envelopes need millimetres of separation at the eye.
      hullExpansion: 0.035,
    },
    enter() {
      world = airframe.parent;
      mount.add(airframe);
      pane.material = glass;
      for (const batch of batches) {
        batch.start = batch.geometry.drawRange.start;
        batch.size = batch.geometry.drawRange.count;
        batch.geometry.setDrawRange(0, batch.count);
        batch.probe = batch.material.envMap;
        batch.material.envMap = null;
      }
    },
    leave() {
      for (const batch of batches) {
        batch.geometry.setDrawRange(batch.start, batch.size);
        batch.material.envMap = batch.probe;
      }
      pane.material = exteriorGlass;
      world.add(airframe);
      airframe.updateWorldMatrix(true, true);
    },
  };
}
