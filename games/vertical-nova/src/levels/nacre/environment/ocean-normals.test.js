import test from 'node:test';
import assert from 'node:assert/strict';
import { RepeatWrapping } from 'three';
import { createNacreOceanNormals } from './ocean-normals.js';

test('Nacre foam occupies only the spare channels of the shared ripple map', () => {
  const shared = createNacreOceanNormals();
  const packed = createNacreOceanNormals(256, { foam: true });
  try {
    assert.equal(packed.wrapS, RepeatWrapping);
    assert.equal(packed.wrapT, RepeatWrapping);
    assert.equal(packed.generateMipmaps, true);
    const original = shared.image.data;
    const ocean = packed.image.data;
    assert.equal(ocean.length, original.length);
    let film = 0;
    let clear = 0;
    let dense = 0;
    let sparse = 0;
    for (let i = 0; i < ocean.length; i += 4) {
      assert.equal(ocean[i], original[i]);
      assert.equal(ocean[i + 1], original[i + 1]);
      assert.equal(original[i + 2], 255);
      assert.equal(original[i + 3], 255);
      if (ocean[i + 2] > 220) film++;
      if (ocean[i + 2] < 32) clear++;
      if (ocean[i + 3] > 160) dense++;
      if (ocean[i + 3] < 96) sparse++;
    }
    // Thin walls around mostly open cells, with independent variations
    // in density to leave both solid and broken parts of the crest.
    const cells = ocean.length / 4;
    assert.ok(0.05 * cells < film && film < 0.35 * cells);
    assert.ok(clear > 0.4 * cells);
    assert.ok(dense > 0.1 * cells && sparse > 0.1 * cells);
  } finally {
    shared.dispose();
    packed.dispose();
  }
});
