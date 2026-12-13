import { sampleSpill } from '../mechanics.js';
import * as THREE from 'three';

// Texture coordinates only: the road's contact positions, shared stations and
// roadCoord stay untouched. Swept faces use their measured cross-section width;
// formed boxes use local face projection, so long kiln shelves are not stretched.
export function setCeramicCoordinates(geometry, panel = false) {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const original = geometry.getAttribute('uv');
  const route = geometry.getAttribute('roadCoord');
  if (panel) geometry.setAttribute('ceramicPanel', original.clone());
  const coordinates = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    if (route) {
      const first = i - (i % 2);
      const width = Math.hypot(
        position.getX(first + 1) - position.getX(first),
        position.getY(first + 1) - position.getY(first),
        position.getZ(first + 1) - position.getZ(first),
      );
      coordinates[i * 2] = original.getX(i) * width;
      coordinates[i * 2 + 1] = route.getX(i);
    } else {
      const nx = Math.abs(normal.getX(i)),
        ny = Math.abs(normal.getY(i)),
        nz = Math.abs(normal.getZ(i));
      coordinates[i * 2] =
        nx > ny && nx > nz ? position.getZ(i) : position.getX(i);
      coordinates[i * 2 + 1] =
        ny >= nx && ny >= nz ? position.getZ(i) : position.getY(i);
    }
  }
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(coordinates, 2));
}

// Signed distance to the nearest source in deck metres. Interpolate the
// signed bend before taking abs() so the spill remains smooth across panels.
// Timed sources extend from outside the rail, with their moving inner edge
// driven by the very same clock and boundary as the cue geometry.
export function setHeatCoordinates(geometry, zones) {
  const route = geometry.attributes.roadCoord;
  const coords = new THREE.BufferAttribute(
    new Float32Array(route.count * 4),
    4,
  );
  for (let i = 0; i < route.count; i++) {
    const s = route.getX(i),
      x = route.getY(i);
    let nearest = Infinity;
    zones.forEach((zone, index) => {
      const along = Math.max(zone.start - s, s - zone.end);
      if (along >= nearest) return;
      nearest = along;
      if (zone.kind === 'spill') {
        const { center, halfWidth } = sampleSpill(zone, s);
        coords.setXYZW(i, along, x - center, -halfWidth, index);
      } else coords.setXYZW(i, along, x * zone.side - 15, -15, index);
    });
  }
  geometry.setAttribute('heatCoord', coords);
}
