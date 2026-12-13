import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as T from 'three';
import { finishVolcanicKit } from './materials.js';

export function createEruption({ time, rockTexture }) {
  const fountain = new T.Group();
  fountain.name = 'Cindercoil / active vent molten tongues';

  const ventMaterial = new T.MeshStandardMaterial({
    name: 'Lava / fragmented eruption cores',
    color: '#e45116',
    emissive: '#ff6215',
    emissiveIntensity: 1.8,
    roughness: 0.65,
  });
  const ventRimMaterial = new T.MeshStandardMaterial({
    color: '#262c32',
    roughness: 0.93,
  });
  const streams = [];
  for (let i = 0; i < 5; i += 1) {
    const angle = (i * Math.PI * 2) / 5;
    const height = 95 + i * 10;
    const path = new T.CatmullRomCurve3([
      new T.Vector3(Math.cos(angle) * 7, 0, Math.sin(angle) * 7),
      new T.Vector3(Math.cos(angle) * 9, height * 0.36, Math.sin(angle) * 9),
      new T.Vector3(Math.cos(angle) * 17, height * 0.83, Math.sin(angle) * 17),
      new T.Vector3(Math.cos(angle) * 25, height, Math.sin(angle) * 25),
      new T.Vector3(Math.cos(angle) * 33, height * 0.88, Math.sin(angle) * 33),
    ]);
    streams.push(new T.TubeGeometry(path, 28, 1.8 - i * 0.18, 9, false));
  }
  const tongue = new T.Mesh(mergeGeometries(streams), ventMaterial);
  for (const stream of streams) stream.dispose();
  tongue.name = 'Volcanic / fragmented vent jets';
  fountain.add(tongue);
  const ventRim = new T.Mesh(
    new T.TorusGeometry(37, 6, 6, 32).rotateX(Math.PI / 2),
    ventRimMaterial,
  );

  finishVolcanicKit(fountain, time, rockTexture);

  const spatterGeometry = new T.IcosahedronGeometry(1, 0);
  const spatterVertices = spatterGeometry.attributes.position;
  for (let i = 0; i < spatterVertices.count; i++) {
    const p = new T.Vector3().fromBufferAttribute(spatterVertices, i);
    const radius =
      0.78 + 0.22 * Math.sin(p.x * 11 + p.z * 17) * Math.cos(p.y * 13);
    spatterVertices.setXYZ(i, p.x * radius, p.y * radius, p.z * radius);
  }
  spatterGeometry.computeVertexNormals();
  ventMaterial.flatShading = true;
  const spatter = new T.InstancedMesh(spatterGeometry, ventMaterial, 280);
  spatter.name = 'Cindercoil / broken ballistic molten spray';
  spatter.instanceMatrix.setUsage(T.DynamicDrawUsage);
  spatter.frustumCulled = false;
  return { fountain, ventRim, spatter, ventMaterial };
}
