import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BoxGeometry,
  Color,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  ShaderLib,
  Texture,
} from 'three';
import {
  FACTORY_APPEARANCE,
  LIVERIES,
  liveryAvailable,
  validAppearance,
} from './appearance.js';
import { CONTRACTS } from '../progression/saga.js';
import { createFleetShip } from './fleet.js';
import { createShip } from './index.js';
import { createHullPaint } from './hull-paint.js';

const style = (patch) => ({
  ...FACTORY_APPEARANCE,
  livery: 'custom',
  ...patch,
});

test('earned liveries follow existing milestones and validate the complete saved recipe', () => {
  const pilot = { saga: [], cups: [] };
  assert.equal(liveryAvailable('tidal', pilot), true);
  assert.equal(liveryAvailable('alpine', pilot), false);
  assert.equal(liveryAvailable('pulse', pilot), false);
  pilot.saga.push('bastion');
  pilot.cups.push('apex');
  assert.equal(liveryAvailable('alpine', pilot), true);
  assert.equal(liveryAvailable('pulse', pilot), true);
  assert.equal(liveryAvailable('aureus', pilot), false);
  pilot.saga.push(...CONTRACTS.map(({ id }) => id));
  for (const { id, appearance } of LIVERIES) {
    assert.equal(liveryAvailable(id, pilot), true);
    assert.equal(appearance.wake, appearance.secondary);
    assert.equal(appearance.panel, null);
    assert.equal(validAppearance(appearance, pilot), true);
    assert.equal(
      validAppearance({ ...appearance, panel: '#204060' }, pilot),
      false,
    );
    assert.equal(validAppearance({ ...appearance, number: 11 }, pilot), false);
  }
  for (const patch of [
    { number: 100 },
    { number: -1 },
    { number: 0.25 },
    { primary: 'url(paint)' },
    { secondary: 'blue' },
    { panel: 'red' },
    { panel: '#12345678' },
    { panel: undefined },
    { exhaust: '#zzz000' },
    { wake: '#fff' },
    { gloves: 0xff00ff },
    { jacket: '#12345678' },
    { finish: 'silver' },
    { decal: 'circle' },
    { stripe: 'double' },
    { unknown: 'field' },
  ])
    assert.equal(validAppearance(style(patch), pilot), false);
  for (const number of [null, 0, 99])
    assert.equal(validAppearance(style({ number }), pilot), true);
  assert.equal(validAppearance(style({ panel: '#aBc123' }), pilot), true);
});

test('Panel neutralizes baked service tint, preserves hardware and restores the exact factory material', () => {
  for (const id of ['needle', 'kestrel']) {
    const mapped = id === 'needle';
    const base = mapped ? new Color(0.214, 0.268, 0.314) : new Color(1, 1, 1);
    const panel = new MeshPhysicalMaterial({
      name: id + '_CeramicService',
      map: mapped ? new Texture() : null,
      color: mapped ? 0xffffff : new Color(0.255, 0.302, 0.335),
    });
    const hardware = new MeshPhysicalMaterial({
      name: id + '_Metal',
      color: 0x626970,
    });
    const original = panel.color.clone();
    const paint = createHullPaint([panel, hardware], id);
    for (const color of ['#252b36', '#ff7929', '#eceeea']) {
      paint.update(
        style({ panel: color, secondary: '#ed3a2c', finish: 'metallic' }),
      );
      assert.equal(
        panel.color.clone().multiply(base).getHexString(),
        color.slice(1),
      );
      assert.equal(hardware.color.getHex(), 0x626970);
    }
    paint.update(style({ primary: '#ff00ff', finish: 'matte' }));
    assert.deepEqual(panel.color, original);
    paint.dispose();
  }
});

function model() {
  const hull = new Group();
  for (const name of ['Hull_Ceramic', 'Hull_accent', 'Hull_Power']) {
    const material = new MeshPhysicalMaterial({
      name,
      clearcoat: 0.5,
      roughness: 0.24,
      map: new Texture(),
    });
    hull.add(new Mesh(new BoxGeometry(), material));
  }
  for (const side of ['L', 'R', 'C']) {
    const anchor = new Group();
    anchor.name = 'Exhaust_' + side;
    hull.add(anchor);
  }
  return hull;
}

