import {
  createCascadeFoam,
  createCascadeSpray,
} from '@worldkit/environment/basilica';

function litSpray(mesh, name) {
  mesh.name = name;
  mesh.userData.aoExclude = true;
  mesh.renderOrder = 4;
  return mesh;
}

// The same clock drives the cistern, crossing and cliffside sources. Keep
// the crossing mist outboard of the launch and receiving camera corridor.
export function createFallSpray(clock, { crossing = false } = {}) {
  const mesh = createCascadeSpray({
    clock,
    width: crossing ? 87 : 68,
    height: crossing ? 125 : 360,
    clearRadius: crossing ? 19 : 0,
    runout: crossing ? 6 : 22,
  });
  mesh.material.name = 'Zephyr sunlit fall aeration';
  return litSpray(mesh, 'Zephyr / thinning sunlit aeration');
}

export function createImpactFoam(clock) {
  const mesh = createCascadeFoam({ clock, width: 28, length: 34 });
  mesh.material.name = 'Zephyr receiver contact foam';
  return litSpray(mesh, 'Zephyr / turbulent receiving impact');
}
