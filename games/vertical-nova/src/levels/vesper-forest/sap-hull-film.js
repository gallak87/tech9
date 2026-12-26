import * as T from 'three';
import {
  canopyScale,
  projectCanopy,
  hullCoverage,
} from '../../effects/hull-coverage.js';
import { createSapCoatingMaterial } from '@worldkit/environment/living-forest';
import {
  appendShaderPatch,
  replaceShader,
} from '../../renderer/shader-patch.js';

/** Borrow the current opaque hull skin; only the lower, patchy wet coat is drawn. */
export function createSapHullFilm() {
  const group = new T.Group();
  group.name = 'Vesper sap / lower hull wet resin';
  group.visible = false;
  group.userData.aoExclude = group.userData.reflectionExclude = true;
  const inverse = new T.Matrix4();
  const uniforms = {
    inverse: { value: inverse },
    lower: { value: -0.12 },
    height: { value: 1.92 },
    time: { value: 0 },
  };
  const canopy = { value: null };
  const material = createSapCoatingMaterial(uniforms);
  // The cockpit briefly borrows the mounted airframe and switches to pilot
  // coordinates at draw time. Keep the resin outside the sealed pilot cell.
  material.onBeforeRender = (_renderer, _scene, camera) => {
    canopy.value = canopyScale(camera);
    uniforms.inverse.value = camera.userData.pilot?.worldToHull ?? inverse;
  };
  appendShaderPatch(material, '/vesper-canopy', (shader) => {
    shader.uniforms.canopyScale = canopy;
    shader.vertexShader =
      projectCanopy +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        '#include <begin_vertex>\n projectCanopy();',
      );
    shader.fragmentShader =
      hullCoverage +
      replaceShader(
        shader.fragmentShader,
        '#include <color_fragment>',
        '#include <color_fragment>\n diffuseColor.a*=hullCoverage();',
      );
  });
  let root,
    modelKey,
    disposed = false;
  const parts = [];
  const eligible = (source, ship) => {
    for (let node = source; node && node !== ship; node = node.parent)
      if (node.userData.aoExclude || node.userData.exhaustHeat) return false;
    return true;
  };
  const visible = (source) => {
    for (let node = source; node; node = node.parent) {
      if (!node.visible) return false;
      if (node === root) return true;
    }
    return false;
  };
  function bind(ship) {
    if (root === ship && modelKey === ship.userData) return;
    group.removeFromParent();
    group.clear();
    parts.length = 0;
    root = ship;
    modelKey = ship.userData;
    ship.traverse((source) => {
      if (
        !source.isMesh ||
        !eligible(source, ship) ||
        !source.geometry.getAttribute('normal')
      )
        return;
      const surfaces = Array.isArray(source.material)
        ? source.material
        : [source.material];
      // The AI chassis and ceramic skin are the two full-body batches. Keep
      // their trim and engines dry, and avoid nine extra draws per rival.
      if (
        surfaces.every(
          (surface) =>
            surface.transparent ||
            /_(glass|power|standby|ion|induction)$/i.test(surface.name) ||
            (ship.userData.rivalId &&
              surface.name &&
              !/_(ceramic|carbon)$/i.test(surface.name)),
        )
      )
        return;
      const mesh = new T.Mesh(source.geometry, material);
      mesh.name = 'Vesper sap / wet lower ' + source.name;
      mesh.matrixAutoUpdate = false;
      mesh.userData.aoExclude = mesh.userData.reflectionExclude = true;
      group.add(mesh);
      parts.push({ source, mesh });
    });
    ship.add(group);
  }
  return {
    group,
    update(ship, contact, bounds, time = 0) {
      if (disposed) return;
      if (ship) bind(ship);
      group.visible = Boolean(ship && contact && parts.length);
      if (!group.visible) return;
      ship.updateWorldMatrix(true, true);
      inverse.copy(ship.matrixWorld).invert();
      uniforms.lower.value = bounds.min[1];
      uniforms.height.value = Math.max(0.1, bounds.max[1] - bounds.min[1]);
      uniforms.time.value = time;
      for (const { source, mesh } of parts) {
        mesh.visible = visible(source);
        mesh.matrix.multiplyMatrices(inverse, source.matrixWorld);
        mesh.matrixWorldNeedsUpdate = true;
      }
    },
    reset() {
      group.visible = false;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      group.clear();
      parts.length = 0;
      material.dispose();
    },
  };
}
