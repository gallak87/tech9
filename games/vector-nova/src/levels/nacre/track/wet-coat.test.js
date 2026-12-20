import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createLevel3Track } from './model.js';
import { buildNacreTrack } from './production.js';
import { firstGill, gillPitch } from './wet-coat.js';

test('Nacre coat follows installed fin heights and open flight intervals and borrows the sky', () => {
  const track = createLevel3Track();
  const sky = new T.Texture();
  const road = buildNacreTrack(track, undefined, sky);
  let released = 0;
  let skyDisposed = 0;
  sky.addEventListener('dispose', () => skyDisposed++);
  const surfaces = road.children.filter((item) => item.userData.roadSurface);
  const fins = road.getObjectByName('Swept pearl gill containment fins');
  try {
    assert.equal(surfaces.length, 3);
    const maps = new Set();
    for (const { material, geometry } of surfaces) {
      const shader = { ...T.ShaderLib.physical, uniforms: {} };
      material.onBeforeCompile(shader);
      assert.equal(shader.uniforms.nacreSky.value, sky);
      assert.equal(shader.uniforms.nacreLength.value, track.length);
      maps.add(shader.uniforms.nacreRail.value);
      const { position, nacreLight } = geometry.attributes;
      assert.equal(nacreLight.count, position.count);
      assert.equal(nacreLight.normalized, true);
      let lit = 0,
        shadow = 0;
      for (let i = 0; i < position.count; i++) {
        const v = nacreLight.getX(i);
        if (position.getY(i) >= 0) assert.equal(v, 0);
        if (v > 0.45) lit++;
        if (v === 0) shadow++;
      }
      assert.ok(shadow > 0);
      if (
        geometry ===
        road.getObjectByName('Broad submerged luminous pressure membrane')
          .geometry
      )
        assert.ok(lit > 1000);
    }
    assert.equal(maps.size, 1);
    const [map] = maps;
    assert.ok(road.userData.getOwnedTextures().has(map));
    map.addEventListener('dispose', () => released++);
    const { width, height, data } = map.image;
    assert.equal(data.length, 131072);
    assert.equal(map.generateMipmaps, true);
    assert.ok(track.length * 3 + width < width * height);
    const matrix = new T.Matrix4();
    let instances = 0;
    for (let slot = 0; slot < width; slot++) {
      const s = firstGill + slot * gillPitch;
      const code = data[4 * slot + 2];
      if (
        s >= track.length ||
        track.jumps.some((j) => s > j.takeoff - 8 && s < j.landingStart + 8)
      ) {
        assert.equal(code, 0);
      } else {
        fins.getMatrixAt(instances, matrix);
        const scale = new T.Vector3().setFromMatrixScale(matrix);
        assert.ok(Math.abs(code / 255 - scale.y) < 0.002);
        instances += 2;
      }
    }
    assert.equal(instances, fins.count);
    for (const { takeoff, landingStart } of track.jumps) {
      for (const station of [takeoff - 4.5, landingStart + 4.5]) {
        const code = data[4 * (width + Math.round(station * 3)) + 2];
        assert.equal(code % 16, 7);
        assert.equal(Math.floor(code / 16), 14);
      }
    }
    // The baked elevation has a clear aperture and a padded border, even
    // though runoff in the other channels repeats across this same texture.
    const sample = (z, y) =>
      data[
        4 *
          (Math.floor(((y + 1.25) / 8) * height) * width +
            Math.floor(((z + 5) / 14) * width))
      ];
    assert.equal(sample(0, 0.3), 255);
    assert.equal(sample(0, 1.6), 0);
    // The lower lip passes through this texel. A binary silhouette showed
    // visible steps in the enlarged reflection beside the rail.
    assert.ok(Math.abs(sample(0, -0.09) - 128) < 24);
    for (let x = 0; x < width; x++) {
      assert.equal(data[x * 4], 0);
      assert.equal(data[((height - 1) * width + x) * 4], 0);
    }
    // Keep both slopes continuous even at the edges of the repeating tile.
    // A quarter step on the quintic ramp spans at most 40% of its range.
    for (const channel of [1, 3]) {
      const slope = (x, y) =>
        data[4 * ((y % height) * width + (x % width)) + channel];
      let largest = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const value = slope(x, y);
          largest = Math.max(
            largest,
            Math.abs(value - slope(x + 1, y)),
            Math.abs(value - slope(x, y + 1)),
          );
        }
      }
      assert.ok(largest > 0 && largest <= 102);
    }
  } finally {
    road.userData.dispose();
    road.userData.dispose();
  }
  assert.equal(released, 1);
  assert.equal(skyDisposed, 0);
  sky.dispose();
});
