import { sampleSpill } from '../mechanics.js';
import * as THREE from 'three';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';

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
export function setHeatCoordinates(geometry, zones, halfWidth) {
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
      } else
        coords.setXYZW(i, along, x * zone.side - halfWidth, -halfWidth, index);
    });
  }
  geometry.setAttribute('heatCoord', coords);
}

// Paint directly into the same triangles as the fired tile. Neither a
// billboard nor a second strip can stay flush through the 360-degree climb.
export function fitEdgeMarkings(panels, halfWidth, takeoff) {
  for (const material of panels) {
    appendShaderPatch(material, '-ashgate-inlay-v1', (shader) => {
      shader.uniforms.kilnLayout = {
        value: new THREE.Vector2(halfWidth, takeoff),
      };
      shader.vertexShader = replaceShader(
        'attribute vec2 roadCoord; varying vec2 vKilnRoad;\n' +
          shader.vertexShader,
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vKilnRoad=roadCoord;',
      );
      shader.fragmentShader = replaceShader(
        'uniform vec2 kilnLayout; varying vec2 vKilnRoad;\n' +
          shader.fragmentShader,
        '#include <color_fragment>',
        `#include <color_fragment>
          float kerb = kilnLayout.x - abs(vKilnRoad.y);
          float untilLip = kilnLayout.y - vKilnRoad.x;
          float feather = clamp(fwidth(kerb)*.55,.012,.5);
          float seam = 1.-smoothstep(.14,.16+feather,abs(kerb-2.));
          float border = 1.-smoothstep(.13,.15+feather,abs(kerb-1.52));
          float shade = smoothstep(.1,2.8,kerb);
          diffuseColor.rgb *= (.60+.40*shade)*(1.-.69*seam);
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.96,.87,.64),border*.93);
          // Warm indirect light at the downhill lip of the two basins.
          float reservoir = 1.-smoothstep(620.,1040.,abs(vKilnRoad.x-2120.));
          float throat = 1.-smoothstep(490.,810.,abs(vKilnRoad.x-4450.));
          float bounce = max(reservoir*step(0.,vKilnRoad.y),throat);
          totalEmissiveRadiance += vec3(.23,.045,.004)*bounce*exp(-.22*kerb);
          diffuseColor.rgb *= mix(vec3(1.),vec3(.76,.71,.74),max(throat,reservoir));
          // Flank the clear launch lane with four pairs of forward chevrons.
          float phase = abs(mod(untilLip-9.-abs(kerb-5.6)*.82+12.,24.)-12.);
          float aa = min(1.5, max(.04,fwidth(untilLip)));
          float launch = (1.-smoothstep(1.45,1.45+aa,phase))
            *(1.-smoothstep(2.8,2.8+feather,abs(kerb-5.6)))
            *step(0.,untilLip)*step(untilLip,96.);
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.89,.50,.19),launch);
          totalEmissiveRadiance += vec3(.72,.23,.058)*launch;
        `,
      );
    });
  }
}
