import * as T from 'three';
import { EDGE, SHOULDER_START } from './solids.js';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';

// Filter the physical width of each joint against the pixel footprint in
// route metres. Separate 75 mm strips break into black dots on distant banks.
export function finishDeckJoints(material) {
  return appendShaderPatch(material, '/saffron-joints-v2', (shader) => {
    shader.vertexShader = replaceShader(
      `attribute vec2 roadCoord;
      varying vec2 vDeckMetres;
      ${shader.vertexShader}`,
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvDeckMetres=roadCoord;',
    );
    shader.fragmentShader = replaceShader(
      `varying vec2 vDeckMetres;
      float jointCoverage(float offset, float width, float pixel) {
        return clamp((.5*(width+pixel)-abs(offset))/pixel,0.,min(1.,width/pixel));
      }
      ${shader.fragmentShader}`,
      '#include <color_fragment>',
      `#include <color_fragment>
      vec2 deckPixel=max(fwidth(vDeckMetres),vec2(.0001));
      float lateral=abs(vDeckMetres.y);
      // The first expansion joint sits at station 5, then every sixteen metres.
      float panel=jointCoverage(mod(vDeckMetres.x-5.+8.,16.)-8.,.075,deckPixel.x);
      float curb=jointCoverage(lateral-${SHOULDER_START - 0.015},.13,deckPixel.y);
      float edge=jointCoverage(lateral-${EDGE - 0.37},.3,deckPixel.y);
      diffuseColor.rgb*=1.-.55*max(curb,panel*step(lateral,${SHOULDER_START}));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.79,.67,.38),edge);`,
    );
  });
}

// Clip the actual slab triangles in route coordinates, retaining their exact
// barycentric surface. A separate curve sweep can intersect the slab on banks.
export function deckSkinGeometry(
  surfaces,
  track,
  from,
  to,
  [left, right],
  lift,
) {
  // Match Float32 roadCoord at the jump lips so an entire shoulder does not
  // acquire thin slivers when a route station rounds up or down.
  const start = Math.fround(from),
    end = Math.fround(to);
  const lifts = new Map();
  const positions = [],
    normals = [],
    coordinates = [];
  function clip(polygon, axis, boundary, sign) {
    const output = [];
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i],
        b = polygon[(i + 1) % polygon.length];
      const da = (a.uv[axis] - boundary) * sign;
      const db = (b.uv[axis] - boundary) * sign;
      if (da >= -1e-7) output.push(a);
      if (da < 0 !== db < 0) {
        const t = da / (da - db);
        output.push({
          uv: a.uv.map((v, n) => T.MathUtils.lerp(v, b.uv[n], t)),
          point: a.point.clone().lerp(b.point, t),
          normal: a.normal.clone().lerp(b.normal, t),
        });
      }
    }
    return output;
  }
  for (const surface of surfaces) {
    if (surface.end < start || surface.start > end) continue;
    const geometry = surface.geometry,
      index = geometry.index;
    const uv = geometry.attributes.roadCoord,
      normal = geometry.attributes.normal,
      p = geometry.attributes.position;
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i),
        b = index.getX(i + 1),
        c = index.getX(i + 2);
      if (
        Math.max(uv.getX(a), uv.getX(b), uv.getX(c)) < start ||
        Math.min(uv.getX(a), uv.getX(b), uv.getX(c)) > end ||
        Math.max(uv.getY(a), uv.getY(b), uv.getY(c)) < left ||
        Math.min(uv.getY(a), uv.getY(b), uv.getY(c)) > right
      )
        continue;
      let polygon = [a, b, c].map((vertex) => ({
        uv: [uv.getX(vertex), uv.getY(vertex)],
        point: new T.Vector3().fromBufferAttribute(p, vertex),
        normal: new T.Vector3().fromBufferAttribute(normal, vertex),
      }));
      for (const [axis, boundary, sign] of [
        [0, start, 1],
        [0, end, -1],
        [1, left, 1],
        [1, right, -1],
      ])
        if (polygon.length) polygon = clip(polygon, axis, boundary, sign);
      for (let n = 1; n < polygon.length - 1; n++)
        for (const vertex of [polygon[0], polygon[n], polygon[n + 1]]) {
          const station = vertex.uv[0];
          if (!lifts.has(station))
            lifts.set(
              station,
              track.sample(station).up.clone().multiplyScalar(lift),
            );
          const point = vertex.point.clone().add(lifts.get(station));
          positions.push(point.x, point.y, point.z);
          // Keep the slab's smooth reflection across the clipped diagonals.
          normals.push(vertex.normal.x, vertex.normal.y, vertex.normal.z);
          coordinates.push(...vertex.uv);
        }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute(
    'roadCoord',
    new T.Float32BufferAttribute(coordinates, 2),
  );
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  geometry.computeBoundingSphere();
  return geometry;
}
