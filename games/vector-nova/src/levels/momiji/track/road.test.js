import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, PerspectiveCamera, ShaderLib, Texture } from 'three';
import { SHIPS } from '../../../ships/catalog.js';
import { getCollisionHull } from '../../../ships/collision-hulls.js';
import { slingRules } from '../slings.js';
import { createBells } from '../environment/bells.js';
import { contactRadius, contactY } from '../environment/bonsho.js';
import { createMomijiTrack } from './model.js';
import { createMomijiRoad } from './road.js';

const track = createMomijiTrack();
function uniforms(material) {
  const { vertexShader, fragmentShader } = ShaderLib.standard;
  // Vite's shader minification removes the leading newline.
  const shader = {
    vertexShader: vertexShader.trim(),
    fragmentShader: fragmentShader.trim(),
    uniforms: {},
  };
  material.onBeforeCompile(shader);
  for (const source of [shader.vertexShader, shader.fragmentShader])
    assert.doesNotMatch(source, /[^\s]#define/);
  return shader.uniforms;
}

test('both sides of each sling attach to the selected wing and to the cast induction ring', (t) => {
  const bells = createBells({ track });
  t.after(() => bells.dispose());
  const ship = { group: new Group(), airframe: new Group() };
  ship.group.add(ship.airframe);
  const frame = {
    camera: new PerspectiveCamera(),
    ship,
    time: 1.1,
    settings: {},
    motion: {},
  };
  const line = bells.group.getObjectByName('Momiji / sling');
  const sparks = bells.group.getObjectByName('Momiji / pickup arc');
  const { pin, shoe, phase } = line.material.uniforms;
  for (const bell of track.bells) {
    const drum = bells.group.getObjectByName('Bonsho / ' + bell.id);
    const { position } = drum.geometry.attributes;
    let lower = false,
      upper = false;
    for (let i = 0; i < position.count; i++) {
      const radius = Math.hypot(position.getX(i), position.getZ(i));
      if (Math.abs(radius - contactRadius) > 0.001) continue;
      lower ||= position.getY(i) < contactY;
      upper ||= position.getY(i) > contactY;
    }
    assert.ok(lower && upper);
    const at = track.sample(bell.start + 67);
    ship.group.position.copy(at.position);
    ship.group.quaternion.copy(at.quaternion);
    ship.airframe.rotation.z = bell.side * 0.28;
    frame.motion.sling = { active: true, id: bell.id, time: 1 };
    for (const { id } of SHIPS) {
      ship.group.userData.shipId = id;
      bells.update(frame);
      assert.ok(line.visible && sparks.visible);
      const p = ship.airframe.worldToLocal(pin.value.clone());
      const { bounds } = getCollisionHull(id);
      const x = bell.side < 0 ? bounds.min[0] : bounds.max[0];
      assert.ok(Math.abs(p.x - x) < 0.001, id + ' ' + bell.id);
      const q = drum.worldToLocal(shoe.value.clone());
      assert.ok(Math.abs(q.y - contactY) < 0.001);
      assert.ok(Math.abs(Math.hypot(q.x, q.z) - contactRadius) < 0.001);
    }
  }
  bells.update({ ...frame, settings: { quality: 'low', reducedMotion: true } });
  assert.ok(line.visible && !sparks.visible);
  assert.equal(phase.value, 0);
  frame.motion.sling.active = false;
  bells.update(frame);
  assert.ok(!line.visible && !sparks.visible);
  frame.motion.sling.timed = true;
  bells.update(frame);
  assert.ok(!line.visible && sparks.visible);
  bells.update({ ...frame, time: 0, reset: true, motion: { sling: null } });
  assert.ok(!line.visible && !sparks.visible);
});

test('deck and posts mark the actual capture and release windows and leave both jump gaps open', () => {
  const road = createMomijiRoad({ track });
  const borrowed = new Texture();
  let released = 0,
    foreign = false;
  borrowed.addEventListener('dispose', () => {
    foreign = true;
  });
  road.setReflection(borrowed);
  try {
    const devices = new Group();
    road.group.add(devices);
    road.update({ camera: new PerspectiveCamera() });
    assert.equal(devices.visible, true);
    const checked = new Set();
    for (const o of road.group.children) {
      const kind = o.userData.collisionSolid?.kind;
      if (kind !== 'deck' && kind !== 'rail') continue;
      if (kind === 'deck') {
        const { start, end } = o.geometry.userData.sweep;
        for (const jump of track.jumps)
          assert.ok(end <= jump.takeoff || start >= jump.landingStart);
      }
      if (checked.has(kind)) continue;
      checked.add(kind);
      const { captures, releases, wear, bridges } = uniforms(o.material);
      assert.deepEqual(
        bridges.value.map((b) => b.toArray()),
        track.jumps.map((j) => [j.approach, j.takeoff, j.landingStart]),
      );
      if (kind === 'deck')
        wear.value.addEventListener('dispose', () => {
          released++;
        });
      for (const [i, bell] of track.bells.entries()) {
        assert.deepEqual(captures.value[i].toArray(), [
          bell.captureStart,
          bell.captureEnd,
          bell.side,
        ]);
        assert.deepEqual(releases.value[i].toArray(), [
          bell.end - slingRules.releaseLead,
          bell.end + slingRules.releaseLate,
        ]);
      }
    }
    assert.equal(checked.size, 2);
  } finally {
    road.dispose();
  }
  assert.equal(foreign, false);
  assert.equal(released, 1);
  assert.equal(road.group.children.length, 0);
  borrowed.dispose();
});