function uniforms(material) {
  const shader = {
    uniforms: {},
    fragmentShader: ShaderLib.physical.fragmentShader,
  };
  material.onBeforeCompile(shader);
  return shader.uniforms;
}

test('retained ships update paint, wake and exhaust independently without changing the shared source', async (t) => {
  const asset = model();
  const appearance = style({
    primary: '#d01040',
    secondary: '#00ff00',
    wake: '#0000ff',
    stripe: 'slash',
    finish: 'metallic',
    exhaust: '#ff0000',
  });
  const fleet = await createFleetShip({ model: asset, appearance });
  t.after(() => fleet.dispose());
  const hull = fleet.hull;
  const [ceramic, trim, nozzle] = hull.children;
  const plume = fleet.group.getObjectByName('Ion exhaust').material;
  const light = fleet.group.getObjectByProperty('isPointLight', true);
  const coat = uniforms(ceramic.material);
  const guide = uniforms(nozzle.material);
  assert.equal(guide.uIonTint.value.x, 1);
  assert.equal(coat.uStripe.value, 3);
  assert.equal(ceramic.material.metalness, 0.84);
  assert.equal(trim.material.color.getHex(), 0x00ff00);
  assert.equal(fleet.liveryAccent, 0x0000ff);
  assert.equal(asset.children[1].material.color.getHex(), 0xffffff);
  fleet.update({ speed: 300, boost: true });
  assert.equal(plume.uniforms.glowColor.value.getHex(), 0xff0000);
  assert.equal(light.color.getHex(), 0xff0000);

  const key = ceramic.material.customProgramCacheKey();
  await fleet.select(
    'kestrel',
    undefined,
    undefined,
    style({ finish: 'matte', secondary: '#00ff00' }),
  );
  assert.equal(hull, fleet.hull);
  assert.equal(fleet.liveryAccent, fleet.selected.liveryAccent);
  assert.equal(ceramic.material.customProgramCacheKey(), key);
  assert.ok(ceramic.material.roughness > 0.5);
  assert.equal(coat.uStripe.value, 0);
  assert.equal(guide.uIonTint.value.w, 0);
  assert.equal(plume.uniforms.glowColor.value.getHex(), 0x2376ff);
  await fleet.select('kestrel');
  assert.equal(ceramic.material.roughness, 0.24);
  assert.equal(fleet.liveryAccent, fleet.selected.liveryAccent);
  await fleet.select('needle');
  assert.equal(fleet.liveryAccent, fleet.selected.liveryAccent);
  assert.equal(fleet.hull.children[1].material.color.getHex(), 0xffffff);
});

test('one stencil covers number and insignia, and retires on reset or disposal', async (t) => {
  const digits = [];
  const ctx = {
    fillText: (value) => digits.push(value),
    translate() {},
    fill() {},
  };
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  globalThis.Path2D = class {};
  t.after(() => {
    delete globalThis.document;
    delete globalThis.Path2D;
  });
  const ship = await createShip({
    model: model(),
    appearance: style({ number: 0, decal: 'bolt' }),
  });
  const u = uniforms(ship.hull.children[0].material);
  const atlas = u.uStencil.value;
  let disposed = 0;
  atlas.addEventListener('dispose', () => disposed++);
  ship.setAppearance(style({ number: 0, decal: 'bolt', primary: '#123456' }));
  ship.setAppearance(style({ number: 99 }));
  assert.deepEqual(digits, ['00', '99']);
  assert.equal(u.uStencil.value, atlas);
  assert.deepEqual(u.uMark.value.toArray(), [1, 0]);
  ship.setAppearance(null);
  assert.equal(u.uStencil.value, null);
  assert.equal(disposed, 1);
  ship.setAppearance(style({ decal: 'wing' }));
  assert.deepEqual(u.uMark.value.toArray(), [0, 1]);
  u.uStencil.value.addEventListener('dispose', () => disposed++);
  ship.dispose();
  ship.dispose();
  assert.equal(disposed, 2);
});
