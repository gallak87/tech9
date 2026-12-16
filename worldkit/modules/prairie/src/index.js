import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createPrairieMaterial } from './finish.js';

export const prairieURL = new URL('../assets/prairie.glb', import.meta.url)
  .href;
export const windRotorMount = Object.freeze([0, 110, 6]);
export const trainLengths = Object.freeze({ Engine: 23, Wagon: 18.4 });

const detailRadius = {
  Barn: 170,
  House: 145,
  Bin: 150,
  Elevator: 255,
  Turbine: 250,
  Rotor: 225,
  Engine: 220,
  Wagon: 145,
  Rail: 110,
};
const neutral = new T.Color(1, 1, 1);

/** Load one owned material and both distance meshes per requested family.
 * A batch accepts rigid world transforms. It maintains its own frustum and
 * distance selection, so begin/submit/end must precede rendering each frame.
 */
export async function loadPrairieKit({ capacity, url = prairieURL, data }) {
  const loader = new GLTFLoader();
  const { scene } = data
    ? await loader.parseAsync(data, '')
    : await loader.loadAsync(url);
  const group = new T.Group();
  group.name = 'Prairie · buildings and rolling stock';
  const source = new Set();
  const imports = new Set();
  scene.traverse((o) => {
    if (!o.isMesh) return;
    source.add(o.geometry);
    imports.add(o.material);
  });
  imports.forEach((m) => m.dispose());
  const material = createPrairieMaterial();
  const batches = {};
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    source.forEach((g) => g.dispose());
    material.dispose();
    group.children.forEach((mesh) => mesh.dispose());
    group.clear();
  }
  function build(name, count, shadow) {
    const geometry = scene.getObjectByName(name)?.geometry;
    if (
      !geometry?.attributes.color ||
      !geometry.attributes.uv ||
      !geometry.attributes.normal
    )
      throw new Error('Missing prairie mesh or finish attributes on ' + name);
    geometry.computeBoundingSphere();
    const mesh = new T.InstancedMesh(geometry, material, count);
    mesh.name = name;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.setColorAt(0, neutral);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    mesh.count = 0;
    group.add(mesh);
    return mesh;
  }
  try {
    for (const [name, count] of Object.entries(capacity)) {
      if (
        !Object.hasOwn(detailRadius, name) ||
        !Number.isInteger(count) ||
        count <= 0
      )
        throw new TypeError('Invalid prairie capacity for ' + name);
      batches[name] = [
        build(name, count, true),
        build(name + 'Far', count, false),
      ];
    }
  } catch (err) {
    dispose();
    throw err;
  }

  const bounds = new T.Sphere();
  const frustum = new T.Frustum();
  const clip = new T.Matrix4();
  const eye = new T.Vector3();
  let cull = false,
    ratio = 1;

  function begin(camera, low = false) {
    group.children.forEach((mesh) => {
      mesh.count = 0;
    });
    ratio = low ? 0.64 : 1;
    cull = !!camera?.isCamera;
    if (cull) {
      camera.updateWorldMatrix(true, false);
      eye.setFromMatrixPosition(camera.matrixWorld);
      clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(
        clip,
        camera.coordinateSystem,
        camera.reversedDepth,
      );
    }
  }
  function submit(name, matrix, tint = neutral) {
    const batch = batches[name];
    bounds.copy(batch[0].geometry.boundingSphere).applyMatrix4(matrix);
    const d = cull ? eye.distanceTo(bounds.center) : 0;
    if (cull && d > bounds.radius + 180 && !frustum.intersectsSphere(bounds))
      return;
    const index =
      d >
      detailRadius[name] * ratio * matrix.getMaxScaleOnAxis() + bounds.radius
        ? 1
        : 0;
    const mesh = batch[index];
    if (mesh.count >= mesh.instanceMatrix.count)
      throw new RangeError('Prairie instance capacity exceeded for ' + name);
    mesh.setMatrixAt(mesh.count, matrix);
    mesh.setColorAt(mesh.count, tint);
    mesh.count++;
  }
  function end() {
    for (const mesh of group.children) {
      mesh.visible = mesh.count !== 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
  }

  return { group, begin, submit, end, dispose };
}
