import { nacreTransmission } from './transmission.js';
import { replaceShader } from '../../../renderer/shader-patch.js';
import * as T from 'three';

const mineralShader = `uniform sampler2D nacreMineralColor;
uniform sampler2D nacreMineralNormal;
// A derivative frame reorients each projected OpenGL normal to the actual
// world-space face, including mirrored UV axes. A flat input returns that face.
vec3 nacreMineralFrame(vec3 face,vec3 dx,vec3 dy,vec2 uvDx,vec2 uvDy,vec3 mapped) {
  vec3 acrossY=cross(dy,face),acrossX=cross(face,dx);
  vec3 tangent=acrossY*uvDx.x+acrossX*uvDy.x;
  vec3 bitangent=acrossY*uvDx.y+acrossX*uvDy.y;
  float normalization=inversesqrt(max(.0000000001,max(dot(tangent,tangent),dot(bitangent,bitangent))));
  return normalize((tangent*mapped.x+bitangent*mapped.y)*normalization+face*mapped.z);
}
`;
const mineralColor = `        vec3 mineralDx=dFdx(nacreWorld),mineralDy=dFdy(nacreWorld);
        vec3 area=cross(mineralDx,mineralDy);
        vec3 mineralFace=dot(area,area)>1.e-20 ? normalize(area) : vec3(0.,1.,0.);
        vec3 mineralWeights=pow(abs(mineralFace),vec3(4.));
        mineralWeights/=max(.0001,mineralWeights.x+mineralWeights.y+mineralWeights.z);
        // One tile every16m: photographed fracture and fine grain stay below
        // the authored joints. Luminance keeps the rain-wet slate identity.
        vec2 mineralUVX=nacreWorld.zy/16.;
        vec2 mineralUVY=nacreWorld.xz/16.;
        vec2 mineralUVZ=nacreWorld.xy/16.;
        vec2 mineralUx=dFdx(mineralUVX),mineralVx=dFdy(mineralUVX);
        vec2 mineralUy=dFdx(mineralUVY),mineralVy=dFdy(mineralUVY);
        vec2 mineralUz=dFdx(mineralUVZ),mineralVz=dFdy(mineralUVZ);
        vec3 mineralColor=textureGrad(nacreMineralColor,mineralUVX,mineralUx,mineralVx).rgb*mineralWeights.x
          +textureGrad(nacreMineralColor,mineralUVY,mineralUy,mineralVy).rgb*mineralWeights.y
          +textureGrad(nacreMineralColor,mineralUVZ,mineralUz,mineralVz).rgb*mineralWeights.z;
        float mineralLuma=dot(mineralColor,vec3(.2126,.7152,.0722));
        float mineralVisibility=1.-smoothstep(.035,.18,footprint/16.);
        float mineralTone=clamp(.19+mineralLuma*4.15,.40,1.66);
        diffuseColor.rgb*=mix(1.,mineralTone,.75*mineralVisibility);
        vec3 mineralNX=mix(vec3(0.,0.,1.),textureGrad(nacreMineralNormal,mineralUVX,mineralUx,mineralVx).rgb*2.-1.,.52*mineralVisibility);
        vec3 mineralNY=mix(vec3(0.,0.,1.),textureGrad(nacreMineralNormal,mineralUVY,mineralUy,mineralVy).rgb*2.-1.,.52*mineralVisibility);
        vec3 mineralNZ=mix(vec3(0.,0.,1.),textureGrad(nacreMineralNormal,mineralUVZ,mineralUz,mineralVz).rgb*2.-1.,.52*mineralVisibility);
`;
const mineralNormal = `        mineralFace*=faceDirection;
        vec3 smoothFace=normalize(vec3(vec4(normal,0.)*viewMatrix));
        mineralFace=normalize(mix(smoothFace, mineralFace, .31));
        vec3 mineralWorldNormal=nacreMineralFrame(mineralFace,mineralDx,mineralDy,mineralUx,mineralVx,mineralNX)*mineralWeights.x
          +nacreMineralFrame(mineralFace,mineralDx,mineralDy,mineralUy,mineralVy,mineralNY)*mineralWeights.y
          +nacreMineralFrame(mineralFace,mineralDx,mineralDy,mineralUz,mineralVz,mineralNZ)*mineralWeights.z;
        normal=nacreReliefNormal(normalize(mat3(viewMatrix)*normalize(mineralWorldNormal)),-vViewPosition,rockRelief,faceDirection);
`;

