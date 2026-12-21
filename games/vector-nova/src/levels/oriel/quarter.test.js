import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { Raycaster, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createLifetime } from '../../core/lifecycle.js';
import { createOrielTrack } from './track/model.js';
import {
  createGardenQuarter,
  getGardenQuarterReservation,
} from './environment/garden-quarter.js';
import {
  createShoreQuarter,
  getShoreQuarterReservation,
} from './environment/shore-quarter.js';
import { createPromenadeTerraces } from './environment/promenades.js';
import garden from '../../../assets/levels/oriel/blender/garden-quarter/manifest.json' with { type: 'json' };
import shore from '../../../assets/levels/oriel/blender/shore-quarter/manifest.json' with { type: 'json' };

const source = (name) => new URL(`../../../${name}`, import.meta.url);
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
function watchResources(scene) {
  const resources = new Map();
  scene.traverse((object) => {
    if (!object.isMesh) return;
    for (const resource of [object.geometry, ...[].concat(object.material)]) {
      if (resources.has(resource)) continue;
      resources.set(resource, 0);
      resource.addEventListener('dispose', () =>
        resources.set(resource, resources.get(resource) + 1),
      );
    }
  });
  return resources;
}

for (const [name, manifest, createQuarter, folder, getReservation] of [
  [
    'garden',
    garden,
    createGardenQuarter,
    'garden-quarter',
    getGardenQuarterReservation,
  ],
  [
    'shore',
    shore,
    createShoreQuarter,
    'shore-quarter',
    getShoreQuarterReservation,
  ],
]) {
  const packed = await readFile(source(manifest.export.path));
  const bytes = gunzipSync(packed);
  const parse = () =>
    new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    );
  test(`Oriel ${name} quarter matches its editable route, terrain and exported asset`, async () => {
    const track = createOrielTrack();
    assert.equal(manifest.geometryVersion, track.geometryVersion);
    assert.equal(hash(packed), manifest.export.sha256);
    const guides = await readFile(
      source(`assets/levels/oriel/blender/${folder}/road-guides.json`),
    );
    assert.equal(hash(guides), manifest.roadGuidesSHA256);
    // Both frontages and the outer, smoothed wings must use the production
    // frames, including the part of the market guide past the lap seam.
    const { points } = JSON.parse(guides);
    assert.ok(points[0].s <= manifest.reservation.start - 360);
    assert.ok(points.at(-1).s >= manifest.reservation.end + 360);
    for (const point of points) {
      const frame = track.sample(point.s);
      for (const key of ['position', 'right', 'up', 'tangent'])
        assert.ok(
          frame[key].distanceTo(new Vector3().fromArray(point[key])) < 1e-6,
          `Stale ${name} ${key} at ${point.s} m`,
        );
    }
    assert.ok(manifest.foundation.minimumBurialMetres >= 1.99);
    assert.ok(manifest.foundation.minimumTopClearanceMetres > 0);
    const terrain = await readFile(
      source('assets/levels/oriel/blender/ground/height-field.json'),
    );
    assert.equal(hash(terrain), manifest.terrainSHA256);
  });
  test(`Oriel ${name} quarter leaves shoulders and chase envelope open, and releases each asset once`, async () => {
    const track = createOrielTrack(),
      lifetime = createLifetime();
    const borrowedMap = new Texture();
    let borrowedDisposals = 0;
    borrowedMap.addEventListener('dispose', () => borrowedDisposals++);
    let watched;
    const quarter = await createQuarter({
      track,
      lifetime,
      stoneMaps: {
        apply(material) {
          material.map = borrowedMap;
        },
        coordinates() {},
      },
      loadAsset: async () => {
        const asset = await parse();
        watched = watchResources(asset.scene);
        return asset;
      },
    });
    try {
      assert.ok(quarter.plantingAnchors.length > 20);
      quarter.group.updateMatrixWorld(true);
      const ray = new Raycaster();
      ray.near = 0;
      ray.far = 7.5;
      for (
        let s = manifest.reservation.start - 50;
        s <= manifest.reservation.end + 60;
        s += 8
      ) {
        const frame = track.sample(s);
        for (const side of [-1, 1])
          for (const height of [0, 7, 15]) {
            const position = frame.position
              .clone()
              .addScaledVector(frame.right, side * 24)
              .addScaledVector(frame.up, height);
            ray.set(position, frame.right.clone().multiplyScalar(side));
            assert.equal(
              ray.intersectObject(quarter.group, true).length,
              0,
              `quarter encroaches on shoulder/camera at ${s}, ${side}, ${height}`,
            );
          }
      }
      for (const anchor of quarter.plantingAnchors) {
        assert.ok(anchor.position.toArray().every(Number.isFinite));
        assert.ok(Math.abs(anchor.quaternion.length() - 1) < 1e-6);
      }
      const frame = track.sample(
        (manifest.reservation.start + manifest.reservation.end) / 2,
      );
      assert.equal(quarter.reservation.contains(frame.position), false);
      assert.equal(
        quarter.reservation.contains(
          frame.position
            .clone()
            .addScaledVector(frame.right, manifest.reservation.side * 80)
            .addScaledVector(frame.up, 2000),
        ),
        false,
        'local reservation must preserve the overhead city',
      );
    } finally {
      quarter.dispose();
      quarter.dispose();
      lifetime.dispose();
      assert.equal(
        borrowedDisposals,
        0,
        'the environment owns borrowed stone maps',
      );
      borrowedMap.dispose();
    }
    assert.ok([...watched.values()].every((count) => count === 1));
    assert.equal(quarter.group.children.length, 0);
  });
  test(`Oriel ${name} quarter reservation preserves side, boundary and padding behavior`, () => {
    const track = {
      sample(distance) {
        return {
          position: new Vector3(0, 0, distance),
          tangent: new Vector3(0, 0, 1),
          right: new Vector3(1, 0, 0),
          up: new Vector3(0, 1, 0),
        };
      },
    };
    const reservation = getReservation(track);
    const { start, end, side, minOffset, maxOffset } = manifest.reservation;
    const distance = start + 64;
    assert.equal(reservation.side, side);
    for (const at of [start, distance, end])
      for (const lateral of [side * minOffset, side * 80, side * maxOffset])
        assert.equal(reservation.containsTrackPlacement(at, lateral), true);
    for (const at of [start - 0.01, end + 0.01])
      assert.equal(reservation.containsTrackPlacement(at, side * 80), false);
    assert.equal(
      reservation.containsTrackPlacement(distance, -side * 80),
      false,
    );
    for (const lateral of [
      side * (minOffset - 0.01),
      side * (maxOffset + 0.01),
    ])
      assert.equal(
        reservation.containsTrackPlacement(distance, lateral),
        false,
      );
    assert.equal(
      reservation.containsTrackPlacement(start - 2, side * (minOffset - 2), 2),
      true,
    );
    assert.equal(
      reservation.containsTrackPlacement(end + 2, side * (maxOffset + 2), 2),
      true,
    );
    for (const height of [-200, 0, 300])
      assert.equal(
        reservation.contains(new Vector3(side * 80, height, distance)),
        true,
      );
    for (const height of [-200.01, 300.01])
      assert.equal(
        reservation.contains(new Vector3(side * 80, height, distance)),
        false,
      );
    assert.equal(
      reservation.contains(new Vector3(-side * 80, 0, distance)),
      false,
    );
    assert.equal(
      reservation.contains(new Vector3(side * 80, 302, distance), 2),
      true,
    );
  });
  test(`Oriel ${name} quarter releases every decoded resource if material integration fails`, async () => {
    const lifetime = createLifetime();
    let watched;
    await assert.rejects(
      createQuarter({
        track: createOrielTrack(),
        lifetime,
        loadAsset: async () => {
          const asset = await parse();
          watched = watchResources(asset.scene);
          return asset;
        },
        stoneMaps: {
          apply() {
            throw new Error('finish unavailable');
          },
        },
      }),
      /finish unavailable/,
    );
    lifetime.dispose();
    assert.ok([...watched.values()].every((count) => count === 1));
  });
}

test('Oriel sunken shore court replaces the raised shelf while preserving its opposite promenade', () => {
  const track = createOrielTrack(),
    lifetime = createLifetime();
  const reservation = getShoreQuarterReservation(track);
  const promenade = createPromenadeTerraces(
    track,
    (resource) => lifetime.own(resource),
    null,
    { reservations: [reservation] },
  );
  let opposite = 0;
  try {
    promenade.group.traverse((mesh) => {
      const coordinates = mesh.geometry?.attributes.roadCoord;
      if (!coordinates) return;
      for (let i = 0; i < coordinates.count; i++) {
        const s = coordinates.getX(i),
          lateral = coordinates.getY(i);
        if (s <= reservation.start + 1 || s >= reservation.end - 1) continue;
        assert.ok(
          lateral <= 0,
          'old positive-side shelf must not bury the sunken court',
        );
        if (lateral < -32) opposite++;
      }
    });
    assert.ok(opposite > 100, 'opposite promenade stays built');
  } finally {
    lifetime.dispose();
  }
});
