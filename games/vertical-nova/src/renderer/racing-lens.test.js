import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { createAirflow } from './airflow.js';
import {
  racingBlurStrength,
  racingLens,
  trackRacingSubjects,
} from './racing-lens.js';

const strength = (kmh, options = {}) =>
  racingBlurStrength({ speed: kmh / 3.6, ...options });

test('peripheral glints stretch with travel and quiet down in the draft', (t) => {
  const air = createAirflow();
  t.after(() => air.dispose());
  const { mesh } = air;
  const { amount, reach } = mesh.material.uniforms;
  assert.equal(mesh.material.depthWrite, false);
  assert.equal(mesh.material.depthTest, true);
  air.update(true, 45, {});
  assert.equal(mesh.visible, false);
  air.update(true, 150, {});
  const cruise = reach.value;
  assert.equal(mesh.visible, true);
  air.update(true, 150, { boost: 1 });
  assert.ok(reach.value > cruise);
  const exposed = amount.value;
  air.update(true, 150, { boost: 1, draft: 1 });
  assert.ok(amount.value < exposed / 2);
  air.update(true, 500, {});
  assert.ok(reach.value > cruise * 3 && reach.value <= 11);
  air.update(false, 500, { boost: 1 });
  assert.equal(mesh.visible, false);
});

test('the same absolute speed gives the same blur across ship and course speeds', () => {
  assert.equal(strength(0), 0);
  assert.ok(strength(120) > 0.015);
  assert.ok(Math.abs(strength(400) - 0.16) < 1e-12);
  assert.ok(Math.abs(strength(700) - 0.28) < 1e-12);
  for (const kmh of [120, 400, 700, 1000]) {
    for (const cruiseSpeed of [106, 157, 252])
      assert.equal(strength(kmh, { cruiseSpeed }), strength(kmh));
  }
});

test('boost and Vector add to the speed curve, even above 700 km/h', () => {
  for (const options of [{}, { boost: 1 }, { catapulting: true }]) {
    assert.equal(strength(0, options), 0);
    for (let kmh = 10; kmh <= 1600; kmh += 10)
      assert.ok(strength(kmh, options) > strength(kmh - 10, options));
    assert.ok(strength(3000, options) < 0.41);
  }
  for (const kmh of [400, 700, 1100]) {
    const boosted = strength(kmh, { boost: 1 });
    assert.ok(strength(kmh) < boosted);
    assert.ok(boosted < strength(kmh, { catapulting: true }));
    assert.equal(strength(kmh, { boost: 2 }), boosted);
    assert.equal(strength(kmh, { boost: -1 }), strength(kmh));
  }
});

test('each view can size the craft protection used by the blur mask and sample guard', (t) => {
  const race = new ShaderPass(racingLens);
  const inspector = new ShaderPass(racingLens);
  t.after(() => {
    race.dispose();
    inspector.dispose();
  });
  assert.equal(race.uniforms.craftRadius.value, 0.1);
  inspector.uniforms.craftRadius.value = 0.25;
  assert.equal(race.uniforms.craftRadius.value, 0.1);
  assert.match(
    racingLens.fragmentShader,
    /smoothstep\(craftRadius,craftRadius\+\.13,fromCraft\)/,
  );
  assert.match(racingLens.fragmentShader, /fromCraft-craftRadius/);
});

test('only the configured racing lens protects nearby visible subjects', (t) => {
  const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 2000);
  const targets = [
    new Vector3(0, 0, -40),
    new Vector3(0, 0, 20),
    new Vector3(0, 0, -600),
    new Vector3(200, 0, -40),
  ];
  const pass = new ShaderPass(racingLens);
  t.after(() => pass.dispose());
  const project = trackRacingSubjects(pass, {
    positions: () => targets,
    radius: 9,
  });
  const other = new ShaderPass(racingLens);
  t.after(() => other.dispose());
  assert.equal(other.material.defines.RACING_SUBJECTS, undefined);
  assert.equal(other.uniforms.subjects, undefined);
  const { uniforms, defines } = pass.material;
  project(camera);
  assert.equal(uniforms.subjectCount.value, 1);
  assert.equal(uniforms.aspect.value, camera.aspect);
  const projected = uniforms.subjects.value;
  assert.equal(projected.length, defines.RACING_SUBJECTS * 4);
  assert.equal(projected[0], 0.5);
  assert.equal(projected[1], 0.5);
  assert.ok(projected[2] > 0);
  assert.equal(projected[3], 1);
  camera.position.z = -50;
  project(camera);
  assert.equal(uniforms.subjectCount.value, 0);
});

test('distant moving subjects can opt into a larger focus range without changing other views', (t) => {
  const camera = new PerspectiveCamera(68, 16 / 9, 0.2, 4000);
  const subject = new Vector3(0, 0, -800);
  const options = { positions: () => [subject], radius: 67 };
  const near = new ShaderPass(racingLens);
  const far = new ShaderPass(racingLens);
  t.after(() => {
    near.dispose();
    far.dispose();
  });
  trackRacingSubjects(near, options)(camera);
  const project = trackRacingSubjects(far, {
    ...options,
    fadeStart: 900,
    fadeEnd: 1200,
  });
  project(camera);
  assert.equal(near.uniforms.subjectCount.value, 0);
  assert.equal(far.uniforms.subjectCount.value, 1);
  assert.equal(far.uniforms.subjects.value[3], 1);
  subject.z = -1050;
  project(camera);
  assert.equal(far.uniforms.subjects.value[3], 0.5);
  subject.z = -1250;
  project(camera);
  assert.equal(far.uniforms.subjectCount.value, 0);
});