const organicNoise = `
  float nacreHash(vec3 p) {
    p=fract(p*.1031);p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
  }
  float nacreNoise(vec3 p) {
    vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(mix(nacreHash(i),nacreHash(i+vec3(1,0,0)),f.x),mix(nacreHash(i+vec3(0,1,0)),nacreHash(i+vec3(1,1,0)),f.x),f.y),mix(mix(nacreHash(i+vec3(0,0,1)),nacreHash(i+vec3(1,0,1)),f.x),mix(nacreHash(i+vec3(0,1,1)),nacreHash(i+vec3(1,1,1)),f.x),f.y),f.z);
  }
  vec3 nacreReliefNormal(vec3 surfaceNormal, vec3 surfacePosition, float height, float faceSign) {
    vec3 dx=dFdx(surfacePosition),dy=dFdy(surfacePosition);
    vec3 rx=cross(dy,surfaceNormal),ry=cross(surfaceNormal,dx);
    float det=dot(dx,rx)*faceSign;
    return normalize(max(abs(det),.0000001)*surfaceNormal
      -sign(det)*(dFdx(height)*rx+dFdy(height)*ry));
  }
`;

export function createNacreMaterials(
  timeUniform,
  waterY,
  { mineralSurface = null, caldera = false } = {},
) {
  function surface(name, options) {
    const fan = name === 'thin living sea fans';
    const rock = name === 'stratified basalt';
    const silt = name === 'pale deepwater silt';
    const calcareous = name === 'folded porous reef coral';
    const marineShell =
      name === 'observatory nacre shell' || name === 'marine titanium';
    const material = new T.MeshStandardMaterial({
      roughness: 0.8,
      ...options,
      name: 'Nacre / ' + name,
    });
    if (calcareous)
      material.defines = { ...material.defines, NACRE_CALCAREOUS_SKIN: 1 };
    if (rock) mineralSurface?.register(material);
    material.onBeforeCompile = (shader) => {
      const mineral = Boolean(
        rock && mineralSurface?.color && mineralSurface?.normal,
      );
      if (mineral) {
        shader.uniforms.nacreMineralColor = { value: mineralSurface.color };
        shader.uniforms.nacreMineralNormal = { value: mineralSurface.normal };
      }
      shader.uniforms.nacreTime = timeUniform;
      shader.uniforms.nacreWaterY = { value: waterY };
      shader.vertexShader = 'varying vec3 nacreWorld;\n' + shader.vertexShader;
      if (fan) {
        shader.vertexShader =
          'varying vec2 nacreFrond;\n' +
          replaceShader(
            shader.vertexShader,
            '#include <begin_vertex>',
            '#include <begin_vertex>\n nacreFrond=uv;',
          );
        shader.fragmentShader =
          'varying vec2 nacreFrond;\n' + shader.fragmentShader;
        shader.fragmentShader = replaceShader(
          shader.fragmentShader,
          '#include <color_fragment>',
          `#include <color_fragment>
          // A central spine and staggered ribs with fine, anastomosing
          // cross-branches. Negative coordinates reserve solid holdfasts.
          float t=nacreFrond.y;
          float u=nacreFrond.x;
          float r=abs(u);
          float rib=t*10.-r*(1.7+.44*r)+.16*sin(t*23.+u*5.)+.29*u;
          float lace=u*3.2-t*4.+.26*sin(t*47.+u*2.);
          float spine=.31-.235*t-r;
          float branch=.173-.086*r+.03*sin(rib*2.3)-abs(fract(rib)-.5);
          float web=.062-abs(fract(lace)-.5);
          float sideBranch=max(branch,min(web,.81-r));
          float bud=min(.96-r+.11*sin(rib*3.3),1.-t-.12*r);
          float mesh=max(spine,min(sideBranch,min(t-.11-.23*r,bud)));
          float blur=min(.28,fwidth(rib)*.36);
          if(t>=0.){
            if(mesh < -blur*.22) discard;
            float core=smoothstep(-.06-blur,.11+blur,mesh);
            diffuseColor.rgb*=mix(vec3(.32,.19,.14),vec3(1.48,1.46,1.26),core);
          }`,
        );
      }
      if (calcareous) {
        shader.vertexShader =
          'varying float nacreTissueTone;\n' + shader.vertexShader;
        shader.vertexShader = replaceShader(
          shader.vertexShader,
          '#include <begin_vertex>',
          `#include <begin_vertex>
          nacreTissueTone=1.;
          #ifdef USE_COLOR
            nacreTissueTone=color.g;
          #endif`,
        );
      }
      shader.vertexShader = replaceShader(
        shader.vertexShader,
        '#include <worldpos_vertex>',
        `
        #include <worldpos_vertex>
        vec4 nacrePosition=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          nacrePosition=instanceMatrix*nacrePosition;
        #endif
        nacreWorld=(modelMatrix*nacrePosition).xyz;
      `,
      );
      shader.fragmentShader =
        'varying vec3 nacreWorld; uniform float nacreTime; uniform float nacreWaterY;\n' +
        organicNoise +
        nacreTransmission +
        (mineral ? mineralShader : '') +
        (calcareous ? 'varying float nacreTissueTone;\n' : '') +
        shader.fragmentShader;
      if (silt) {
        shader.vertexShader =
          'attribute float seabedLight; varying float vSeabedLight;\n' +
          replaceShader(
            shader.vertexShader,
            '#include <begin_vertex>',
            '#include <begin_vertex>\n vSeabedLight=seabedLight;',
          );
        shader.fragmentShader =
          'varying float vSeabedLight;\n' + shader.fragmentShader;
      }
      if (rock) {
        shader.fragmentShader = replaceShader(
          shader.fragmentShader,
          '#include <color_fragment>',
          `
        #include <color_fragment>
        float broad=nacreNoise(nacreWorld*vec3(.055,.10,.055));
        float mineral=nacreNoise(nacreWorld*.19+vec3(broad*2.,0.,broad));
        float footprint=length(fwidth(nacreWorld));
        float mineralFade=1.-smoothstep(1.5,7.,footprint);
        // A broad, broken splash zone gives the rock an actual ocean contact.
        // It stays at the mean sea level rather than flickering with each swell.
        float shoreVariation=nacreNoise(vec3(nacreWorld.x*.027,0.,nacreWorld.z*.027));
        float shoreHeight=nacreWorld.y-nacreWaterY+(shoreVariation-.5)*12.;
        float splashWet=1.-smoothstep(-2.,15.,shoreHeight);
        float deepWater=1.-smoothstep(-32.,-6.,shoreHeight);
        float saltDeposit=smoothstep(7.,13.,shoreHeight)
          *(1.-smoothstep(20.,29.,shoreHeight))*smoothstep(.58,.8,mineral);
        diffuseColor.rgb*=.66+broad*.34;
        diffuseColor.rgb+=vec3(.012,.018,.016)*smoothstep(.48,.78,mineral)*mineralFade;
        diffuseColor.rgb*=mix(1.,.53,splashWet);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.24,.28,.25),saltDeposit*.13);
        // Broken drain paths stain the rain-facing surface. Laminae appear
        // only in pockets of exposed rock, disappearing at small footprints.
        vec3 fault = nacreWorld*vec3(.18,.036,.18);
        float runnel = nacreNoise(fault+vec3(.21,broad,.16)*mineral);
        float layer = dot(nacreWorld,vec3(.028,.082,-.026)) + .87*broad + .46*mineral;
        float seam = abs(fract(layer+.5)-.5);
        float bedding = (1.-smoothstep(.015,.16,seam))*smoothstep(.42,.76,runnel);
        float crust = smoothstep(.51,.81,runnel*.67+mineral*.33);
        float stain = (.62+.63*runnel+.24*mineral) * (1.-.31*bedding);
        diffuseColor.rgb*=mix(1.,stain,mineralFade);
        diffuseColor.rgb+=vec3(.041,.038,.027)*crust*(1.-.74*splashWet)*mineralFade;
        float rockRelief=((mineral-.5)*.14-.043*bedding+.13*runnel)*(1.-smoothstep(.26,1.3,footprint));
        ${
          caldera
            ? `
        // Long wet fissures follow the strike of the columns. Pale salt
        // clings to the broken western lips just above the wash.
        float cleavage = dot(nacreWorld.xz,vec2(.058,.028)) - nacreWorld.y*.012
                       + broad*.49 + runnel*.12 + .09*mineral;
        float split = abs(fract(cleavage+.5)-.5);
        float crack = 1.-smoothstep(.006,.055+min(.13,fwidth(cleavage)),split);
        float exposed = (1.-deepWater) * mineralFade;
        diffuseColor.rgb *= 1. - exposed * (crack*.60 + bedding*.24 + splashWet*.14);
        diffuseColor.rgb += vec3(.09,.098,.089)*exposed*(.51*crust + .72*saltDeposit)
                          * smoothstep(.04,.34,split);
        rockRelief -= .11*crack*exposed;
        `
            : ''
        }
        ${mineral ? mineralColor : ''}
      `,
        );
        shader.fragmentShader = replaceShader(
          shader.fragmentShader,
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
        // Rain gives exposed stone a satin response; fresh splash is smoother.
        // Deep reef stone retains a broad response under the underwater light.
        roughnessFactor=mix(.72+.14*mineral,.31+.11*mineral,splashWet);
        roughnessFactor=mix(roughnessFactor,.54,deepWater);
        roughnessFactor=mix(roughnessFactor,.87,saltDeposit*.35);`,
        );
        shader.fragmentShader = replaceShader(
          shader.fragmentShader,
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
        ${mineral ? mineralNormal : 'normal=nacreReliefNormal(normal,-vViewPosition,rockRelief,faceDirection);'}`,
        );
      }
      if (calcareous) {
        shader.fragmentShader = replaceShader(
          shader.fragmentShader,
          '#include <color_fragment>',
          `#include <color_fragment>
        // The un-tinted geometry channel follows actual deep pores and thick
        // mouth rims; pigment noise never decides where those structures are.
        float reefCavity=1.-smoothstep(.56,.76,nacreTissueTone);
        float reefRim=smoothstep(.86,.98,nacreTissueTone);
        float reefDamp=smoothstep(.68,.84,nacreTissueTone)*(1.-reefRim);
        float reefFootprint=length(fwidth(nacreWorld));
        float reefDetail=1.-smoothstep(.45,1.6,reefFootprint*.92);
        float reefPatch=nacreNoise(nacreWorld*.055);
        float reefGrain=nacreNoise(nacreWorld*.92+vec3(reefPatch*1.7,2.,reefPatch));
        vec3 reefPigment=mix(vec3(.93,1.02,.96),vec3(1.04,.96,.88),reefPatch);
        diffuseColor.rgb*=reefPigment*(1.-reefCavity*.16);
        diffuseColor.rgb*=mix(vec3(1.),vec3(1.12,1.10,.98),reefRim*.7);
        float reefPores=smoothstep(.66,.81,reefGrain)*reefDetail*(1.-reefRim*.8);
        diffuseColor.rgb*=1.-reefPores*.055;
        float reefRelief=(reefGrain-.5)*mix(.035,.014,reefCavity)*reefDetail*(1.-reefRim*.78);
`,
        );
        shader.fragmentShader = replaceShader(
          shader.fragmentShader,
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
        // Porous recesses scatter broadly, raised calcareous mouths stay
        // chalky, and the exposed living skin holds a restrained damp response.
        roughnessFactor=mix(.86,.69,reefDamp);
        roughnessFactor=mix(roughnessFactor,.96,reefCavity);
        roughnessFactor=mix(roughnessFactor,.88,reefRim);
        roughnessFactor=clamp(roughnessFactor+(reefGrain-.5)*.06*reefDetail,.64,.98);
`,
        );
        shader.fragmentShader = replaceShader(
          shader.fragmentShader,
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          normal=nacreReliefNormal(normal,-vViewPosition,reefRelief,faceDirection);`,
        );
      }
      if (marineShell) {
        shader.fragmentShader = replaceShader(
          shader.fragmentShader,
          '#include <color_fragment>',
          `#include <color_fragment>
        // Thin rain/spray film preserves the clean pearl and titanium finishes.
        float shellVariation=nacreNoise(nacreWorld*vec3(.065,.12,.065));
        float shellSplash=1.-smoothstep(2.,17.,nacreWorld.y-nacreWaterY+(shellVariation-.5)*6.);
        float tideMark=1.-smoothstep(.7,3.8,abs(nacreWorld.y-nacreWaterY-7.+shellVariation*4.));
        diffuseColor.rgb*=mix(.97,.61+.21*shellVariation,shellSplash);
        diffuseColor.rgb*=1.-.28*tideMark;`,
        );
        shader.fragmentShader = replaceShader(
          shader.fragmentShader,
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+(shellVariation-.5)*.045-shellSplash*.055,.2,.42);`,
        );
      }
      shader.fragmentShader = replaceShader(
        shader.fragmentShader,
        '#include <opaque_fragment>',
        `
        float submerged=1.-smoothstep(nacreWaterY-8.,nacreWaterY+1.,nacreWorld.y);
        vec3 drift=nacreWorld*.134+vec3(nacreTime*.051,0.,-nacreTime*.035);
        float mineralVariation=nacreNoise(drift);
        vec2 sun=nacreTransmittedLight(nacreWorld,nacreTime);
        sun *= .46+mineralVariation*.97;
        float incidence=max(0.,dot(normal,mat3(viewMatrix)*vec3(.35,.9,-.24)));
        vec3 lift=vec3(.024,.146,.19)*sun.x+vec3(.19,.52,.63)*sun.y;
        outgoingLight *= mix(vec3(1.),vec3(.46,.79,1.06)*(.74+.7*sun.x),submerged);
        outgoingLight += lift*(.055+.945*incidence)*submerged;
        ${
          silt
            ? `
        // Silt is scoured into short bars around the foot of the cliff.
        float shoal = nacreNoise(nacreWorld*vec3(.085,.02,.16));
        float grains = nacreNoise(nacreWorld*.84);
        ${
          caldera
            ? `
        float bar = nacreNoise(nacreWorld*vec3(.014,.01,.03));
        float ripples = sin(dot(nacreWorld.xz,vec2(.64,.93))+9.*shoal+grains+19.*bar);
        float bed = smoothstep(.28,.82,shoal*.67 + grains*.33);
        float exposed = smoothstep(.03,1.,vSeabedLight+bed*.32);
        outgoingLight *= (.055+.66*exposed)*(.34+.51*bed+.39*bar+.043*ripples);
        `
            : `
        float ripples = sin(dot(nacreWorld.xz,vec2(.84,1.68))+12.*shoal+grains);
        float bed = smoothstep(.28,.82,shoal*.67 + grains*.33);
        float exposed = smoothstep(.03,1.,vSeabedLight+bed*.32);
        outgoingLight *= (.18+.72*exposed)*(.61+.47*bed+.094*ripples);
        `
        }
        `
            : ''
        }
        ${
          rock
            ? `
        // Rust-red sponges cling to broken, sun-facing ledges in pockets.
        float sponge=nacreNoise(nacreWorld*1.18+mineral*2.);
        float pocket=smoothstep(.57,.87,.36*broad+.42*mineral+.22*sponge);
        float lip=smoothstep(.34,.75,incidence);
        vec3 tissue=mix(vec3(.21,.038,.018),vec3(.95,.49,.135),sponge*sponge);
        outgoingLight+=tissue*pocket*lip*mineralFade*deepWater*(.54+sun.x);
        `
            : ''
        }
        ${
          fan
            ? `
        // A little backscatter through the translucent tips keeps their
        // pigment legible on the shadow side of the banks.
        outgoingLight += diffuseColor.rgb*(.66 + .83*sun.x)*submerged;
        `
            : ''
        }
        #include <opaque_fragment>
      `,
      );
    };
    material.customProgramCacheKey = () =>
      'nacre-organic-wet-v8-' +
      caldera +
      '-' +
      name +
      '-' +
      Boolean(rock && mineralSurface?.color && mineralSurface?.normal);
    return material;
  }
  return {
    basalt: surface('stratified basalt', {
      color: '#879396',
      roughness: 0.96,
      vertexColors: true,
    }),
    sediment: surface('pale deepwater silt', {
      color: '#6c8b87',
      roughness: 1,
    }),
    reefCoral: surface('folded porous reef coral', {
      color: '#b8c5a7',
      vertexColors: true,
      roughness: 0.88,
      emissive: '#20372f',
      emissiveIntensity: 0.045,
    }),
    ribbon: surface('violet photosynthetic ribbons', {
      color: '#7d6592',
      emissive: '#432260',
      emissiveIntensity: 0.38,
      roughness: 0.52,
      side: T.DoubleSide,
    }),
    warmCoral: surface('amber organ coral', {
      color: '#b39767',
      emissive: '#b35e2d',
      emissiveIntensity: 0.4,
      roughness: 0.65,
    }),
    fan: surface('thin living sea fans', {
      color: '#fff3e7',
      roughness: 0.88,
      side: T.DoubleSide,
      vertexColors: true,
      emissive: '#36211c',
      emissiveIntensity: 0.2,
    }),
    kelp: surface('blue-green reef fronds', {
      color: '#43645d',
      roughness: 0.87,
      side: T.DoubleSide,
    }),
    pearl: surface('observatory nacre shell', {
      color: '#d6dad3',
      roughness: 0.34,
      metalness: 0.06,
    }),
    alloy: surface('marine titanium', {
      color: '#587e87',
      metalness: 0.68,
      roughness: 0.34,
    }),
    glass: surface('deep glazed pressure lens', {
      color: caldera ? '#23677b' : '#15444d',
      emissive: caldera ? '#07202e' : '#000000',
      metalness: 0.48,
      roughness: 0.16,
    }),
    glow: surface('reef bioluminescence', {
      color: '#b4d8c4',
      emissive: '#369c8d',
      emissiveIntensity: 0.65,
      roughness: 0.55,
    }),
    amber: surface('tidal instrument light', {
      color: '#e6c59b',
      emissive: '#bd7335',
      emissiveIntensity: caldera ? 1.5 : 0.55,
      roughness: 0.4,
    }),
  };
}
