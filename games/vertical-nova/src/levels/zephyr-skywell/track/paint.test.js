import test from 'node:test';
import assert from 'node:assert/strict';
import { ShaderLib, Texture, Vector3 } from 'three';
import { createSkywellTrack } from './model.js';
import { createSkywellRoad } from './road.js';

test('the finished road releases its shared and cloned surface resources once while borrowing its reflection', () => {
  const road = createSkywellRoad({ track: createSkywellTrack() });
  const resources = new Map();
  const observe = (resource) => {
    if (!resource || resources.has(resource)) return;
    resources.set(resource, 0);
    resource.addEventListener('dispose', () =>
      resources.set(resource, resources.get(resource) + 1),
    );
  };
  road.group.traverse((mesh) => {
    observe(mesh.geometry);
    for (const material of [mesh.material].flat().filter(Boolean)) {
      observe(material);
      for (const value of Object.values(material))
        if (value?.isTexture) observe(value);
    }
  });
  const reflection = new Texture();
  let borrowedDisposals = 0;
  reflection.addEventListener('dispose', () => borrowedDisposals++);
  road.setReflection(reflection);
  road.dispose();
  road.dispose();
  assert.ok(resources.size > 15);
  assert.deepEqual(
    [...resources.values()].filter((count) => count !== 1),
    [],
  );
  assert.equal(borrowedDisposals, 0);
  reflection.dispose();
});

test('receiver paint marks the actual accepted lane across its runout without adding a driving surface', () => {
  const track = createSkywellTrack();
  const road = createSkywellRoad({ track, shape: true });
  try {
    const fields = road.group.children.filter(
      (mesh) => mesh.userData.receiverId,
    );
    assert.equal(
      fields.length,
      track.jumps.filter((jump) => jump.receiverType !== 'tube').length,
    );
    for (const field of fields) {
      const jump = track.jumps.find(
        (entry) => entry.id === field.userData.receiverId,
      );
      const coordinates = field.geometry.getAttribute('roadCoord');
      let minimum = Infinity,
        maximum = -Infinity;
      let start = Infinity,
        end = -Infinity;
      for (let i = 0; i < coordinates.count; i++) {
        minimum = Math.min(minimum, coordinates.getY(i));
        maximum = Math.max(maximum, coordinates.getY(i));
        start = Math.min(start, coordinates.getX(i));
        end = Math.max(end, coordinates.getX(i));
      }
      assert.ok(
        Math.abs(maximum - minimum - jump.catchWidth) < 0.002,
        jump.label,
      );
      assert.ok(Math.abs(minimum + jump.catchWidth / 2) < 0.002, jump.label);
      assert.ok(Math.abs(start - jump.landingStart - 0.5) < 0.002, jump.label);
      assert.ok(Math.abs(end - jump.landingEnd + 0.5) < 0.002, jump.label);
      assert.ok((maximum - minimum) / track.width >= 0.9, jump.label);
      assert.equal(field.userData.drivingSurface, undefined);
      assert.equal(field.userData.roadSurface, undefined);
    }
  } finally {
    road.dispose();
  }
});

test('Skywell keeps the kit weave in register across the catch deck and faces both curbs toward the pilot', () => {
  const track = createSkywellTrack();
  const road = createSkywellRoad({ track });
  try {
    const normal = new Vector3();
    const deck = road.group.getObjectByName('Woven structural running deck');
    const material = deck.material;
    const shader = { ...ShaderLib.standard };
    material.onBeforeCompile(shader, {});
    assert.match(shader.fragmentShader, /bridgeBand/);
    assert.match(shader.fragmentShader, /tracery/);
    assert.equal(material.map.repeat.x, track.width / 0.8);
    const sides = new Set();
    for (const mesh of road.group.children) {
      const { roadCoord, uv } = mesh.geometry.attributes;
      if (mesh.userData.receiverId) {
        assert.equal(mesh.material.map, material.map);
        assert.equal(
          mesh.material.customProgramCacheKey(),
          material.customProgramCacheKey(),
        );
        assert.equal(mesh.userData.drivingSurface, undefined);
        for (const i of [0, 1])
          assert.ok(
            Math.abs(uv.getX(i) - (0.5 + roadCoord.getY(i) / track.width)) <
              1e-6,
          );
      }
      if (
        !['Ivory containment shoulder', 'Receiver edge induction'].includes(
          mesh.name,
        )
      )
        continue;
      for (let i = 0; i < roadCoord.count; i += 37) {
        sides.add(Math.sign(roadCoord.getY(i)));
        normal.fromBufferAttribute(mesh.geometry.attributes.normal, i);
        const up = track.sample(roadCoord.getX(i)).up;
        assert.ok(normal.dot(up) > 0.6, mesh.name);
      }
    }
    assert.equal(sides.size, 2);
  } finally {
    road.dispose();
  }
});
