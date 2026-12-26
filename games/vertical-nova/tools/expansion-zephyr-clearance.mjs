import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createVehicleState } from '../src/physics/index.js';
import { createZephyrRuntime } from '../src/levels/zephyr/runtime.js';
import createLevel from '../src/levels/zephyr/index.js';
import { createZephyrEnvironment } from '../src/levels/zephyr/environment/index.js';
const track = createLevel().createTrack(),
  scene = new T.Scene();
scene.environmentIntensity = 0.75;
scene.add(new T.HemisphereLight());
const env = await createZephyrEnvironment({
  track,
  view: { scene },
  async loadAsset(url) {
    const b = gunzipSync(await readFile(`public${url}`));
    return new GLTFLoader().parseAsync(
      b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
      '',
    );
  },
  loadTexture: async () => new T.Texture(),
});
env.group.updateMatrixWorld(true);
// Index the bounded racing envelopes instead of retaining several million
// transformed scenery triangles. Include each rendered instance in world space.
const cells = new Map(),
  cellSize = 64,
  samples = [],
  findings = [];
const key = (x, y, z) => x * 1000000 + y * 1000 + z;
function visit(box, fn) {
  const lo = box.min.clone().divideScalar(cellSize).floor();
  const hi = box.max.clone().divideScalar(cellSize).floor();
  for (let x = lo.x; x <= hi.x; x++)
    for (let y = lo.y; y <= hi.y; y++)
      for (let z = lo.z; z <= hi.z; z++) fn(key(x, y, z));
}
const corridor = new T.Box3(
  new T.Vector3(-27, -0.2, -4),
  new T.Vector3(27, 12, 4),
);
function checkPose({ position, quaternion }, envelope, detail) {
  const matrix = new T.Matrix4()
    .makeRotationFromQuaternion(quaternion)
    .setPosition(position);
  const box = envelope.clone().applyMatrix4(matrix);
  const pose = {
    envelope,
    detail,
    box,
    inverse: matrix.invert(),
    hits: new Set(),
  };
  samples.push(pose);
  visit(box, (k) => {
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(pose);
  });
}
for (let s = 0; s < track.length; s += 4)
  if (!track.isGap(s)) checkPose(track.sample(s), corridor, { s });
const hull = new T.Box3(
  new T.Vector3(-2.5, -1, -3.8),
  new T.Vector3(2.5, 1, 3.8),
);
let flightSamples = 0;
for (const jump of track.jumps)
  for (const speed of [133.28, 190.4, 266.9])
    for (const lateral of [-22, -10, 0, 11, 21]) {
      const runtime = createZephyrRuntime({ track });
      const state = {
        ...createVehicleState(),
        distance: jump.takeoff - 0.3,
        speed,
        lateral,
      };
      for (let i = 0; i < 600; i++) {
        const events = runtime.advance(
          state,
          {
            throttle: 1,
            brake: 0,
            steer: 0,
            boost: speed > 260,
            airbrake: false,
          },
          1 / 120,
        );
        if (runtime.snapshot().mode === 'flight' && i % 4 === 0) {
          checkPose(runtime.pose(1), hull, {
            jump: jump.id,
            speed,
            lateral,
            tick: i,
          });
          flightSamples++;
        }
        if (events.some((e) => e.type === 'jump-transfer')) break;
      }
      runtime.dispose();
    }
let triangles = 0;
const transform = new T.Matrix4(),
  triangle = new T.Triangle(),
  local = new T.Triangle(),
  bounds = new T.Box3(),
  meshBox = new T.Box3();
env.group.traverseVisible((mesh) => {
  if (
    !mesh.isMesh ||
    mesh.material.transparent ||
    /water|foam|cloud shelves/i.test(mesh.name)
  )
    return;
  const { geometry } = mesh;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const attr = geometry.attributes.position,
    idx = geometry.index;
  const count = idx?.count ?? attr.count;
  const name = [
    mesh.parent?.parent?.name,
    mesh.parent?.name,
    mesh.name,
    mesh.material.name,
  ]
    .filter(Boolean)
    .join('/');
  for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
    if (mesh.isInstancedMesh) {
      mesh.getMatrixAt(i, transform);
      transform.premultiply(mesh.matrixWorld);
    } else transform.copy(mesh.matrixWorld);
    meshBox.copy(geometry.boundingBox).applyMatrix4(transform);
    triangles += count / 3;
    if (!samples.some((p) => p.box.intersectsBox(meshBox))) continue;
    for (let n = 0; n < count; n += 3) {
      triangle.a
        .fromBufferAttribute(attr, idx ? idx.getX(n) : n)
        .applyMatrix4(transform);
      triangle.b
        .fromBufferAttribute(attr, idx ? idx.getX(n + 1) : n + 1)
        .applyMatrix4(transform);
      triangle.c
        .fromBufferAttribute(attr, idx ? idx.getX(n + 2) : n + 2)
        .applyMatrix4(transform);
      bounds
        .makeEmpty()
        .expandByPoint(triangle.a)
        .expandByPoint(triangle.b)
        .expandByPoint(triangle.c);
      visit(bounds, (k) => {
        for (const p of cells.get(k) ?? []) {
          if (p.hits.has(name) || !p.box.intersectsBox(bounds)) continue;
          local.a.copy(triangle.a).applyMatrix4(p.inverse);
          local.b.copy(triangle.b).applyMatrix4(p.inverse);
          local.c.copy(triangle.c).applyMatrix4(p.inverse);
          if (p.envelope.intersectsTriangle(local)) p.hits.add(name);
        }
      });
    }
  }
});
for (const p of samples)
  if (p.hits.size) findings.push({ ...p.detail, hits: [...p.hits] });
env.dispose();
const folder = process.env.VN_EVIDENCE;
const result = {
  triangles,
  samples: Math.ceil(track.length / 4),
  box: { x: [-27, 27], y: [-0.2, 12], z: [-4, 4] },
  flightSamples,
  findings,
};
if (folder) {
  await mkdir(folder, { recursive: true });
  await writeFile(
    folder + '/scenery-clearance.json',
    JSON.stringify(result, null, 2),
  );
}
console.log(
  JSON.stringify(
    {
      triangles,
      flightSamples,
      findings: findings.length,
      examples: findings.slice(0, 16),
    },
    null,
    2,
  ),
);
if (findings.length) process.exitCode = 1;
