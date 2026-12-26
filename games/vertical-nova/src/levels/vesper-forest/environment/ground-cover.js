import * as T from 'three';
import {
  disposeForestKit,
  prepareForestParts,
} from '@worldkit/environment/forest';
import { assetURL } from '../../../assets/url.js';
import { loadLevelModel } from '../../../assets/level-model.js';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';
import { randomSource } from './terrain.js';

const up = new T.Vector3(0, 1, 0);
const names = ['grass_tall', 'fern_a', 'fern_b'];

// Match the grove's pinned wind response. Shading darkens the base where
// blades overlap and lets the upper branches catch the afternoon sun.
function finishPlant(geometry, material, reach) {
  geometry.computeBoundingBox();
  const height = geometry.boundingBox.max.y;
  const { position, color } = geometry.attributes;
  const weights = [],
    anchors = [],
    gradients = [],
    phases = [];
  for (let i = 0; i < position.count; i++) {
    const t = position.getY(i) / height;
    const light = T.MathUtils.smoothstep(t, 0, 0.83);
    color.setXYZ(
      i,
      0.22 + 0.78 * light,
      0.31 + 0.66 * light,
      0.44 + 0.31 * light,
    );
    anchors.push(0, 0, 0);
    weights.push(t);
    gradients.push(0, 1 / height, 0);
    phases.push(0);
  }
  geometry.setAttribute('windAnchor', new T.Float32BufferAttribute(anchors, 3));
  geometry.setAttribute(
    'windGradient',
    new T.Float32BufferAttribute(gradients, 3),
  );
  geometry.setAttribute('windWeight', new T.Float32BufferAttribute(weights, 1));
  geometry.setAttribute('windPhase', new T.Float32BufferAttribute(phases, 1));
  material.alphaToCoverage = false;
  material.alphaTest = 0.36;
  material.emissiveIntensity = 0.034;
  material.roughness = 0.65;
  material.normalScale.setScalar(0.42);
  // As in Tornado's grain fields, retract distant stems into their own
  // root before they leave the active batch. No transparent depth sorting.
  appendShaderPatch(material, ':vesper-bank-cover', (shader) => {
    shader.uniforms.coverReach = reach;
    shader.vertexShader =
      'uniform float coverReach;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <project_vertex>',
        `float eye = distance(cameraPosition, instanceMatrix[3].xyz);
       transformed *= 1. - smoothstep(.66*coverReach, coverReach, eye);
       #include <project_vertex>`,
      );
  });
}

// A mossy shelf and a soil slope both supply the exact triangles the
// driver sees. Sample colonies on the upper faces only, so roots don't
// float over seams or follow a continuous height field through the rocks.
function sow(geometry, terrain, plant, random) {
  const { position, moss } = geometry.attributes;
  const index = geometry.index.array;
  const triangle = new T.Triangle();
  const { a, b, c } = triangle;
  const center = new T.Vector3(),
    normal = new T.Vector3();
  const p = new T.Vector3();
  const isLedge = geometry !== terrain.mesh.geometry;
  const route = terrain.route.filter(({ y }) => y < 240);
  for (let i = 0; i < index.length; i += 3) {
    a.fromBufferAttribute(position, index[i]);
    b.fromBufferAttribute(position, index[i + 1]);
    c.fromBufferAttribute(position, index[i + 2]);
    triangle.getMidpoint(center);
    if (center.y < terrain.river.level - 3 || center.y > 165) continue;
    triangle.getNormal(normal);
    if (normal.y < 0.42) continue;
    if (
      moss.getX(index[i]) + moss.getX(index[i + 1]) + moss.getX(index[i + 2]) <
      1.55
    )
      continue;
    if (!route.some((r) => r.distanceToSquared(center) < 190 ** 2)) continue;
    // Dense clumps interrupted by long patches of bare rock, rather than
    // a uniform carpet at every waterline.
    const density = isLedge ? 1 / 47 : 1 / 132;
    const count = Math.floor(
      random() + triangle.getArea() * normal.y * density,
    );
    for (let j = 0; j < count; j++) {
      const u = Math.sqrt(random()),
        v = random();
      p.copy(a)
        .multiplyScalar(1 - u)
        .addScaledVector(b, u * (1 - v))
        .addScaledVector(c, u * v);
      if (
        p.y < terrain.river.level + 0.5 ||
        (isLedge && p.y < terrain.surfaceHeight(p.x, p.z))
      )
        continue;
      const clump =
        Math.cos(0.095 * p.x + Math.sin(0.1 * p.z)) +
        Math.sin(0.14 * p.z + p.x * 0.04);
      if (clump < -0.82) continue;
      const fern = random() < 0.19 + 0.11 * clump;
      const kind = fern ? (random() < 0.5 ? 1 : 2) : 0;
      const size = fern ? 7 + random() * 10 : 2.6 + random() * 4.5;
      plant(p, normal, kind, size);
    }
  }
}

