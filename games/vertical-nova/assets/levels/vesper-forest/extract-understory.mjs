// Extract the CC0 Grass Medium 01 and Fern 02 prototypes from Worldkit for
// Vesper. Keep the two original masked albedos and normal maps byte-for-byte.
import { FOREST_KIT_URL } from '@worldkit/environment/forest/kit';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { gzipSync, gunzipSync } from 'node:zlib';
import { Buffer } from 'node:buffer';
import { URL } from 'node:url';
import process from 'node:process';
import assert from 'node:assert/strict';

const output = new URL(
  '../../../public/assets/levels/vesper-forest/understory.glb.gz',
  import.meta.url,
);
const source = await readFile(new URL(FOREST_KIT_URL));
const end = 20 + source.readUInt32LE(12);
const kit = JSON.parse(source.subarray(20, end));
const result = {
  asset: { version: '2.0', generator: 'Vesper Forest extract-understory.mjs' },
  scene: 0,
  scenes: [{ nodes: [] }],
  nodes: [],
  meshes: [],
  accessors: [],
  bufferViews: [],
  materials: [],
  textures: [],
  images: [],
  samplers: kit.samplers,
};
const parts = [];
let offset = 0;
function readView(i) {
  const v = kit.bufferViews[i];
  const start = end + 8 + (v.byteOffset ?? 0);
  return source.subarray(start, start + v.byteLength);
}
function append(bytes) {
  const pad = Buffer.alloc((4 - (bytes.length % 4)) % 4);
  parts.push(bytes, pad);
  const view = { buffer: 0, byteOffset: offset, byteLength: bytes.length };
  offset += bytes.length + pad.length;
  return result.bufferViews.push(view) - 1;
}
function texture(binding) {
  const original = kit.textures[binding.index];
  const image = kit.images[original.source];
  const index =
    result.images.push({
      ...image,
      bufferView: append(readView(image.bufferView)),
    }) - 1;
  return { index: result.textures.push({ ...original, source: index }) - 1 };
}
const materials = new Map();
function material(index) {
  if (materials.has(index)) return materials.get(index);
  const m = kit.materials[index];
  const i =
    result.materials.push({
      name: m.name,
      doubleSided: true,
      alphaMode: 'MASK',
      alphaCutoff: m.alphaCutoff,
      normalTexture: texture(m.normalTexture),
      pbrMetallicRoughness: {
        metallicFactor: 0,
        baseColorTexture: texture(m.pbrMetallicRoughness.baseColorTexture),
      },
    }) - 1;
  materials.set(index, i);
  return i;
}

function attribute(i, type) {
  const bytes = readView(kit.accessors[i].bufferView);
  return new type(
    bytes.buffer,
    bytes.byteOffset,
    bytes.length / type.BYTES_PER_ELEMENT,
  );
}
function accessor(i, bytes, count) {
  return (
    result.accessors.push({
      ...kit.accessors[i],
      bufferView: append(bytes),
      count,
    }) - 1
  );
}

await MeshoptSimplifier.ready;
for (const name of ['grass_tall', 'fern_a', 'fern_b']) {
  const root = kit.nodes.find((n) => n.name === name);
  const leaf = kit.nodes[root.children[0]];
  const mesh = kit.meshes[leaf.mesh];
  const [{ attributes, indices, material: key }] = mesh.primitives;
  const positions = attribute(attributes.POSITION, Float32Array);
  const uv = attribute(attributes.TEXCOORD_0, Float32Array);
  const faces = attribute(indices, Uint16Array);
  // Pin the foot and outermost points, weighting UVs to protect the edges
  // of the scanned fronds. All instances share this mesh at every distance.
  const { min, max } = kit.accessors[attributes.POSITION];
  const lock = new Uint8Array(positions.length / 3);
  for (let i = 0; i < positions.length; i++) {
    const axis = i % 3;
    if (
      positions[i] === min[axis] ||
      positions[i] === max[axis] ||
      (axis === 1 && positions[i] < max[1] * 0.075)
    )
      lock[Math.floor(i / 3)] = 1;
  }
  const fraction = name === 'grass_tall' ? 0.48 : 0.42;
  const [reduced] = MeshoptSimplifier.simplifyWithAttributes(
    faces,
    positions,
    3,
    uv,
    2,
    [1, 1],
    lock,
    Math.round((faces.length * fraction) / 3) * 3,
    0.012,
  );
  assert.ok(reduced.length * 2 <= faces.length, name);
  const [remap, count] = MeshoptSimplifier.compactMesh(reduced);
  const compact = {};
  for (const [label, i] of Object.entries(attributes)) {
    const bytes = readView(kit.accessors[i].bufferView);
    const stride = bytes.length / kit.accessors[i].count;
    const buffer = Buffer.alloc(stride * count);
    remap.forEach((to, from) => {
      if (to < count)
        bytes.copy(buffer, to * stride, from * stride, (from + 1) * stride);
    });
    compact[label] = accessor(i, buffer, count);
  }
  const part = {
    attributes: compact,
    material: material(key),
    indices: accessor(
      indices,
      Buffer.from(reduced.buffer, reduced.byteOffset, reduced.byteLength),
      reduced.length,
    ),
  };
  const meshId = result.meshes.push({ ...mesh, primitives: [part] }) - 1;
  const child = result.nodes.push({ ...leaf, mesh: meshId }) - 1;
  result.scenes[0].nodes.push(
    result.nodes.push({ ...root, children: [child] }) - 1,
  );
}
result.buffers = [{ byteLength: offset }];
const json = Buffer.from(JSON.stringify(result));
const header = Buffer.alloc(20 + 4 * Math.ceil(json.length / 4) + 8, 32);
header.write('glTF');
header.writeUInt32LE(2, 4);
header.writeUInt32LE(header.length + offset, 8);
header.writeUInt32LE(header.length - 28, 12);
header.write('JSON', 16);
json.copy(header, 20);
header.writeUInt32LE(offset, header.length - 8);
header.write('BIN\0', header.length - 4);
const glb = Buffer.concat([header, ...parts]);
if (process.argv.includes('--check')) {
  assert.ok(
    glb.equals(gunzipSync(await readFile(output))),
    'Vesper ground cover needs regeneration',
  );
} else {
  await mkdir(new URL('.', output), { recursive: true });
  await writeFile(output, gzipSync(glb));
}
