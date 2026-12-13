import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import createLevel from '../index.js';
import { createZephyrRoad } from './index.js';

test('every sail pin seats into a bronze socket at its own bank and station', (t) => {
  const track = createLevel().createTrack();
  for (const quality of ['high', 'low']) {
    const road = createZephyrRoad(track, { settings: { quality } });
    t.after(() => road.dispose());
    const { group } = road;
    const sails = group.userData.sailEnvelope;
    const pins = group.getObjectByName('Bronze spar attachment knuckles')
      .geometry.attributes.position;
    const shoes = group.getObjectByName('Cast bronze bridge sockets').geometry
      .attributes.position;
    // Each sail has two shoes and three knuckles. Each jump has four lantern shoes.
    const pinCount = pins.count / (sails.length * 3);
    const shoeCount = shoes.count / (sails.length * 2 + track.jumps.length * 4);
    for (const [i, { s, side }] of sails.entries()) {
      for (const [foot, offset] of [-9, 11].entries()) {
        const frame = track.sample(s + (side < 0 ? 19 : 0) + offset);
        const bounds = (attribute, part, count) => {
          const box = new THREE.Box3();
          for (let j = 0; j < count; j++) {
            const p = new THREE.Vector3()
              .fromBufferAttribute(attribute, part * count + j)
              .sub(frame.position);
            box.expandByPoint(
              new THREE.Vector3(
                side * p.dot(frame.right),
                p.dot(frame.up),
                p.dot(frame.tangent),
              ),
            );
          }
          return box;
        };
        const pin = bounds(pins, 3 * i + foot * 2, pinCount);
        const socket = bounds(shoes, 2 * i + foot, shoeCount);
        const center = pin.getCenter(new THREE.Vector3());
        assert.ok(center.distanceTo(new THREE.Vector3(18.1, 0.3, 0)) < 0.001);
        assert.ok(socket.min.x > 16 && socket.min.x < 17.1);
        assert.ok(socket.intersectsBox(pin));
        assert.ok(socket.containsPoint(center.setY(0.28)));
      }
    }
  }
});

test('Zephyr weave stays metric across banks and owns its maps without owning the reflection', () => {
  const road = createZephyrRoad(createLevel().createTrack());
  const deck = road.group.children.find((o) => o.material.normalMap);
  const maps = [
    deck.material.map,
    deck.material.normalMap,
    deck.material.roughnessMap,
  ];
  const released = [0, 0, 0];
  maps.forEach((m, i) => {
    m.addEventListener('dispose', () => released[i]++);
    assert.deepEqual(m.repeat.toArray(), [32 / 0.8, 2.5 / 0.8]);
    assert.equal(m.generateMipmaps, true);
    assert.equal(
      m.colorSpace,
      i === 0 ? THREE.SRGBColorSpace : THREE.NoColorSpace,
    );
  });
  for (const mesh of road.group.children.filter(
    (o) => o.userData.roadSurface,
  )) {
    const { normal } = mesh.geometry.attributes;
    assert.ok([...normal.array].every(Number.isFinite));
  }
  const probe = new THREE.Texture();
  let probeReleased = 0;
  probe.addEventListener('dispose', () => probeReleased++);
  road.setReflection(probe);
  assert.equal(deck.material.envMap, probe);
  road.dispose();
  road.dispose();
  assert.deepEqual(released, [1, 1, 1]);
  assert.equal(probeReleased, 0);
  probe.dispose();
});
