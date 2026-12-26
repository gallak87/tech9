import { wetCoat } from './wet-coat.js';
import { replaceShader } from '../../../renderer/shader-patch.js';
import { nacreTransmission } from '../environment/transmission.js';
// Metric finish on the flush ceramic/glazing panels. Fitted rim and seal relief
// affects shading only, leaving the actual running skin smooth across seams.
// A smooth top coat covers the ceramic PBR maps; fitted perimeter relief
// follows the existing panel dimensions in metres. Glazing stays distinct.
export function applyNacreSurfaceFinish(
  material,
  kind,
  time,
  { skyTexture, railMap, railX, length, aprons },
) {
  const ceramic = kind === 'ceramic';
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.uniforms ??= {};
    shader.uniforms.nacreTime = time;
    shader.uniforms.nacreAprons = { value: aprons };
    shader.uniforms.nacreRail = { value: railMap };
    shader.uniforms.nacreLength = { value: length };
    shader.uniforms.nacreRailX = { value: railX };
    if (skyTexture) shader.uniforms.nacreSky = { value: skyTexture };
    shader.vertexShader = replaceShader(
      `attribute float nacreLight;
      attribute vec4 nacrePanel;
      varying float pool;
      varying vec3 nacreUp;
      varying vec2 nacreMetric;
      varying vec4 vNacrePanel;
      varying vec3 nacreWorld;
      ${shader.vertexShader}`,
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vNacrePanel = nacrePanel;
      nacreWorld = position;
      pool = nacreLight;
      nacreUp = normal;
      nacreMetric = uv * vec2(9.,18.);`,
    );
    shader.fragmentShader = `
      varying vec4 vNacrePanel;
      varying vec3 nacreWorld;
      varying float pool;
      varying vec3 nacreUp;
      varying vec2 nacreMetric;
      uniform sampler2D nacreRail;
      uniform float nacreLength;
      uniform vec4 nacreAprons;
      uniform float nacreRailX;
      ${skyTexture ? '#define NACRE_SKY_MAP\nuniform sampler2D nacreSky;' : ''}
      uniform float nacreTime;
      ${nacreTransmission}
      vec3 nacreFinishNormal(vec3 surfaceNormal, vec3 surfacePosition, vec2 slope, float faceSign) {
        vec3 dx = dFdx(surfacePosition), dy = dFdy(surfacePosition);
        vec3 rx = cross(dy, surfaceNormal), ry = cross(surfaceNormal, dx);
        float det = dot(dx, rx) * faceSign;
        return normalize(max(abs(det), .0000001) * surfaceNormal
          - sign(det) * (slope.x * rx + slope.y * ry));
      }
      ${shader.fragmentShader}`;
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <color_fragment>',
      `#include <color_fragment>
      vec2 panelPoint = vec2(vNacrePanel.x, mod(vNacrePanel.y, vNacrePanel.w));
      vec2 panelEdges = min(panelPoint, vNacrePanel.zw - panelPoint);
      float panelEdge = max(0., min(panelEdges.x, panelEdges.y));
      // Measure the pixel on the unwrapped panel. Differentiating the
      // repeating join or the filtered bevel produces a zipper at grazing angles.
      vec2 panelDx = dFdx(vNacrePanel.xy), panelDy = dFdy(vNacrePanel.xy);
      vec2 widthXY = abs(panelDx)+abs(panelDy);
      float sideEdge = step(panelEdges.x,panelEdges.y);
      float edgePixel = max(mix(widthXY.y,widthXY.x,sideEdge), .001);
      float edgeFade = 1.-smoothstep(.08,.35,edgePixel);
      float panelRim = (1. - smoothstep(.018, .095 + .5*edgePixel, panelEdge))
                     * min(1.,.13/edgePixel);
      float registerLine = (1. - smoothstep(.004, .004 + edgePixel, abs(panelEdge - .19)))
                          * min(1.,.024/edgePixel);
      // Analytic slope of the rolled edge. Fade only the unresolved relief.
      vec2 edgeDirection = vec2(sideEdge,1.-sideEdge) * sign(.5*vNacrePanel.zw-panelPoint);
      float bevelT = smoothstep(0.,.09,panelEdge);
      vec2 rimSlope = vec2(dot(edgeDirection,panelDx),dot(edgeDirection,panelDy))
                    * (.55*bevelT*(1.-bevelT)*edgeFade);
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
        rimSlope, faceDirection);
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
      float footprint = length(widthXY);
      float pin = (1.-smoothstep(.05,.105+footprint,length(lock)))
          * (1.-smoothstep(.07,.46,footprint));
      float trim = 1.-smoothstep(.012,.048+edgePixel,abs(panelEdge-.11));
      float depthBlend = 1.-smoothstep(-20., 1., nacreWorld.y);
      vec2 sun = nacreTransmittedLight(nacreWorld,nacreTime);
      // Roll off the sun reflection before bloom, especially on the way out.
      float peak = max(max(outgoingLight.r, outgoingLight.g), outgoingLight.b);
      float hot = max(0.,peak-.45);
      outgoingLight *= (.45+hot/(1.+hot*1.7))/max(.45,peak);
      outgoingLight *= mix(vec3(1.),vec3(.38,.69,.87) * (.57+.76*sun.x), depthBlend);
      outgoingLight += depthBlend * (vec3(.043,.14,.18)*sun.x
                     + vec3(.15,.38,.47)*sun.y*(.08+.92*sun.x));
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
      ${wetCoat}
      // Let shafts catch the top of the laminate without whitening the deep
      // pressure ribs. Subtle attenuation leaves the chrome pins readable.
      float dappling = .36+.62*sun.x+1.48*sun.y;
      outgoingLight *= mix(vec3(1.), vec3(.51,.63,.71),depthBlend);
      outgoingLight += depthBlend * pool * vec3(.10,.29,.34)*dappling;
      ${
        kind === 'membrane'
          ? `
      // The return through thick glass intensifies at the beveled sides.
      float wall = max(0.,(nacreRailX-1.36)*11./14.5-abs(nacreMetric.x));
      float gasket = 1.-smoothstep(.12,.59+edgePixel,wall);
      float edgeScatter = exp(-.73*wall);
      float refracted = 1.-smoothstep(.038,.13+edgePixel,abs(wall-.69));
      vec3 band = vec3(.025,.285,.35)*(.49+pool+.36*sun.x);
      outgoingLight *= 1. - .6*gasket;
      outgoingLight += band*(edgeScatter*.54+refracted*.56);
      `
          : ''
      }
      // Recesses follow the joints in the pressure shell. The folded tips
      // echo the fins, with different transmitted colour on the inner lip.
      float railDist = nacreRailX - abs(nacreMetric.x);
      float pixel = clamp(widthXY.x,.025,.75);
      float door = railDist - 5.35;
      float scoop = panelEdges.y - .72 - max(door,0.)*.83;
      float joint = min(scoop, 2.92-abs(door));
      float aa = clamp(pixel+widthXY.y*.25,.025,.9);
      float porthole = smoothstep(-aa,aa,joint);
      float brass = 1.-smoothstep(.035,.075+aa,abs(joint+.08));
      float glass = smoothstep(1.1,2.7,door);
      float rim = smoothstep(.6,1.8,-door);
      float baffle = 1.-smoothstep(.14,.35+aa,abs(door+1.48));
      float slats = 1.-smoothstep(.12,.18+aa,abs(fract((panelPoint.y+.65*door)*.7)-.5));
      vec3 recess = outgoingLight*vec3(.13,.34,.41)
                  + vec3(.013,.082,.094)*(.42+.58*glass);
      recess *= 1.-.61*rim*slats*(1.-smoothstep(.15,.74,aa));
      recess += vec3(.064,.41,.52)*glass*(.17+.72*depthBlend+.24*sun.x)
              + vec3(.11,.56,.61)*baffle*(.56+.36*pool);
      outgoingLight = mix(outgoingLight, recess, porthole);
      outgoingLight += vec3(.69,.52,.31)*brass*(1.-smoothstep(.055,.34,aa))*.42;
      // Glancing reflections die out on the satin ceramic perimeter.
      float sill = 1.-smoothstep(1.97,2.24+pixel,railDist);
      outgoingLight = mix(outgoingLight, outgoingLight*.46+vec3(.25,.27,.24)*(.86-.64*depthBlend),sill);
      float seal = 1.-smoothstep(.065,.12+pixel,abs(railDist-8.79));
      outgoingLight += vec3(.28,.62,.64)*seal*(.62+.5*depthBlend);
      // The two sides of a flight have different shoulder inlays. A warm
      // broken launch edge faces blue ceramic on the far side of open water.
      vec2 apron = nacreMetric.y < nacreLength*.5 ? nacreAprons.xy : nacreAprons.zw;
      float lipDist = apron.x - nacreMetric.y;
      float catchDist = nacreMetric.y - apron.y;
      float approach = step(0.,lipDist)*(1.-smoothstep(95.,170.,lipDist));
      float apronBlue = step(0.,catchDist)*(1.-smoothstep(180.,355.,catchDist));
      float shoulder = 1.-smoothstep(4.8-pixel,4.8+pixel,railDist);
      float inset = 1.-smoothstep(.13,.22+pixel,abs(railDist-5.25));
      float running = 1.-smoothstep(.4,.55+pixel,abs(railDist-3.08));
      float blade = abs(fract((nacreMetric.y-.53*railDist)/9.)-.5)*9.;
      float pattern = 1.-smoothstep(1.65,2.+.2*widthXY.y,blade);
      vec3 lamp = vec3(1.22,.47,.10)*approach + vec3(.14,1.13,1.46)*apronBlue;
      outgoingLight = mix(outgoingLight, outgoingLight*vec3(.10,.38,.51)+vec3(.012,.044,.058), apronBlue*.80);
      outgoingLight *= 1.-(approach+apronBlue)*.68*shoulder;
      outgoingLight += lamp*(.38*inset+running*(.38+.52*pattern)+.35*(1.-smoothstep(1.2,5.,min(abs(lipDist),abs(catchDist)))));
      outgoingLight *= 1. - .61*panelRim;
      outgoingLight += vec3(.16,.245,.28)*trim*(1.-smoothstep(.05,.24,edgePixel));
      outgoingLight = mix(outgoingLight,vec3(.72,.55,.3),pin);
      #include <opaque_fragment>`,
    );
    if (material.isMeshPhysicalMaterial)
      shader.fragmentShader = replaceShader(
        shader.fragmentShader,
        '#include <clearcoat_normal_fragment_maps>',
        `#include <clearcoat_normal_fragment_maps>
        clearcoatNormal = nacreFinishNormal(clearcoatNormal, -vViewPosition, rimSlope, faceDirection);`,
      );
  };
  material.customProgramCacheKey = () =>
    `${key}-nacre-fitted-${kind}-v7-${Boolean(skyTexture)}`;
}

