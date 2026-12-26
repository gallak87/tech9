import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { createOrielRoad, createOrielTrack } from './index.js';
import { orielIslandEdge, orielRoadBounds } from '../hazards.js';
import { createDevices } from '../devices.js';
import { collectRoadSurfaces } from '../../../pickups/device-mount.js';
import { createDeviceHardware } from '../../../pickups/hardware.js';
import { disposeGroup } from '../../../pickups/geometry.js';

test('Oriel inlays occupy matching deck edges and the same contact vertices in shape and production', (t) => {
  const track = createOrielTrack();
  const road = createOrielRoad(track);
  const shape = createOrielRoad(track, { shape: true });
  t.after(() => {
    road.dispose();
    shape.dispose();
  });
  const deck = (owner) =>
    owner.group.children.filter((m) => m.userData.drivingSurface);
  const surfaces = deck(road),
    plain = deck(shape);
  assert.equal(surfaces.length, 3);
  const perimeters = new Map();
  for (const [i, mesh] of surfaces.entries()) {
    const g = mesh.geometry;
    assert.deepEqual(g.index.array, plain[i].geometry.index.array);
    assert.deepEqual(
      g.attributes.position.array,
      plain[i].geometry.attributes.position.array,
    );
    const { roadCoord, position } = g.attributes;
    for (let j = 0; j < roadCoord.count; j++) {
      const x = roadCoord.getY(j);
      if (
        Math.abs(Math.abs(x) - 18.48) > 0.0001 &&
        Math.abs(Math.abs(x) - 18.9) > 0.0001
      )
        continue;
      const key = roadCoord.getX(j) + ':' + x;
      const point = new T.Vector3().fromBufferAttribute(position, j);
      if (!perimeters.has(key)) perimeters.set(key, point);
      else {
        assert.ok(perimeters.get(key).equals(point));
        perimeters.delete(key);
      }
    }
  }
  assert.equal(perimeters.size, 0);
  const rim = road.group.getObjectByName('Formed limestone parapet');
  const { position, roadCoord, uv } = rim.geometry.attributes;
  for (let i = 0; i < position.count; i += 17) {
    const f = track.sample(roadCoord.getX(i));
    const y = new T.Vector3()
      .fromBufferAttribute(position, i)
      .sub(f.position)
      .dot(f.up);
    assert.ok(Math.abs(y - uv.getX(i)) < 0.002);
  }
});

test('Oriel warnings follow the five closing shoulders and both paired launch walls', (t) => {
  const track = createOrielTrack();
  const road = createOrielRoad(track);
  t.after(() => road.dispose());
  const uniforms = (mesh) => {
    const shader = { ...T.ShaderLib.standard, uniforms: {} };
    mesh.material.onBeforeCompile(shader, null);
    return shader.uniforms;
  };
  const deck = uniforms(
    road.group.children.find((m) => m.material.userData.orielSpans),
  );
  const rim = uniforms(road.group.getObjectByName('Formed limestone parapet'));
  const divider = uniforms(
    road.group.children.find((m) => m.userData.challengeBarrier),
  );
  const zones = deck.narrowings.value;
  assert.equal(rim.narrowings.value, zones);
  assert.equal(divider.narrowings.value, zones);
  assert.equal(zones.length, 7);
  let lastPinch = 0;
  for (const { x: start, y: side, z: rise, w: edge } of zones) {
    // Even in the orchard a lamp run must not replace the previous nose.
    assert.ok(start - 360 > lastPinch + 5);
    lastPinch = start + rise;
    const { min, max } = orielRoadBounds(track, lastPinch);
    if (side <= 0) assert.ok(Math.abs(-min - edge) < 1e-6);
    if (side >= 0) assert.ok(Math.abs(max - edge) < 1e-6);
  }
  assert.deepEqual(
    zones.filter((z) => !z.y).map((z) => z.x),
    track.jumps.map((j) => j.takeoff - 300),
  );

  road.update({ time: 2.5, settings: { reducedMotion: false } });
  assert.equal(rim.warningTime.value, 2.5);
  road.update({ time: 3, settings: { reducedMotion: true } });
  const steady = rim.warningTime.value;
  road.update({ time: 4, settings: { reducedMotion: true } });
  assert.equal(rim.warningTime.value, steady);
});

test('bronze coping stays on the solid side of both chicanes, below the planted bed margin', (t) => {
  const track = createOrielTrack();
  const road = createOrielRoad(track);
  t.after(() => road.dispose());
  const { position, roadCoord } = road.group.getObjectByName(
    'Civic-island bronze coping',
  ).geometry.attributes;
  const point = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    const s = roadCoord.getX(i),
      x = roadCoord.getY(i);
    const island = track.challenges.find(
      (c) =>
        s >= c.start - 0.001 &&
        s <= c.end + 0.001 &&
        (c.kind === 'garden' || Math.sign(x) === c.side),
    );
    assert.ok(island);
    const edge = orielIslandEdge(
      island,
      T.MathUtils.clamp(s, island.start, island.end),
    );
    const fromEdge = (x - edge) * island.side;
    assert.ok(
      fromEdge >= 0 &&
        fromEdge < Math.min(1.1, Math.abs(island.side * 20.55 - edge) * 0.3),
    );
    const frame = track.sample(s);
    const height = point
      .fromBufferAttribute(position, i)
      .sub(frame.position)
      .dot(frame.up);
    assert.ok(height >= 1.758 && height <= 1.932);
  }
});

test('only the lit Sunline strip limits glare and its moving chevrons retain their controls', (t) => {
  const track = createOrielTrack();
  const road = createOrielRoad(track);
  t.after(() => road.dispose());
  const surfaces = collectRoadSurfaces(road.group);
  const devices = createDevices(track).filter((d) => d.type === 'vector');
  const build = (quality, finishDevice) => {
    const pads = createDeviceHardware({
      track,
      surfaces,
      devices,
      quality,
      finishDevice,
    });
    t.after(() => pads.forEach((pad) => disposeGroup(pad.group)));
    return pads;
  };
  const finish = road.group.userData.finishDevice;
  const plain = build('high');
  const treated = build('high', finish);
  const unlit = build('low', finish);
  const target = devices.findIndex(
    (d) => d.id === 'oriel-sunline-launch-vector',
  );
  assert.ok(target >= 0);
  for (const [i, pad] of treated.entries()) {
    for (const [role, material] of Object.entries(pad.materials)) {
      const shader = { ...T.ShaderLib.standard, uniforms: {} };
      material.onBeforeCompile(shader, null);
      assert.equal(shader.fragmentShader.includes('peakGlint'), i === target);
      assert.equal(
        material.customProgramCacheKey() !==
          plain[i].materials[role].customProgramCacheKey(),
        i === target,
      );
      if (role === 'case') {
        assert.match(shader.fragmentShader, /deckStripe/);
        pad.update({ time: 3, running: true, reducedMotion: true });
        assert.equal(shader.uniforms.pickupTime.value, 3);
        assert.equal(shader.uniforms.pickupMotion.value, 0);
      }
    }
    for (const mesh of unlit[i].group.children)
      assert.ok(mesh.material.isMeshBasicMaterial);
  }
});
