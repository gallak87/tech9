import {
  createSaltNoise,
  createSaltDustMaterial,
} from '@worldkit/environment/industrial';
import * as T from 'three';
import { sampleCarrierMotion } from './motion.js';
import { createNomadDustField, sampleNomadDustParticle } from './dust-field.js';

/** Short contact spray feeds overlapping, ground-advected side wakes. Each
 * carrier owns one bounded draw; no simulation buffer or secondary render pass.
 */
export function createNomadDust({ track, settings = {} }) {
  const group = new T.Group();
  group.name = 'Nomad / rolling ground salt';
  group.userData.aoExclude = true;
  group.userData.reflectionExclude = true;
  const texture = createSaltNoise();
  const material = createSaltDustMaterial({
    ...track.saltPlane,
    benches: track.saltBenches,
    texture,
  });
  const records = track.carriers.map((carrier) => {
    const field = createNomadDustField(track, carrier);
    const geometry = new T.PlaneGeometry(2, 2);
    const data = new T.InstancedBufferAttribute(
      new Float32Array(field.particles.length * 4),
      4,
    ).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('dustState', data);
    const mesh = new T.InstancedMesh(
      geometry,
      material,
      field.particles.length,
    );
    mesh.name = `${carrier.id} / wheel spray and rolling salt wake`;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.castShadow = mesh.receiveShadow = false;
    mesh.userData.aoExclude = true;
    mesh.userData.reflectionExclude = true;
    mesh.userData.nomadDust = true;
    mesh.boundingBox = field.bounds;
    mesh.boundingSphere = field.bounds.getBoundingSphere(new T.Sphere());
    group.add(mesh);
    return { carrier, field, mesh, geometry, data, time: null, count: null };
  });
  let disposed = false;
  const matrix = new T.Matrix4(),
    sample = {};
  const cameraPosition = new T.Vector3(),
    worldBounds = new T.Box3();
  const sphere = new T.Sphere(),
    frustum = new T.Frustum();
  function update(frame = {}) {
    if (disposed) return;
    const current = { ...settings, ...frame.settings };
    const low = current.quality === 'low';
    const reduced = current.reducedMotion === true;
    const time = Number.isFinite(track.presentationTime)
      ? track.presentationTime
      : 0;
    const decorationTime = reduced ? 0 : time;
    const camera = frame.camera;
    if (camera) {
      group.updateWorldMatrix(true, false);
      cameraPosition.setFromMatrixPosition(camera.matrixWorld);
      matrix.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      );
      frustum.setFromProjectionMatrix(matrix);
    }
    material.uniforms.dustOpacity.value = low ? 0.64 : 0.68;
    for (const record of records) {
      const { carrier, field, mesh, geometry, data } = record;
      mesh.position
        .copy(carrier.origin)
        .add(sampleCarrierMotion(carrier, time).translation);
      mesh.updateWorldMatrix(true, false);
      let distance = 0;
      if (camera) {
        worldBounds.copy(mesh.boundingBox).applyMatrix4(mesh.matrixWorld);
        distance = worldBounds.distanceToPoint(cameraPosition) / camera.zoom;
        sphere.copy(mesh.boundingSphere).applyMatrix4(mesh.matrixWorld);
        mesh.visible = distance < 6500 && frustum.intersectsSphere(sphere);
      } else mesh.visible = true;
      if (!mesh.visible) continue;
      mesh.count = distance > 2500 ? 18 : low || distance > 1400 ? 36 : 54;
      if (
        record.time === decorationTime &&
        record.reduced === reduced &&
        record.count === mesh.count
      )
        continue;
      record.time = decorationTime;
      record.reduced = reduced;
      record.count = mesh.count;
      for (let index = 0; index < mesh.count; index++) {
        const particle = field.particles[index];
        sampleNomadDustParticle(
          track,
          carrier,
          particle,
          time,
          reduced,
          sample,
        );
        matrix.makeScale(sample.width, 1, 1).setPosition(sample.position);
        matrix.elements[4] = sample.axis.x * sample.height;
        matrix.elements[5] = sample.axis.y * sample.height;
        matrix.elements[6] = sample.axis.z * sample.height;
        mesh.setMatrixAt(index, matrix);
        data.setXYZW(
          index,
          particle.seed,
          particle.kind === 'spray' ? 1 : 0,
          sample.fraction,
          decorationTime,
        );
      }
      mesh.instanceMatrix.needsUpdate = true;
      geometry.attributes.dustState.needsUpdate = true;
    }
  }
  update();
  return {
    group,
    texture,
    update,
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      group.clear();
      for (const { mesh, geometry } of records) {
        mesh.dispose();
        geometry.dispose();
      }
      material.dispose();
      texture.dispose();
    },
  };
}
