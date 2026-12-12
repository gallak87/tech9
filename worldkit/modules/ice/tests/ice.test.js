import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import * as T from 'three';
import {
  auroraSkyURL,
  consolidateIceParts,
  createGlacialIceMaterial,
  createCrystalDeckMaterials,
  createIceBlade,
  createIceBladeSocket,
  createIceFractureMaterial,
  createAuroraMaterial,
  createSeracs,
  glacierSurfaceURL,
  iceKitURL,
  packSnow,
} from '@worldkit/environment/ice';

function checkClosed(position) {
  // Face normals split the buffer at the edges. Match by the actual vertex
  // coordinates and require exactly two opposite traversals of each edge.
  const edges = new Map();
  let volume = 0;
  for (let i = 0; i < position.count; i += 3) {
    const vertices = [0, 1, 2].map((j) =>
      new T.Vector3().fromBufferAttribute(position, i + j),
    );
    const keys = vertices.map((v) => v.toArray().join(','));
    for (let j = 0; j < 3; j++) {
      const a = keys[j],
        b = keys[(j + 1) % 3];
      const edge = a < b ? a + '|' + b : b + '|' + a;
      if (!edges.has(edge)) edges.set(edge, []);
      edges.get(edge).push(a < b ? 1 : -1);
    }
    const [a, b, c] = vertices;
    volume += a.dot(b.cross(c)) / 6;
  }
  for (const [edge, uses] of edges) {
    assert.equal(uses.length, 2, edge);
    assert.equal(uses[0], -uses[1], edge);
  }
  assert.ok(volume > 0, 'closed, outward-facing volume');
}

test('each serac style has deterministic, bounded, closed geometry', (t) => {
  for (const style of ['ice', 'mineral', 'pendant']) {
    const height = style === 'pendant' ? -18 : 18;
    function make(seed) {
      const kit = createSeracs(seed);
      kit.block(2, 7, 4, 6, height, 5, 2, style);
      const geometry = kit.geometry();
      t.after(() => geometry.dispose());
      return geometry;
    }
    const first = make(322),
      repeat = make(322);
    const { position } = first.attributes;
    for (const name of [
      'position',
      'normal',
      'color',
      'iceRole',
      'iceRoughness',
    ]) {
      const attr = first.getAttribute(name);
      assert.equal(attr.count, position.count);
      assert.ok(attr.array.every(Number.isFinite), name);
      assert.deepEqual(attr.array, repeat.getAttribute(name).array);
    }
    assert.notDeepEqual(position.array, make(323).attributes.position.array);
    assert.ok(
      first.boundingBox.equals(new T.Box3().setFromBufferAttribute(position)),
    );
    assert.ok(
      first.boundingBox.containsPoint(new T.Vector3(2, 7 + height * 0.5, 4)),
    );
    checkClosed(position);
  }
});

test('invalid dimensions cannot contaminate an empty serac batch', () => {
  const batch = createSeracs();
  for (const dimensions of [
    [0, 3, 1],
    [1, 0, 1],
    [1, 3, -1],
    [1, -2, 1],
    [1, 2, 1, 0, 'pendant'],
    [1, 2, 1, 0, 'unknown'],
    [1, 2, NaN],
    [2, 4, 1, Infinity],
  ])
    assert.throws(() => batch.block(0, 0, 0, ...dimensions), RangeError);
  assert.throws(() => batch.geometry());
});