// The receiver face and splayed pier shoes sit in the deck's own shadow.
// Project the same moving light field onto their actual beveled faces.
export function applyTidalMetal(material, time) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.nacreTime = time;
    shader.vertexShader = replaceShader(
      'varying vec3 nacreWorld; varying vec3 fitting;\n' + shader.vertexShader,
      '#include <worldpos_vertex>',
      `#include <worldpos_vertex>
      fitting = position;
      vec4 pier = vec4(transformed,1.);
      #ifdef USE_INSTANCING
        pier = instanceMatrix*pier;
      #endif
      nacreWorld = (modelMatrix*pier).xyz;`,
    );
    shader.fragmentShader = replaceShader(
      'varying vec3 nacreWorld; varying vec3 fitting; uniform float nacreTime;\n' +
        nacreTransmission +
        shader.fragmentShader,
      '#include <opaque_fragment>',
      `vec2 waves = nacreTransmittedLight(nacreWorld,nacreTime);
      float wet = 1.-smoothstep(-16.,1.,nacreWorld.y);
      float bounce = .12+.17*waves.x+.72*waves.y;
      outgoingLight += diffuseColor.rgb*vec3(.34,.79,1.)*bounce*wet;
      #ifdef USE_INSTANCING
        // Light escaping the two recessed lens housings on the end face.
        float lens = length(max(vec2(abs(fitting.x)-3.,abs(fitting.y+2.15)-.3),0.));
        float sill = length(max(vec2(abs(abs(fitting.x)-8.25)-4.,abs(fitting.y+.35)),0.));
        outgoingLight += vec3(.017,.103,.11)*(exp(-2.*lens)+exp(-3.*sill));
      #endif
      #include <opaque_fragment>`,
    );
  };
}
