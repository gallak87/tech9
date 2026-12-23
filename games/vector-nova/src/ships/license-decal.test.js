import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  ShaderLib,
  SRGBColorSpace,
  Texture,
  TextureLoader,
} from 'three';
import { createLicenseDecal } from './license-decal.js';
import { createFleetShip } from './fleet.js';

function ceramic(name) {
  return new MeshPhysicalMaterial({ name, map: new Texture() });
}

function compile(paint) {
  const shader = {
    uniforms: {},
    fragmentShader: ShaderLib.physical.fragmentShader,
  };
  paint.onBeforeCompile(shader);
  return shader.uniforms;
}

test('a retained fleet updates the same hull after promotion and carries the badge to the next ship', async (t) => {
  const fetch = t.mock.method(
    TextureLoader.prototype,
    'loadAsync',
    async (url) => {
      const texture = new Texture({ width: 512, height: 512 });
      texture.name = url;
      return texture;
    },
  );
  const model = new Group();
  model.add(new Mesh(new BoxGeometry(), ceramic('Hull_Ceramic')));
  for (const side of ['L', 'R', 'C']) {
    const anchor = new Group();
    anchor.name = 'Exhaust_' + side;
    model.add(anchor);
  }
  const fleet = await createFleetShip({ model, licenseTier: 'tour' });
  t.after(() => fleet.dispose());
  const original = fleet.hull;
  const uniforms = compile(original.children[0].material);
  assert.match(uniforms.uBadge.value.name, /tour\.webp$/);
  assert.ok(await fleet.select('kestrel', undefined, 'champion'));
  assert.equal(fleet.hull, original);
  assert.match(uniforms.uBadge.value.name, /champion\.webp$/);
  assert.ok(await fleet.select('kestrel'));
  assert.equal(fetch.mock.callCount(), 2);
  assert.ok(await fleet.select('needle'));
  assert.match(
    compile(fleet.hull.children[0].material).uBadge.value.name,
    /champion\.webp$/,
  );
  assert.equal(compile(model.children[0].material).uBadge, undefined);
});

test('blank catalogue hulls mask each racing number and its fin copies without a badge fetch', async (t) => {
  const fetch = t.mock.method(
    TextureLoader.prototype,
    'loadAsync',
    async () => null,
  );
  // Number bounds in the four Blender paint grids, including the stencil stroke.
  for (const [id, x, z, w, h, fins] of [
    ['Kestrel', 0.818, 1.23, 0.38, 0.338, true],
    ['shrike', 1.365, 0.251, 0.38, 0.272, true],
    ['bastion', 1.28, -0.549, 0.516, 0.371, false],
    ['needle', 0.765, -0.964, 0.42, 0.301, true],
  ]) {
    const paint = ceramic(id + '_Ceramic');
    const service = ceramic(id + '_CeramicService');
    const decal = await createLicenseDecal(
      [service, paint],
      id.toLowerCase(),
      'blank',
    );
    const u = compile(paint);
    const panel = u.uPanel.value;
    assert.ok(Math.abs(panel.x - x) + w / 2 < panel.z / 2);
    assert.ok(Math.abs(panel.y - z) + h / 2 < panel.w / 2);
    assert.equal(u.uFin.value.x > 0, fins);
    assert.equal(u.uAspect.value, 0);
    assert.equal(u.uBadge.value, null);
    assert.equal(compile(service).uPanel, undefined);
    decal.dispose();
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('promotions update only the owned hull, retire stale loads and survive a missing print', async (t) => {
  const pending = [];
  t.mock.method(
    TextureLoader.prototype,
    'loadAsync',
    () => new Promise((resolve, reject) => pending.push({ resolve, reject })),
  );
  const source = ceramic('Kestrel_Ceramic');
  const paint = source.clone();
  const decal = await createLicenseDecal([paint], 'kestrel', 'demo');
  assert.equal(compile(paint).uBadge, undefined);
  const disposed = [];
  function badge(label) {
    const texture = new Texture({ width: 512, height: 342 });
    texture.addEventListener('dispose', () => disposed.push(label));
    return texture;
  }
  const first = decal.setTier('independent');
  const promote = decal.setTier('tour');
  pending[1].resolve(badge('tour'));
  await promote;
  const u = compile(paint);
  const key = paint.customProgramCacheKey();
  assert.equal(compile(source).uBadge, undefined);
  assert.equal(u.uBadge.value.colorSpace, SRGBColorSpace);
  assert.equal(u.uBadge.value.flipY, false);
  assert.equal(u.uAspect.value, 512 / 342);
  pending[0].resolve(badge('independent'));
  await first;
  const retry = decal.setTier('champion');
  pending[2].reject(new Error('image unavailable'));
  await retry;
  assert.equal(u.uAspect.value, 0);
  assert.equal(u.uBadge.value, null);
  const win = decal.setTier('champion');
  const gold = badge('champion');
  pending[3].resolve(gold);
  await win;
  assert.equal(u.uBadge.value, gold);
  assert.equal(paint.customProgramCacheKey(), key);
  decal.dispose();
  decal.dispose();
  assert.deepEqual(disposed, ['independent', 'tour', 'champion']);
});
