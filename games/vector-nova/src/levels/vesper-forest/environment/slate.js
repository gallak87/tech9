import * as T from 'three';
import { replaceShader } from '../../../renderer/shader-patch.js';

// A shared bed of granite crosses from the terrain to outcrops of very
// different scales. Project a coarse pattern of strata, plus the original
// scan's finer relief in the local plane of each exposed face.
export function createRiverSlate(waterLevel) {
  const material = new T.MeshStandardMaterial({
    name: 'Vesper / river slate and lichen',
    vertexColors: true,
    roughness: 0.9,
  });
  material.customProgramCacheKey = () => 'vesper-river-slate';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.riverLevel = { value: waterLevel };
    const varying =
      'varying vec3 bedPosition, bedNormal; varying float bedGrowth;\n';
    shader.vertexShader =
      varying +
      'attribute float moss;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 bed = vec4(transformed, 1.);
         #ifdef USE_INSTANCING
           bed = instanceMatrix * bed;
         #endif
         bedPosition = (modelMatrix * bed).xyz;
         bedNormal = inverseTransformDirection(transformedNormal, viewMatrix);
         bedGrowth = moss;`,
      );
    shader.fragmentShader =
      varying +
      `
      uniform float riverLevel;
      vec3 slateAt(sampler2D rock, vec3 p, vec3 w) {
        return texture2D(rock, p.zy).rgb * w.x
             + texture2D(rock, p.xz).rgb * w.y
             + texture2D(rock, p.xy).rgb * w.z;
      }
      ` +
      shader.fragmentShader;
    function patch(anchor, code) {
      shader.fragmentShader = replaceShader(
        shader.fragmentShader,
        '#include <' + anchor + '>',
        code,
      );
    }
    patch('map_fragment', '');
    patch(
      'color_fragment',
      `
          #include <color_fragment>
          vec3 axis = normalize(bedNormal);
          vec3 face = normalize(cross(dFdx(bedPosition), dFdy(bedPosition)));
          vec3 w = axis * axis;
          w = w * abs(face) + .09 * face * face;
          w /= w.x + w.y + w.z;
          vec3 p = bedPosition;
          p.y += dot(p.xz, vec2(.18, -.13));
          vec3 uvRock = p / vec3(43.,28.,43.);
          vec3 seam = slateAt(map, uvRock, w);
          vec3 chip = slateAt(map, bedPosition / 11.7 + vec3(.54, .28, .14), w);
          // Use three directions for the shade field too. A single sun
          // projection stretches into stripes on banks parallel to the light.
          vec3 shade = slateAt(map, bedPosition / 118. + .29, w);
          float strata = dot(seam, vec3(.28, .56, .16));
          float grain = dot(chip, vec3(.28, .56, .16));
          float relief = .69 * strata + .31 * grain;
          float fissure = 1. - smoothstep(.041, .153, strata);
          float wet = 1. - smoothstep(.3, 7., bedPosition.y - riverLevel + 11.*(grain-.16));
          // Rain drains from convex faces into shaded grooves, leaving moss
          // around their edges and down the sides of the most sheltered beds.
          float lichen = 2. * seam.g - seam.r - seam.b;
          float colony = .31*axis.y + .13*face.y + .51*bedGrowth
              + 3.4*lichen + 1.18*grain + .34*strata - .19*fissure - .62*wet;
          float velvet = smoothstep(.78, 1.08, colony);
          float sun = smoothstep(.085,.32,shade.g + .27*(strata-.2));
          vec3 growth = mix(vec3(.071,.174,.089),vec3(.44,.67,.138),
                           smoothstep(.12,.34, .64*grain+.36*shade.g));
          vec3 stone = mix(vec3(.52,.67,.84),vec3(1.19,1.04,.88),smoothstep(.1,.27,strata));
          vec3 color = mix(stone, growth * 2.14, velvet);
          float value = clamp(.21 + 4.33*relief - .26*fissure,.14,1.78);
          diffuseColor.rgb *= color * value * (1.-.5*wet);
          diffuseColor.rgb *= mix(vec3(.48,.59,.68),vec3(1.17,1.09,.92),sun);`,
    );
    patch(
      'roughnessmap_fragment',
      `
          float roughnessFactor = mix(.78 - .39*wet,.95,velvet);`,
    );
    patch(
      'normal_fragment_maps',
      `
          // Blend slopes in world space so the normal follows a boulder
          // through a sharp corner without a tangent seam.
          vec2 nx = texture2D(normalMap,uvRock.zy).rg*2.-1.;
          vec2 ny = texture2D(normalMap,uvRock.xz).rg*2.-1.;
          vec2 nz = texture2D(normalMap,uvRock.xy).rg*2.-1.;
          vec3 slope = vec3(0., nx.yx)*w.x + vec3(ny.x,0.,ny.y)*w.y + vec3(nz,0.)*w.z;
          vec3 plane = mix(axis, face, .29);
          slope -= plane * dot(slope,plane);
          normal = normalize(mat3(viewMatrix) * (plane + (.91-.47*velvet)*slope));
          vec3 dx = -dFdx(vViewPosition), dy = -dFdy(vViewPosition);
          float area = max(length(cross(dx,dy)),.000001);
          float layer = relief * .42 + .089*velvet - .14*fissure;
          vec3 grad = (dFdx(layer) * cross(dy, normal)
                     + dFdy(layer) * cross(normal, dx)) / area;
          normal = normalize(normal - grad / (1. + 1.8*length(grad)));`,
    );
  };
  return material;
}