export async function growBanks({
  group,
  terrain,
  ledges,
  foliageClearance,
  lifetime,
}) {
  const { scene } = await loadLevelModel(
    assetURL('assets/levels/vesper-forest/understory.glb.gz'),
  );
  lifetime.defer(() => disposeForestKit(scene));
  const random = randomSource(72503);
  const layers = names.map((name) => {
    const [{ geometry, material }] = prepareForestParts(scene, name);
    lifetime.own(geometry);
    lifetime.own(material);
    const reach = { value: 0 };
    finishPlant(geometry, material, reach);
    return { name, geometry, material, reach, plants: [] };
  });
  const align = new T.Quaternion(),
    yaw = new T.Quaternion();
  const scale = new T.Vector3(),
    point = new T.Vector3();
  function plant(p, normal, kind, size) {
    const layer = layers[kind];
    align.setFromUnitVectors(up, normal).slerp(yaw.identity(), 0.28);
    yaw.setFromAxisAngle(up, random() * 2 * Math.PI);
    scale.setScalar(size).divideScalar(layer.geometry.boundingBox.max.y);
    scale.y *= 0.75 + random() * 0.36;
    point.copy(p).addScaledVector(normal, -size * 0.115);
    const matrix = new T.Matrix4().compose(point, align.multiply(yaw), scale);
    if (foliageClearance.intersectsGeometry(layer.geometry, matrix)) return;
    const light = random();
    const color = new T.Color().setRGB(
      0.57 + light * 0.8,
      0.79 + light * 0.49,
      0.99 - light * 0.54,
    );
    layer.plants.push({ matrix, color, point: point.clone() });
  }
  sow(terrain.mesh.geometry, terrain, plant, randomSource(4923));
  const ledgeRandom = randomSource(8607);
  for (const part of ledges) sow(part, terrain, plant, ledgeRandom);
  for (const layer of layers) {
    const { name, geometry, material, plants } = layer;
    const mesh = lifetime.own(
      new T.InstancedMesh(geometry, material, plants.length),
    );
    mesh.name = 'Vesper / ' + name;
    mesh.receiveShadow = true;
    mesh.count = 0;
    mesh.computeBoundingSphere();
    group.add(mesh);
    layer.mesh = mesh;
  }
  const frustum = new T.Frustum(),
    matrix = new T.Matrix4();
  return {
    configure(camera, quality) {
      frustum.setFromProjectionMatrix(
        matrix.multiplyMatrices(
          camera.projectionMatrix,
          camera.matrixWorldInverse,
        ),
      );
      for (const { mesh, plants, reach, name } of layers) {
        const grass = name === 'grass_tall';
        reach.value = (grass ? 225 : 370) * (quality === 'low' ? 0.72 : 1);
        const max = (reach.value + 32) ** 2;
        let count = 0;
        for (const item of plants) {
          if (
            camera.position.distanceToSquared(item.point) > max ||
            frustum.planes.some(
              (plane) => plane.distanceToPoint(item.point) < -80,
            )
          )
            continue;
          mesh.setMatrixAt(count, item.matrix);
          mesh.setColorAt(count++, item.color);
        }
        mesh.count = count;
        mesh.visible = count > 0;
        if (!count) continue;
        for (const attribute of [mesh.instanceMatrix, mesh.instanceColor]) {
          attribute.clearUpdateRanges();
          attribute.addUpdateRange(0, count * attribute.itemSize);
          attribute.needsUpdate = true;
        }
        mesh.computeBoundingSphere();
      }
    },
  };
}
