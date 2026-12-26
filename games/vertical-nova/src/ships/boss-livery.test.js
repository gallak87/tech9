import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Matrix4, ShaderLib, Texture, TextureLoader, Vector3 } from 'three';
import { loadBossTarget } from './boss-livery.js';
import { BOSS_HULLS } from './boss-hulls.js';
import { driveRing } from './boss-drive-trim.js';

for (const id of Object.keys(BOSS_HULLS)) {
  test(`${id} loads one finish, keeps it fixed to the banking hull and releases it once`, async (t) => {
    const urls = [];
    t.mock.method(TextureLoader.prototype, 'loadAsync', async (url) => {
      urls.push(new URL(url));
      return new Texture();
    });
    for (const [quality, size, suffix] of [
      ['high', 2048, ''],
      ['low', 1024, '-low'],
    ]) {
      const ship = await loadBossTarget(id, { quality });
      let released = 0;
      const map = ship.livery;
      map.addEventListener('dispose', () => released++);
      try {
        assert.equal(urls.length, 1);
        const file = urls.pop();
        assert.ok(
          file.pathname.endsWith(
            '/assets/ships/bosses/' + id + suffix + '.png',
          ),
        );
        const png = await readFile(file);
        assert.deepEqual(
          [png.readUInt32BE(16), png.readUInt32BE(20), png[25]],
          [size, size, 6],
          'RGBA finish at the selected resolution',
        );
        assert.equal(map.flipY, false);
        const body = ship.group.children.find(
          (o) => o.userData.role === 'boss-body',
        );
        const materials = new Set();
        body.traverse((o) => {
          if (o.material) materials.add(o.material);
        });
        const uniforms = new Set();
        for (const m of materials) {
          const native = m.isMeshPhysicalMaterial
            ? ShaderLib.physical
            : ShaderLib.standard;
          const shader = { ...native, uniforms: {} };
          m.onBeforeCompile(shader);
          const u = shader.uniforms;
          if (m.userData.bossFinish === 'glass' || m.name.endsWith('_Ion')) {
            assert.equal(u.uHullFinish, undefined);
            continue;
          }
          assert.equal(u.uHullFinish?.value, map, m.name);
          uniforms.add(u.uHullFrame.value);
        }
        assert.equal(uniforms.size, 1);
        const [inverse] = uniforms;
        for (const yaw of [0, 1.4]) {
          ship.group.position.set(72, 83, -120);
          ship.group.rotation.set(0.3, yaw, -0.1);
          ship.group.updateMatrixWorld(true);
          for (const m of materials) m.onBeforeRender();
          assert.deepEqual(
            inverse,
            new Matrix4().copy(body.matrixWorld).invert(),
          );
        }
      } finally {
        ship.dispose();
        ship.dispose();
      }
      assert.equal(released, 1);
    }
  });
}

test('drive trim has outward normals on the face, bevels and both sector ends', () => {
  const g = driveRing(
    1,
    [
      [0.6, 0.2],
      [0.7, 0.1],
      [0.9, 0.1],
      [0.95, 0.2],
      [0.805, 0.24],
      [0.96, 0.29],
      [0.8, 0.4],
      [0.6, 0.4],
    ],
    12,
    0.8,
  );
  const { position, normal } = g.attributes;
  const [a, b, c, n] = Array.from({ length: 4 }, () => new Vector3());
  for (let i = 0; i < g.index.count; i += 3) {
    for (const [j, p] of [a, b, c].entries())
      p.fromBufferAttribute(position, g.index.getX(i + j));
    n.fromBufferAttribute(normal, g.index.getX(i));
    assert.ok(b.sub(a).cross(c.sub(a)).dot(n) > 0);
  }
  g.dispose();
});
