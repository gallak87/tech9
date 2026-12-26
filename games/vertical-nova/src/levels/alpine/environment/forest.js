import * as T from 'three';
import { seededRandom } from '../../../track/geometry.js';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';

// Bake overlapping whorls in depth order. Each bough carries drooping
// sprays, dark undersides and a broken cap of windblown snow.
function spruceAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 1024;
  const c = canvas.getContext('2d');
  const random = seededRandom(6419);
  const line = (x, y, u, v, w, color) => {
    c.strokeStyle = color;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.stroke();
  };
  c.lineCap = 'round';
  for (let tree = 0; tree < 3; tree++) {
    const x = 256 + 512 * tree;
    line(x, 1017, x, 89, 13, '#352b26');
    const limbs = [];
    for (let i = 0; i < 166; i++) {
      const t = (i + random()) / 166,
        yaw = 2.4 * i + 0.4 * random();
      const r = (138 + 76 * random()) * t ** 0.69 * (tree === 1 ? 0.82 : 1);
      limbs.push({
        t,
        y: 23 + t * 809,
        dx: Math.sin(yaw) * r,
        z: Math.cos(yaw) * r,
      });
    }
    limbs.sort((a, b) => a.z - b.z);
    for (const { t, y, dx, z } of limbs) {
      const light = 0.47 - 0.19 * t + (0.31 * z) / 205;
      const snow = tree === 0 ? 0.84 : tree === 1 ? 0.44 : 0.66;
      const length = 22 + Math.floor(55 * t);
      const slope = 15 + (0.28 + 0.16 * random()) * Math.hypot(dx, z);
      const leaf = 5 + 9 * t;
      for (let k = 0; k < length; k++) {
        const q = k / length,
          px = x + dx * q,
          py = y + slope * (1 - (1 - q) ** 2) + z * q * 0.19;
        const tipX = px + (random() - 0.5) * (21 + 27 * t),
          tipY = py + leaf * (0.83 + 2.6 * random()) * (1.2 - 0.5 * q);
        const lum = Math.floor(8 + light * 22 + random() * 11);
        line(
          px,
          py,
          tipX,
          tipY,
          leaf * 0.71,
          'rgb(' + lum + ',' + (lum + 18) + ',' + (lum + 19) + ')',
        );
        for (let b = 0; b < 4; b++)
          line(
            tipX,
            tipY,
            tipX + (random() - 0.5) * 20,
            tipY + 13 * random(),
            2,
            '#203c3f',
          );
      }
      const shift = random() * 0.38;
      for (let k = 0; k < length; k++) {
        const q = k / length;
        if (random() > 0.8 || Math.sin(q * 21 + shift * 13) < 0.5 - snow * 1.45)
          continue;
        const px = x + dx * q,
          py = y + slope * (1 - (1 - q) ** 2) + z * q * 0.19;
        const a = leaf * (0.46 + random()) * (1.25 - 0.53 * q);
        const lum = Math.min(
          224,
          Math.floor(
            (115 + light * 123 + random() * 32) * (tree === 1 ? 0.79 : 1),
          ),
        );
        line(px - a * 0.57, py + 3, px + a * 0.6, py + 5, a, '#536c82');
        line(
          px - a * 0.49,
          py,
          px + a * 0.44,
          py - 2,
          a * 0.84,
          'rgb(' + lum + ',' + (lum + 15) + ',' + (lum + 31) + ')',
        );
      }
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 2;
  map.name = 'Alpine Rush / snow-laden spruce';
  return map;
}

// Three tapered radial cards per spruce keep volume through inversions.
// Face normals follow the crown instead of flipping with the camera.
function crown() {
  const p = [],
    uv = [],
    n = [],
    index = [];
  for (let side = 0; side < 3; side++) {
    const angle = (side * Math.PI) / 3,
      dx = Math.sin(angle),
      dz = Math.cos(angle);
    const b = p.length / 3;
    for (const y of [0, 0.49, 1])
      for (const sign of [-1, 1]) {
        const r = (0.49 - 0.34 * y) * sign;
        p.push(dx * r * 0.5, y, dz * r * 0.5);
        uv.push(0.5 + r, y);
        n.push(dx * 0.64 * sign, 0.768, dz * 0.64 * sign);
      }
    for (const k of [b, b + 2])
      index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
  }
  const geo = new T.BufferGeometry();
  for (const [attr, array, size] of [
    ['position', p, 3],
    ['normal', n, 3],
    ['uv', uv, 2],
  ])
    geo.setAttribute(attr, new T.Float32BufferAttribute(array, size));
  geo.setIndex(index);
  return geo;
}

export function plantForest({ group, land, exclusions, shade, track }) {
  const map = spruceAtlas();
  const material = new T.MeshLambertMaterial({
    map,
    side: T.DoubleSide,
    alphaTest: 0.39,
  });
  material.shadowSide = T.DoubleSide;
  appendShaderPatch(material, '/alpine-spruce', (shader) => {
    shader.vertexShader = replaceShader(
      shader.vertexShader,
      '#include <uv_vertex>',
      `
    #include <uv_vertex>
    vMapUv.x=(uv.x+mod(float(gl_InstanceID),3.))/3.;
    `,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal*=faceDirection;',
    );
  });
  const geo = crown(),
    random = seededRandom(922831);
  const patches = new Map();
  const { ground, nearest } = land;
  // A light, irregular timberline above, dense pockets of forest below.
  const villageSlope = track.jumps[1];
  for (let z = -14950; z < 650; z += 11)
    for (let x = -2750; x < 1520; x += 11) {
      const px = x + 11 * random(),
        pz = z + 11 * random();
      const y = ground(px, pz);
      const { p, d } = nearest(px, pz);
      if (d < 35 || (d > 240 && random() > 0.32)) continue;
      const density =
        0.7 +
        0.22 * Math.sin(px * 0.017 + pz * 0.011) +
        0.26 * Math.cos(px * 0.026 - pz * 0.018) +
        0.19 * Math.sin(pz * 0.006);
      if (
        random() >
        density * (1 - 0.89 * T.MathUtils.smoothstep(y, 2740, 3500))
      )
        continue;
      if (
        Math.abs(ground(px, pz + 6) - y) > 6 ||
        Math.abs(ground(px + 6, pz) - y) > 6
      )
        continue;
      if (
        p &&
        exclusions.some(
          (t) => (px - t.x) ** 2 + (pz - t.z) ** 2 < (t.radius + 2) ** 2,
        )
      )
        continue;
      const village =
        p &&
        p.s > villageSlope.landingStart &&
        p.s < villageSlope.landingEnd &&
        px > p.x;
      const h =
        (11 + random() * 24) * (d < 60 ? 0.86 : 1) * (village ? 0.55 : 1);
      shade(px, pz, h * 0.41, 0.82);
      for (let i = 1; i < 6; i++)
        shade(px + i * h * 0.19, pz + i * h * 0.2, h * (0.33 - 0.03 * i), 0.48);
      const key = Math.floor(px / 425) * 100 + Math.floor(pz / 425);
      if (!patches.has(key)) patches.set(key, []);
      patches.get(key).push({ x: px, y: y - 1.9, z: pz, h });
    }
  const clusters = [],
    matrix = new T.Matrix4(),
    tint = new T.Color();
  for (const trees of patches.values()) {
    const mesh = new T.InstancedMesh(geo, material, trees.length);
    mesh.name = 'Alpine Rush / firs';
    trees.forEach(({ x, y, z, h }, i) => {
      const w = h * (0.83 + 0.54 * random());
      matrix
        .makeRotationY(random() * Math.PI)
        .scale(new T.Vector3(w, h, w))
        .setPosition(x, y, z);
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, tint.setScalar(0.58 + random() * 0.46));
    });
    mesh.computeBoundingBox();
    mesh.receiveShadow = true;
    group.add(mesh);
    clusters.push(mesh);
  }
  return {
    update({ camera, settings }) {
      for (const mesh of clusters) {
        const d = mesh.boundingBox.distanceToPoint(camera.position);
        mesh.visible = d < (settings?.quality === 'low' ? 1380 : 1930);
        mesh.castShadow = d < 265;
      }
    },
    dispose() {
      for (const m of clusters) m.dispose();
      map.dispose();
    },
  };
}