test('snow changes crown colour and roughness on the consolidated mesh without moving it or owning the texture', (t) => {
  const texture = new T.Texture();
  let disposals = 0;
  texture.addEventListener('dispose', () => disposals++);
  const material = createGlacialIceMaterial(texture);
  const shader = { ...T.ShaderLib.lambert, uniforms: {} };
  material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.glacier.value, texture);
  assert.notEqual(shader.vertexShader, T.ShaderLib.lambert.vertexShader);
  assert.notEqual(shader.fragmentShader, T.ShaderLib.lambert.fragmentShader);
  const box = new T.BoxGeometry(1, 10, 1);
  const source = new T.MeshStandardMaterial({ color: 0x3468ab });
  const { geometry } = consolidateIceParts(
    [{ geometry: box, material: source }],
    material,
  );
  t.after(() => {
    box.dispose();
    source.dispose();
    geometry.dispose();
    texture.dispose();
  });
  const { position, color, iceRoughness } = geometry.attributes;
  const original = position.array.slice();
  const baseRoughness = iceRoughness.array.slice();
  assert.throws(() => packSnow(geometry, new T.Box3()), RangeError);
  packSnow(geometry);
  assert.deepEqual(position.array, original);
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) > 0) {
      assert.ok(color.getX(i) > source.color.r);
      assert.ok(iceRoughness.getX(i) > baseRoughness[i]);
    } else {
      assert.ok(color.getX(i) < source.color.r);
      assert.equal(iceRoughness.getX(i), baseRoughness[i]);
    }
  }
  material.dispose();
  assert.equal(disposals, 0);
});

test('public ice URLs load the glTF 2 kit and the intended surface and panoramic PNGs', async () => {
  const glb = gunzipSync(await readFile(new URL(iceKitURL)));
  assert.equal(glb.toString('ascii', 0, 4), 'glTF');
  assert.equal(glb.readUInt32LE(4), 2);
  assert.equal(glb.readUInt32LE(8), glb.length);
  assert.equal(glb.toString('ascii', 16, 20), 'JSON');
  const { nodes } = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
  for (const name of ['cave_roof', 'calving_chunk_00', 'ice_curtain'])
    assert.ok(
      nodes.some((node) => node.name === name),
      name,
    );
  for (const [url, width, height] of [
    [glacierSurfaceURL, 1254, 1254],
    [auroraSkyURL, 1774, 887],
  ]) {
    const image = await readFile(new URL(url));
    assert.equal(image.toString('hex', 0, 8), '89504e470d0a1a0a');
    assert.equal(image.toString('ascii', 12, 16), 'IHDR');
    assert.equal(image.readUInt32BE(16), width);
    assert.equal(image.readUInt32BE(20), height);
    assert.equal(
      image.toString('ascii', image.length - 8, image.length - 4),
      'IEND',
    );
  }
});

test('crystal deck layers keep base uniforms, shader keys and independent disposal', () => {
  const texture = new T.Texture();
  let disposed = 0;
  texture.addEventListener('dispose', () => disposed++);
  const deck = createCrystalDeckMaterials();
  const basic = createCrystalDeckMaterials({ neutral: true });
  deck.finish(texture);
  const keys = new Set();
  for (const [mat, lib, uniform] of [
    [deck.crystalHigh, 'physical', 'paneIceMap'],
    [deck.crystalLow, 'standard', 'paneIceMap'],
    [deck.frost, 'standard', 'glasswakeIceMap'],
    [deck.ties, 'standard', 'tieGrain'],
  ]) {
    const shader = { ...T.ShaderLib[lib], uniforms: {} };
    mat.onBeforeCompile(shader);
    assert.equal(shader.uniforms[uniform].value, texture);
    assert.match(shader.fragmentShader, /vJoint/);
    keys.add(mat.customProgramCacheKey());
  }
  assert.equal(keys.size, 3);
  assert.notEqual(
    basic.frost.customProgramCacheKey(),
    deck.frost.customProgramCacheKey(),
  );
  const sky = createAuroraMaterial(texture, { stormVeil: true });
  assert.equal(sky.uniforms.skyMap.value, texture);
  sky.dispose();
  const seam = createIceFractureMaterial({ overhead: true });
  assert.equal(seam.depthWrite, false);
  seam.dispose();
  for (const part of [
    createIceBlade(),
    createIceBlade(true),
    createIceBladeSocket(),
  ]) {
    part.computeBoundingBox();
    assert.ok(!part.boundingBox.isEmpty());
    part.dispose();
  }
  basic.dispose();
  deck.dispose();
  assert.equal(disposed, 0);
  texture.dispose();
  assert.equal(disposed, 1);
});
