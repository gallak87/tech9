import { replaceShader } from '../../../renderer/shader-patch.js';
import { nacreTransmission } from '../environment/transmission.js';
// Metric finish on the flush ceramic/glazing panels. Fitted rim and seal relief
// affects shading only, leaving the actual running skin smooth across seams.
// A smooth top coat covers the ceramic PBR maps; fitted perimeter relief
// follows the existing panel dimensions in metres. Glazing stays distinct.
export function applyNacreSurfaceFinish(material, kind, time) {
  const ceramic = kind === 'ceramic';
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.uniforms ??= {};
    shader.uniforms.nacreTime = time;
    shader.vertexShader = replaceShader(
      `attribute vec4 nacrePanel; varying vec4 vNacrePanel; varying vec3 nacreWorld;\n${shader.vertexShader}`,
      '#include <begin_vertex>',
      '#include <begin_vertex>\n vNacrePanel = nacrePanel; nacreWorld = position;',
    );
    shader.fragmentShader = `
      varying vec4 vNacrePanel;
      varying vec3 nacreWorld;
      uniform float nacreTime;
      ${nacreTransmission}
      vec3 nacreFinishNormal(vec3 surfaceNormal, vec3 surfacePosition, float height, float faceSign) {
        vec3 dx = dFdx(surfacePosition), dy = dFdy(surfacePosition);
        vec3 rx = cross(dy, surfaceNormal), ry = cross(surfaceNormal, dx);
        float det = dot(dx, rx) * faceSign;
        return normalize(max(abs(det), .0000001) * surfaceNormal
          - sign(det) * (dFdx(height) * rx + dFdy(height) * ry));
      }
      ${shader.fragmentShader}`;
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <color_fragment>',
      `#include <color_fragment>
      vec2 panelPoint = vec2(vNacrePanel.x, mod(vNacrePanel.y, vNacrePanel.w));
      vec2 panelEdges = min(panelPoint, vNacrePanel.zw - panelPoint);
      float panelEdge = max(0., min(panelEdges.x, panelEdges.y));
      float edgePixel = max(fwidth(panelEdge), .001);
      float panelRim = 1. - smoothstep(.018, .095 + edgePixel, panelEdge);
      float registerLine = 1. - smoothstep(.004, .004 + edgePixel, abs(panelEdge - .19));
      // Local rim relief stays separate from the ceramic PBR normal map.
      // Evaluate continuously per fragment, never at triangle vertices.
      float rimHeight = .012 * smoothstep(0., .07 + edgePixel, panelEdge);
      diffuseColor.rgb *= (1. - ${ceramic ? '.32' : '.24'} * panelRim - ${ceramic ? '.18' : '.14'} * registerLine);`,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, ${ceramic ? '.38' : '.27'}, panelRim);`,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      normal = nacreFinishNormal(normal, -vViewPosition,
        rimHeight, faceDirection);
      ${
        ceramic
          ? ''
          : `
      // Clear centres retain visible under-ribs; compression seals stay denser.
      float grazing = pow(1. - clamp(abs(dot(normal, normalize(vViewPosition))), 0., 1.), 3.);
      diffuseColor.a = mix(diffuseColor.a * .72, .90,
        clamp(panelRim * .88 + grazing * .58, 0., 1.));`
      }`,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <opaque_fragment>',
      `// Wet edge seals and recessed pairs of metallic lock pins.
      vec2 lock = panelEdges - vec2(.32,.44);
      float footprint = length(fwidth(panelPoint));
      float pin = (1.-smoothstep(.05,.105+footprint,length(lock)))
          * (1.-smoothstep(.07,.46,footprint));
      float trim = 1.-smoothstep(.012,.048+edgePixel,abs(panelEdge-.11));
      float depthBlend = 1.-smoothstep(-20., 1., nacreWorld.y);
      vec2 sun = nacreTransmittedLight(nacreWorld,nacreTime);
      // Roll off the sun reflection before bloom, especially on the way out.
      float peak = max(max(outgoingLight.r, outgoingLight.g), outgoingLight.b);
      float hot = max(0.,peak-.45);
      outgoingLight *= (.45+hot/(1.+hot*1.7))/max(.45,peak);
      outgoingLight *= mix(vec3(1.),vec3(.47,.78,.91) * (.8+.46*sun.x), depthBlend);
      outgoingLight += depthBlend * (vec3(.044,.12,.18)*sun.x
                     + vec3(.15,.24,.27)*sun.y*(.08+.92*sun.x));
      ${
        ceramic
          ? ''
          : `
      // Blue transmission through the thick edge of the laminate, with
      // highlights where the stainless seals meet the pressure window.
      float bevel=exp(-panelEdges.x*1.55);
      outgoingLight+=vec3(.014,.058,.087)*(.37+.63*depthBlend)
                     +vec3(.024,.16,.21)*(bevel+grazing*.42);
      `
      }
      outgoingLight *= 1. - .42*panelRim;
      outgoingLight += vec3(.16,.245,.28)*trim*(1.-smoothstep(.05,.24,edgePixel));
      outgoingLight = mix(outgoingLight,vec3(.72,.55,.3),pin);
      #include <opaque_fragment>`,
    );
    if (material.isMeshPhysicalMaterial)
      shader.fragmentShader = replaceShader(
        shader.fragmentShader,
        '#include <clearcoat_normal_fragment_maps>',
        `#include <clearcoat_normal_fragment_maps>
        clearcoatNormal = nacreFinishNormal(clearcoatNormal, -vViewPosition, rimHeight, faceDirection);`,
      );
  };
  material.customProgramCacheKey = () => `${key}-nacre-fitted-${kind}-v4`;
}
