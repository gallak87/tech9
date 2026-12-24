import * as T from 'three';
import { assetURL } from '../assets/url.js';
import { createLifetime } from '../core/lifecycle.js';
import { resourcesFor } from '../ships/index.js';
import { loadFleetGLTF } from '../ships/texture-loader.js';
import { fitSeat, dressYoke } from '../ships/cockpit/seat.js';
import { createPilot } from '../ships/cockpit/driver.js';
import { PILOT_FINISHES } from '../ships/pilot-finishes.js';

// Keep the actual wheel, its pivot and the driver's eye-space rig together.
// The dash and glass would obscure the driver from the front of the cell.
async function loadYoke(id, life) {
  const { scene, parser } = await loadFleetGLTF(
    assetURL(`assets/ships/${id}/cockpit.glb`),
  );
  const { geometries, materials, textures } = resourcesFor(scene);
  for (const resource of [...geometries, ...materials]) life.own(resource);
  for (const map of await parser.getDependencies('texture')) textures.add(map);
  for (const map of textures) {
    life.own(map);
    life.defer(() => map.image?.close?.());
  }
  return scene.getObjectByName('Yoke');
}

export async function loadPilotPreview(id) {
  const life = createLifetime();
  try {
    // Settle both loads before cleanup so either can fail without leaking the other.
    const [wheel, bay] = await Promise.allSettled([
      loadYoke(id, life),
      new T.TextureLoader().loadAsync(
        assetURL('assets/ships/pilot-garage.png'),
      ),
    ]);
    if (bay.status === 'rejected') throw bay.reason;
    const panorama = life.own(bay.value);
    if (wheel.status === 'rejected') throw wheel.reason;
    const yoke = wheel.value;
    panorama.wrapS = T.RepeatWrapping;
    panorama.colorSpace = T.SRGBColorSpace;
    panorama.mapping = T.EquirectangularReflectionMapping;
    const { group, setFinish, setAppearance, update, body, trim } = createPilot(
      yoke,
      id,
      life,
      { panorama },
    );
    dressYoke(yoke, id, life, trim);
    fitSeat(body, life, trim);
    group.add(yoke);
    group.rotation.y = Math.PI;
    yoke.rotation.z = -0.085;
    update();
    const rim = new T.DirectionalLight(0xffcea5, 2.75);
    rim.position.set(2.5, 0.8, 2.8);
    const fill = new T.DirectionalLight(0xe2ebff, 1.5);
    fill.position.set(2.8, 3, -1.5);
    fill.castShadow = true;
    fill.shadow.mapSize.set(1024, 1024);
    Object.assign(fill.shadow.camera, {
      left: -0.55,
      right: 0.55,
      bottom: -0.55,
      top: 0.55,
      near: 2.5,
      far: 5,
    });
    fill.shadow.normalBias = 0.001;
    fill.shadow.autoUpdate = false;
    fill.shadow.needsUpdate = true;
    fill.shadow.bias = -0.0002;
    life.own(fill.shadow);
    group.traverse((mesh) => {
      if (mesh.isMesh) mesh.castShadow = mesh.receiveShadow = true;
    });
    group.add(rim, fill);
    return {
      group,
      panorama,
      setAppearance,
      setFinish(id) {
        setFinish(PILOT_FINISHES.find((style) => style.id === id));
        fill.shadow.needsUpdate = true;
      },
      dispose() {
        group.removeFromParent();
        life.dispose();
      },
    };
  } catch (error) {
    life.dispose();
    throw error;
  }
}
