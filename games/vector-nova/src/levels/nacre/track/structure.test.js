import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createLevel3Track } from './model.js';
import { createTidalPiers, createReceiver } from './structure.js';
import { nacreSupportSprayAnchors } from '../environment/marine-weather.js';

const track = createLevel3Track();

test('Nacre spray contacts are inside the actual splayed support shafts', () => {
  const { geometry, landings } = createTidalPiers(track);
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide });
  const shafts = new T.Mesh(geometry, material);
  const ray = new T.Raycaster(undefined, undefined, 0, 10);
  try {
    assert.equal(landings.length, track.jumps.length * 4);
    for (const { distance, position } of nacreSupportSprayAnchors(track)) {
      const across = track.sample(distance).right.clone().setY(0).normalize();
      for (const direction of [across, across.clone().negate()]) {
        ray.set(position, direction);
        assert.ok(ray.intersectObject(shafts).length > 0, String(distance));
      }
    }
  } finally {
    geometry.dispose();
    material.dispose();
  }
});

test('Nacre receiver clears the running lane and stays behind its lip', () => {
  const geometry = createReceiver().scale(track.width / 30, 1, 1);
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    assert.ok(position.getZ(i) > -1.5);
    if (Math.abs(position.getX(i)) <= track.width / 2)
      assert.ok(position.getY(i) < 0);
  }
  geometry.dispose();
});
