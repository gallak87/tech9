import * as T from 'three';
import { beveledBoxGeometry } from '@worldkit/environment/industrial';
import { finishUmbraMaterial } from './materials.js';
import {
  mergeGeometries,
  mergeVertices,
} from 'three/addons/utils/BufferGeometryUtils.js';

// The distant instruments occupy tens of pixels. Bake the export's member
// colors and contact shading into one lit batch and keep the luminous inlays
// in a second, unlit batch. All six streams share the three resulting meshes.
function coloredGeometry(geometry, color, emissive = false) {
  const contact = geometry.attributes.color;
  const colors = new Float32Array(geometry.attributes.position.count * 3);
  for (let i = 0; i < colors.length / 3; i++) {
    const shade = contact && !emissive ? contact.getX(i) : 1;
    colors[i * 3] = color.r * shade;
    colors[i * 3 + 1] = color.g * shade;
    colors[i * 3 + 2] = color.b * shade;
  }
  geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
  geometry.deleteAttribute('_umbralight');
  geometry.deleteAttribute('uv');
  return geometry;
}

function batch(parts, material) {
  const geometry = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  geometry.computeBoundingSphere();
  return { geometry, material };
}

export function createStreamGeometry(assets) {
  const stone = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.76,
  });
  finishUmbraMaterial(stone, 'stone', assets.surfaceTexture);
  const glass = new T.MeshBasicMaterial({ vertexColors: true });
  const masonry = [],
    inlays = [];
  // build_umbra_assets.py builds eight alternating inner/outer piers and
  // four open ring tiers. Keep the actual broken tiers and service lights.
  assets.eventPieces.forEach(({ center, parts }, i) => {
    for (const { geometry, material } of parts) {
      const lit = material.emissive.getHex() !== 0;
      if (i < 8 && !lit) continue;
      const copy = geometry.clone().translate(center.x, center.y, center.z);
      if (lit) {
        const color = material.emissive
          .clone()
          .multiplyScalar(material.emissiveIntensity);
        inlays.push(coloredGeometry(copy, color, true));
      } else {
        masonry.push(coloredGeometry(copy, material.color));
      }
    }
    if (i >= 8) return;
    // Keep each broken crown's real height. At this distance only the
    // fluted column, projecting cassettes and flared foot resolve.
    const angle = (i * Math.PI) / 4;
    const radius = i % 2 ? 31 : 24;
    const height = center.y * 2;
    function block(r, y, width, h, color, bevel = 0, cant = 0) {
      let box;
      if (bevel) {
        const casting = beveledBoxGeometry(width, h, width, bevel);
        box = mergeVertices(casting);
        casting.dispose();
      } else box = new T.BoxGeometry(width, h, width);
      box.rotateZ(cant);
      box.translate(Math.cos(angle) * r, y, Math.sin(angle) * r);
      masonry.push(coloredGeometry(box, new T.Color(color)));
    }
    // Recess both shaft ends inside their caps. Keep the courses' iron
    // saddles dark enough to separate them even against the lit disk.
    block(radius, height / 2, 8, height - 20, '#636977');
    block(radius * 1.18, 23, 18, 46, '#a8a394', 2.4, Math.cos(angle) * 0.11);
    for (const [j, y] of [48, 77, 108, 136].entries()) {
      if (y + 10 >= height) continue;
      block(radius, y, 12, 18, (i + j) % 3 ? '#c0b9ac' : '#898b87', 1.15);
      block(radius, y - 9.4, 13, 1.65, '#343e49');
    }
    block(radius, height - 9, 11, 18, '#d6cdb8', 2, i % 2 ? 0.22 : -0.13);
  });
  const instrument = [batch(masonry, stone), batch(inlays, glass)];
  const ribs = assets.templates.rib.map(({ geometry, material }) =>
    coloredGeometry(geometry.clone(), material.color),
  );
  const rib = [batch(ribs, stone)];
  return {
    instrument,
    rib,
    dispose() {
      for (const part of [...instrument, ...rib]) part.geometry.dispose();
      stone.dispose();
      glass.dispose();
    },
  };
}
