import * as T from 'three';
import { beveledBoxGeometry } from '@worldkit/environment/industrial';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';
import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';
import { finishNightweirMetal } from './materials.js';
import { buildStation } from './landmarks-station.js';
import { buildHarbor } from './landmarks-harbor.js';
import { buildPenstock } from './landmarks-penstock.js';

// Batch by physical assembly. Lamps and glazing use a switch-on station
// and radiance on the vertices, so bringing a district online never
// changes a material or adds point lights to the renderer.
function landmarkFinish(distance) {
  const material = new T.MeshStandardMaterial({
    name: 'Nightweir / marine enamel and sheltered glazing',
    vertexColors: true,
    roughness: 0.51,
    metalness: 0.26,
  });
  finishNightweirMetal(material);
  appendShaderPatch(material, '/nightweir-district-light-1', (shader) => {
    shader.uniforms.railDistance = distance;
    shader.vertexShader =
      'uniform float railDistance; attribute vec2 circuit; varying vec2 wardLamp;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        `#include <begin_vertex>
        wardLamp = vec2(smoothstep(circuit.x,circuit.x+85.,railDistance),circuit.y);`,
      );
    shader.fragmentShader =
      'varying vec2 wardLamp;\n' +
      replaceShader(
        shader.fragmentShader,
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if(wardLamp.y>0.) {
          totalEmissiveRadiance+=diffuseColor.rgb*(wardLamp.x*wardLamp.y);
          diffuseColor.rgb*=mix(.025,.15,wardLamp.x);
        }`,
      );
  });
  return material;
}

const up = new T.Vector3(0, 1, 0);

function assemblies(track, visit, collision) {
  const cube = new T.BoxGeometry();
  const color = new T.Color();
  const vertex = new T.Vector3();
  const matrix = new T.Matrix4();
  const rotation = new T.Quaternion();
  const normalMatrix = new T.Matrix3();
  function batch(name, origin, build, motion, scale = 1) {
    // The train, ship and roller shutters move outside the accessible lane.
    // Keep the load-bearing geometry, omit the small trim in collision.
    if (collision && motion) return;
    const points = [],
      indices = [],
      colors = [],
      circuits = [],
      normals = [];
    function add(paint, geometry, local) {
      const { position, normal } = geometry.attributes;
      const offset = points.length / 3;
      color.set(paint.color ?? paint);
      if (local) normalMatrix.getNormalMatrix(local);
      for (let i = 0; i < position.count; i++) {
        vertex.fromBufferAttribute(position, i);
        if (local) vertex.applyMatrix4(local);
        points.push(vertex.x, vertex.y, vertex.z);
        if (collision) continue;
        vertex.fromBufferAttribute(normal, i);
        if (local) vertex.applyNormalMatrix(normalMatrix);
        normals.push(vertex.x, vertex.y, vertex.z);
        colors.push(color.r, color.g, color.b);
        circuits.push(paint.at ?? 0, paint.intensity ?? 0);
      }
      if (geometry.index) {
        for (const index of geometry.index.array) indices.push(index + offset);
      } else for (let i = 0; i < position.count; i++) indices.push(i + offset);
      if (geometry !== cube) geometry.dispose();
    }
    function box(paint, x, y, z, width, height, depth, chamfer) {
      if (chamfer && !collision) {
        add(
          paint,
          beveledBoxGeometry(width, height, depth, chamfer),
          matrix.makeTranslation(x, y, z),
        );
      } else {
        matrix.makeScale(width, height, depth).setPosition(x, y, z);
        add(paint, cube, matrix);
      }
    }
    function beam(paint, a, b, width, depth = width) {
      const start = new T.Vector3(...a),
        end = new T.Vector3(...b);
      const delta = end.clone().sub(start);
      const size = new T.Vector3(width, delta.length(), depth);
      rotation.setFromUnitVectors(up, delta.normalize());
      matrix.compose(start.lerp(end, 0.5), rotation, size);
      add(paint, cube, matrix);
    }
    build({ add, box, beam, collision });
    if (!points.length) return;
    const g = new T.BufferGeometry();
    g.setIndex(indices);
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    if (!collision) {
      g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
      g.setAttribute('circuit', new T.Float32BufferAttribute(circuits, 2));
    }
    if (scale !== 1) g.scale(scale, scale, scale);
    visit(name, origin, g, motion);
  }
  buildStation(track, batch);
  buildPenstock(track, batch);
  buildHarbor(track, batch);
  cube.dispose();
}

export function landmarkSolids(track, collectSolid) {
  assemblies(
    track,
    (name, origin, geometry) => {
      geometry.translate(origin.x, origin.y, origin.z);
      collectSolid({ name, kind: 'structure', geometry });
      geometry.dispose();
    },
    true,
  );
}

export function createLandmarks(track, blackstart) {
  const group = new T.Group();
  group.name = 'Nightweir / commuter line and dockyards';
  const material = landmarkFinish(blackstart.uniforms.distance);
  const motions = [];
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const child of group.children) child.geometry.dispose();
    material.dispose();
    motions.length = 0;
    group.clear();
  }
  try {
    assemblies(
      track,
      (name, origin, geometry, motion) => {
        const mesh = new T.Mesh(geometry, material);
        mesh.name = name;
        geometry.computeBoundingBox();
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.position.copy(origin);
        group.add(mesh);
        if (motion)
          motions.push((s, reduced) => {
            mesh.position.copy(origin).add(motion(s, reduced));
          });
      },
      false,
    );
    fadeSunShadowEdges(group, { boundPointLights: true });
  } catch (error) {
    dispose();
    throw error;
  }
  const local = new T.Vector3();
  function update(frame = {}) {
    const distance = blackstart.uniforms.distance.value;
    for (const move of motions) move(distance, frame.settings?.reducedMotion);
    if (frame.camera) {
      for (const mesh of group.children) {
        local.copy(frame.camera.position).sub(mesh.position);
        mesh.visible = mesh.geometry.boundingBox.distanceToPoint(local) < 4600;
      }
    }
  }
  update();
  return {
    group,
    update,
    dispose,
    setReflection(texture) {
      material.envMap = texture;
      material.envMapIntensity = 0.8;
      material.needsUpdate = true;
    },
  };
}
