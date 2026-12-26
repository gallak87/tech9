import { Color, Group, PointLight, Vector3, MathUtils } from 'three';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { createNightweirWater } from './water.js';
import { createNightweirBlackstart } from './blackstart.js';
import { createDistrictWorks } from './works.js';
import { createCity } from './city.js';
import { createLandmarks } from './landmarks.js';
import { hydraulics } from './hydraulics.js';
import { physicalDistance } from '../stations.js';

export async function createNightweirEnvironment({
  track,
  view,
  shape = false,
  loadTexture,
}) {
  const group = new Group();
  group.name = 'Nightweir / occupied stormwater city';
  if (shape)
    return {
      group,
      dispose() {
        group.clear();
      },
    };
  const kit = hydraulics(track);
  const blackstart = createNightweirBlackstart(track, kit);
  const owners = [blackstart];
  const linearWater = new Pass();
  linearWater.needsSwap = false;
  linearWater.render = () => {};
  let detached,
    disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    detached?.();
    linearWater.dispose();
    for (const owner of owners) owner.dispose();
    group.clear();
  }
  try {
    const city = createCity(track, blackstart, { view, loadTexture });
    owners.push(city);
    await city.ready;
    const works = createDistrictWorks(track, blackstart.uniforms.wardFront);
    owners.push(works);
    const water = createNightweirWater(track);
    owners.push(water);
    const landmarks = createLandmarks(track, blackstart);
    owners.push(landmarks);
    // Blend spray in linear light on both presets. This empty pass only
    // requests composition on Low and owns no additional output targets.
    detached = view?.attachWorldPass?.(linearWater);
    for (const owner of owners) group.add(owner.group);
    for (const owner of [works, city])
      view?.registerStaticShadowCasters?.(owner.group);
    const staticMeshes = [...works.group.children];
    for (const mesh of staticMeshes) mesh.geometry.computeBoundingBox();
    const local = new Vector3();
    const fixtures = kit.lights.map((l) => ({
      ...l,
      p: new Vector3(...l.p),
      color: new Color(l.color),
    }));
    for (const gate of track.curtains) {
      const f = track.sample(gate.s);
      for (const side of [-1, 1]) {
        const p = f.position
          .clone()
          .addScaledVector(f.right, side * 32)
          .addScaledVector(f.tangent, -30);
        p.y = f.position.y + 18;
        fixtures.push({
          p,
          color: new Color('#ffa55f'),
          power: 3700,
          distance: gate.s,
        });
      }
    }
    // Keep the renderer's light count stable as districts come online.
    const lamps = Array.from({ length: 3 }, () => {
      const light = new PointLight('#ffc594', 0, 168, 2);
      group.add(light);
      return light;
    });
    return {
      group,
      dispose,
      setReflection(texture) {
        for (const owner of owners) owner.setReflection?.(texture);
      },
      update(frame = {}) {
        if (disposed) return;
        const s = physicalDistance(
          track,
          frame.state?.distance ?? 0,
          frame.ship?.group?.position,
        );
        const live = { ...frame, state: { ...frame.state, distance: s } };
        water.update(live);
        blackstart.update({ ...live, time: water.group.userData.flowTime });
        landmarks.update(live);
        city.update(live);
        if (!frame.camera) return;
        const eye = frame.camera.position;
        for (const mesh of staticMeshes) {
          mesh.visible =
            mesh.geometry.boundingBox.distanceToPoint(
              local.copy(eye).sub(mesh.position),
            ) < 4600;
        }
        for (const l of fixtures) l.range = eye.distanceToSquared(l.p);
        const priority = (f) =>
          f.focusRange && s >= f.focusRange[0] && s <= f.focusRange[1]
            ? -1e6
            : 0;
        fixtures.sort((a, b) => priority(a) - priority(b) || a.range - b.range);
        lamps.forEach((light, i) => {
          const f = fixtures[i];
          light.position.copy(f.p);
          light.color.copy(f.color);
          light.intensity =
            f.power *
            (1 - MathUtils.smoothstep(f.range, 360 * 360, 650 * 650)) *
            (f.focusRange
              ? MathUtils.smoothstep(
                  s,
                  f.focusRange[0] - 40,
                  f.focusRange[0] + 40,
                )
              : MathUtils.smoothstep(
                  blackstart.uniforms.front.value,
                  f.p.z - 100,
                  f.p.z + 80,
                ));
        });
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
