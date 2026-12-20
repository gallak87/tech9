import * as T from 'three';
import { sampleCindercoilEvent, surgeAt } from './mechanics.js';
import {
  createAshPlume,
  createAirborneAsh,
  createVentEmbers,
  createHeatVeil,
} from '@worldkit/environment/volcanic';

const smooth = T.MathUtils.smoothstep;

/** Route frame distinguishes exposed decks from the deck over an inverted craft. */
export function sampleCindercoilAtmosphere(track, state, motion) {
  const distance = T.MathUtils.euclideanModulo(state.distance, track.length);
  const frame = track.sample(distance);
  const section = track.sections.find(
    (s) => distance >= s.start && distance < s.end,
  );
  const overhead = 1 - smooth(frame.up.y, -0.18, 0.35);
  const exposure = 1 - overhead;
  const cool = ['teeth', 'crown', 'ashgate'].includes(section?.id);
  const surge = surgeAt(track, state);
  const feedback = motion?.motion ?? motion;
  const contact =
    feedback && Object.hasOwn(feedback, 'contactId')
      ? typeof feedback.contactId === 'string'
      : (surge?.contact ?? false);
  const event = sampleCindercoilEvent(state.time);
  const jump = track.jumps[0];
  const ventProximity =
    smooth(distance, jump.takeoff - 150, jump.takeoff - 45) *
    (1 - smooth(distance, jump.landingStart + 30, jump.landingEnd));
  const hot = Math.min(
    1,
    (surge?.coverage ?? 0) * (contact ? 1 : 0.3) +
      event.vent * ventProximity * 0.65 +
      (cool ? 0 : 0.12),
  );
  return {
    exposure,
    ash: exposure * (cool ? 0.15 : 0.8),
    hot: exposure * hot,
    contact,
  };
}

/** Bounded world-space fields end above their authored receiving deck; no X/Z ground assumption. */
export function createCindercoilAtmosphere(track, ventPosition) {
  const group = new T.Group();
  group.name = 'Cindercoil / exposed ash, vent embers and local heat';
  let seed = 418;
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const positions = [],
    floors = [];
  for (let i = 0; i < 680; i++) {
    const distance = random() * track.length;
    const frame = track.sample(distance);
    const point = frame.position.clone();
    point.x += (random() - 0.5) * 140;
    point.z += (random() - 0.5) * 140;
    // A road overhead shelters the rolled district; emit no ash underneath it.
    point.y += 8 + random() * 58;
    positions.push(...point.toArray());
    floors.push(frame.position.y + 7, frame.up.y < 0 ? 0 : 1);
  }
  const ashGeometry = new T.BufferGeometry();
  ashGeometry.setAttribute(
    'position',
    new T.Float32BufferAttribute(positions, 3),
  );
  ashGeometry.setAttribute(
    'receiving',
    new T.Float32BufferAttribute(floors, 2),
  );
  const ashMaterial = createAirborneAsh();
  const ash = new T.Points(ashGeometry, ashMaterial);
  ash.frustumCulled = false;
  group.add(ash);
  const emberPositions = [];
  for (let i = 0; i < 120; i++)
    emberPositions.push(random(), random(), random());
  const emberGeometry = new T.BufferGeometry();
  emberGeometry.setAttribute(
    'position',
    new T.Float32BufferAttribute(emberPositions, 3),
  );
  const emberMaterial = createVentEmbers();
  const embers = new T.Points(emberGeometry, emberMaterial);
  embers.position.copy(ventPosition);
  embers.frustumCulled = false;
  group.add(embers);
  const heatMaterial = createHeatVeil();
  const heat = new T.Mesh(new T.PlaneGeometry(74, 105), heatMaterial);
  heat.position.copy(ventPosition).add(new T.Vector3(0, 60, 0));
  group.add(heat);
  const plumeTime = { value: 0 };
  const { geometry: plumeGeometry, material: plumeMaterial } = createAshPlume({
    time: plumeTime,
  });
  const ventPlume = new T.InstancedMesh(plumeGeometry, plumeMaterial, 16);
  const rupturePlume = new T.InstancedMesh(
    plumeGeometry,
    plumeMaterial.clone(),
    16,
  );
  rupturePlume.material.onBeforeCompile = plumeMaterial.onBeforeCompile;
  const plumePose = new T.Object3D();
  const ruptureSource = new T.Vector3(...track.landmarks.rupture.position);
  ruptureSource.y = -24;
  const lateral = track.sample(track.jumps[0].takeoff).right;
  for (const [field, source] of [
    [ventPlume, ventPosition],
    [rupturePlume, ruptureSource],
  ]) {
    field.name =
      field === ventPlume
        ? 'Cindercoil / source vent ash plume'
        : 'Cindercoil / fault ash plume';
    field.userData.aoExclude = true;
    field.frustumCulled = false;
    for (let i = 0; i < 16; i++) {
      const row = i % 8,
        side = i < 8 ? -1 : 1;
      // Keep the vent plume downwind of the gap and receiving shelf.
      plumePose.position.copy(source);
      if (field === ventPlume)
        plumePose.position.addScaledVector(lateral, 98 + row * 10 + side * 15);
      else plumePose.position.x += 24 + row * 10 + side * 18;
      plumePose.position.y += 35 + row * 31;
      const size = 17 + row * 4.5;
      plumePose.scale.set(size * 1.2, size, size * 0.86);
      plumePose.rotation.set(i * 0.4, i * 1.2, i * 0.7);
      plumePose.updateMatrix();
      field.setMatrixAt(i, plumePose.matrix);
    }
    group.add(field);
  }
  return {
    group,
    update({ state, time = 0, settings = {}, camera, motion } = {}) {
      const exposure = state
        ? sampleCindercoilAtmosphere(track, state, motion)
        : { ash: 0 };
      const event = sampleCindercoilEvent(time);
      ash.visible = !settings.reducedMotion;
      ashMaterial.uniforms.time.value = time;
      ashMaterial.uniforms.exposure.value = exposure.ash;
      ashGeometry.setDrawRange(0, settings.quality === 'low' ? 180 : 680);
      embers.visible = !settings.reducedMotion && event.vent > 0;
      emberMaterial.uniforms.time.value = time;
      emberMaterial.uniforms.eruption.value = event.vent;
      emberGeometry.setDrawRange(0, settings.quality === 'low' ? 28 : 120);
      heat.visible =
        !settings.reducedMotion && settings.quality !== 'low' && event.vent > 0;
      heatMaterial.uniforms.time.value = time;
      heatMaterial.uniforms.eruption.value = event.vent;
      if (camera) heat.quaternion.copy(camera.quaternion);
      plumeTime.value = settings.reducedMotion ? 0 : time;
      ventPlume.material.opacity = 0.045 + event.vent * 0.13;
      rupturePlume.material.opacity = 0.045 + event.rupture * 0.09;
      ventPlume.count = rupturePlume.count =
        settings.quality === 'low' ? 8 : 16;
    },
  };
}
