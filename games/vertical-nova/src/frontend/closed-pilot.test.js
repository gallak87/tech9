import assert from 'node:assert/strict';
import test from 'node:test';
import { SHIPS } from '../ships/catalog.js';
import { PILOT_FINISHES } from '../ships/pilot-finishes.js';
import { createClosedPilot } from './closed-pilot.js';
import { pilotSeat } from './pilot-seat.js';

test('closed-canopy pilots share the inspection pose and stay within the exterior budget', () => {
  for (const { id } of SHIPS) {
    const pilot = createClosedPilot(id);
    const { scale, y, z } = pilotSeat(id);
    assert.deepEqual(pilot.group.position.toArray(), [0, y, z]);
    assert.equal(pilot.group.scale.x, scale);
    pilot.setAppearance({ jacket: '#123456', gloves: '#fedcba' });
    let disposed = 0;
    for (const [i, style] of PILOT_FINISHES.entries()) {
      pilot.setFinish(style.id);
      const batches = new Map();
      let triangles = 0;
      pilot.group.traverse(({ isMesh, geometry, material }) => {
        if (!isMesh) return;
        triangles += (geometry.index ?? geometry.attributes.position).count / 3;
        batches.set(material.name, material);
      });
      assert.ok(triangles > 0 && triangles < 5000, id + ' ' + style.id);
      assert.equal(batches.size, 7);
      assert.equal(batches.get('Jacket trim').color.getHexString(), '123456');
      assert.equal(batches.get('Glove trim').color.getHexString(), 'fedcba');
      const shell = batches.get('Helmet shell');
      shell.addEventListener('dispose', () => disposed++);
      pilot.setFinish(style.id);
      assert.equal(
        disposed,
        i,
        'only discard a helmet when its finish changes',
      );
    }
    pilot.dispose();
    assert.equal(disposed, PILOT_FINISHES.length);
  }
});
