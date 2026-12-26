import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createGlasswakeEliminatorTrack } from './model.js';
import { buildFractureRoad } from './road.js';

test('the pack lanes follow both banks on continuous glass without launch or current markings', (t) => {
  const track = createGlasswakeEliminatorTrack();
  const road = buildFractureRoad({ track });
  t.after(() => road.dispose());
  const deck = road.group.children.filter((o) => o.userData.drivingSurface);
  for (let s = 0; s < track.length; s += 31) {
    const f = track.sample(s);
    for (const x of [-24, 0, 24]) {
      const p = f.position.clone().addScaledVector(f.right, x);
      const ray = new T.Raycaster(
        p.clone().addScaledVector(f.up, 1),
        f.up.clone().negate(),
        0,
        2,
      );
      const [hit] = ray.intersectObjects(deck, false);
      assert.ok(hit?.point.distanceTo(p) < 0.03, 'surface at ' + s + ', ' + x);
    }
  }
  const glass = deck[0].material;
  assert.ok(glass.transparent && glass.forceSinglePass);
  const shader = { ...T.ShaderLib.standard, uniforms: {} };
  glass.onBeforeCompile(shader);
  assert.deepEqual(shader.uniforms.laneDashes.value.toArray(), [
    track.width / 6,
    36,
    18.5,
    7,
  ]);
  assert.ok(!shader.uniforms.breaksAt && !shader.uniforms.channels);
  assert.ok(!glass.defines.COMET_BREAKS && !glass.defines.COMET_CHANNELS);
});

test('both rails warn of the upcoming cut, hold under reduced motion and reset at the finish', (t) => {
  const track = createGlasswakeEliminatorTrack();
  const road = buildFractureRoad({ track });
  t.after(() => road.dispose());
  const { cut } = road.materials;
  const lamps = road.group.children.filter((o) => o.material === cut);
  assert.equal(lamps.length, 2 * track.cutGates.length);
  for (const s of track.cutGates) {
    const f = track.sample(s);
    const offsets = lamps
      .map((lamp) => lamp.position.clone().sub(f.position))
      .filter((delta) => delta.length() < track.width)
      .map((delta) => delta.dot(f.right));
    assert.equal(offsets.length, 2);
    for (const sign of [-1, 1])
      assert.ok(offsets.some((x) => x * sign > track.width / 2 + 1.6));
  }

  const brightness = (elapsed, reducedMotion = false, result = null) => {
    road.update({
      settings: { reducedMotion },
      time: elapsed,
      eliminator: { elapsed, nextCut: 22, result },
    });
    return cut.emissiveIntensity;
  };
  const idle = brightness(0);
  assert.equal(brightness(18.99), idle);
  assert.ok(brightness(19) > idle);
  assert.ok(brightness(20, true) > idle);
  assert.equal(brightness(20, true), brightness(21, true));
  assert.equal(brightness(21, false, 'eliminated'), idle);
  assert.equal(brightness(22.1), idle);

  const probe = new T.Texture();
  let releases = 0;
  cut.addEventListener('dispose', () => releases++);
  road.setReflection(probe);
  assert.equal(cut.envMap, probe);
  road.dispose();
  road.dispose();
  assert.equal(releases, 1);
  assert.equal(cut.envMap, null);
  assert.equal(road.group.children.length, 0);
  probe.dispose();
});
