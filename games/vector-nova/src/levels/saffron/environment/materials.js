import { replaceShader } from '../../../renderer/shader-patch.js';
import * as T from 'three';
import {
  configureSurfaceTexture,
  createSurfaceTextureLoader,
} from '../../../assets/surface-texture.js';
import { assetURL } from '../../../assets/url.js';

export const SAFFRON_WEATHERING_SIZE = 64;
export const SAFFRON_WEATHERING_URL = assetURL(
  'assets/levels/saffron/weathering-noise-v1.r8',
);
export const SAFFRON_MINERAL_URL = assetURL(
  'assets/levels/shatterline/limestone-v1.png',
);

function createMineralSurface(resources, shape, loadSurface) {
  const surface = { texture: null, ready: Promise.resolve(false) };
  if (shape || (!loadSurface && typeof document === 'undefined'))
    return surface;
  const loadTexture = createSurfaceTextureLoader({ loadTexture: loadSurface });
  surface.ready = Promise.resolve()
    .then(() => loadTexture(SAFFRON_MINERAL_URL))
    .then((texture) => {
      let released = false;
      texture.addEventListener('dispose', () => {
        released = true;
      });
      // The owner disposes late arrivals immediately; never attach those to a
      // material after a cancelled or failed environment has unwound.
      resources.texture(texture);
      if (released) return false;
      texture.name = 'Saffron / shared mineral surface from Shatterline';
      configureSurfaceTexture(texture);
      surface.texture = texture;
      return true;
    })
    .catch((cause) => {
      throw new Error('Saffron mineral surface could not load', { cause });
    });
  return surface;
}

function createBakedNoise(resources, shape, loadNoise) {
  if (shape) return { texture: null, ready: Promise.resolve(false) };
  const texture = resources.texture(
    new T.Data3DTexture(
      new Uint8Array(SAFFRON_WEATHERING_SIZE ** 3).fill(128),
      SAFFRON_WEATHERING_SIZE,
      SAFFRON_WEATHERING_SIZE,
      SAFFRON_WEATHERING_SIZE,
    ),
  );
  texture.name = 'Saffron / shared baked weathering noise';
  texture.format = T.RedFormat;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = T.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  let disposed = false;
  texture.addEventListener('dispose', () => {
    disposed = true;
  });
  const canLoad = loadNoise || typeof document !== 'undefined';
  const ready = canLoad
    ? Promise.resolve()
        .then(() => {
          const loader = new T.FileLoader().setResponseType('arraybuffer');
          return (loadNoise ?? ((url) => loader.loadAsync(url)))(
            SAFFRON_WEATHERING_URL,
          );
        })
        .then((bytes) => {
          const data =
            bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
          if (data.byteLength !== SAFFRON_WEATHERING_SIZE ** 3)
            throw new Error('Invalid Saffron weathering volume length');
          if (disposed) return false;
          texture.image.data = data;
          texture.needsUpdate = true;
          return true;
        })
        .catch((cause) => {
          throw new Error('Saffron baked material detail could not load', {
            cause,
          });
        })
    : Promise.resolve(false);
  return { texture, ready };
}

// Distances here are world metres. Filter the thinnest layers before they
// shrink below a pixel. The same height field shades and perturbs the surface.
const erosion = {
  armor: `
    // Scoured growth rings and worn chitin catch the sun across the flanks.
    // Bind-space coordinates travel with the bending and rising plates.
    float rake = vSaffronWorld.z + abs(vSaffronWorld.x)*.37 - .46*vSaffronWorld.y;
    float band = sin(rake*.63+6.*broad+2.*relief);
    float gate = 1.-smoothstep(.6,2.7,fwidth(rake));
    float crack = smoothstep(.65,.93,band)*gate;
    float flake = sNoise(vSaffronWorld*vec3(.29,.42,.21));
    float dust = smoothstep(.32,.78,flake*.45+broad*.55);
    diffuseColor.rgb*=mix(vec3(.53,.45,.43),vec3(1.55,1.24,.91),dust);
    diffuseColor.rgb*=1.-.16*crack+.55*(relief-.5)-.27*fissure;
    mineralHeight+=.32*flake-.38*crack+.21*relief;`,
  bone: `
    float cavityField=sNoise(vSaffronWorld*vec3(.25,.39,.235))+.21*(relief-.5)+.18*(broad-.5);
    float corticalWear=wearStrength;
    #ifdef USE_COLOR
    corticalWear*=1.-.71*smoothstep(.47,.91,vColor.r);
    #endif
    float recess=smoothstep(.735,.98,cavityField)*corticalWear;
    float lip=smoothstep(.64,.755,cavityField)*(1.-recess)*corticalWear;
    float patina=smoothstep(.39,.73,broad+.2*relief);
    diffuseColor.rgb*=mix(vec3(1.12,1.10,1.05),vec3(.81,.72,.61),patina);
    diffuseColor.rgb*=1.+.18*lip-.53*recess-.13*pores-.12*fissure;
    mineralHeight+=.18*lip-.33*recess-.05*pores-.16*fissure;`,
  bedrock: `
    float bedding=vSaffronWorld.y*.58+vSaffronWorld.z*.047+5.*broad+.44*relief;
    float strataFade=1.-smoothstep(.32,2.4,fwidth(bedding));
    float iron=(1.-smoothstep(.04,.20,abs(sin(bedding))))*strataFade;
    float shelf=smoothstep(.05,.73,cos(bedding+.62))*strataFade;
    diffuseColor.rgb*=1.-iron*.30+.105*shelf-.25*fissure;
    mineralHeight+=.21*shelf-.09*iron-.38*fissure;`,
  sand: `
    float lee=sNoise(vSaffronWorld*vec3(.049,.033,.017));
    float gust=sNoise(vSaffronWorld*vec3(.12,.08,.058));
    float phase=dot(vSaffronWorld,vec3(2.65,.7,3.7))+broad*27.+lee*20.+gust*5.4+relief*.94;
    float ripple=(sin(phase)+.31*sin(phase*2.+.7))*(1.-smoothstep(.65,2.6,fwidth(phase)));
    float wind=smoothstep(.18,.66,lee);
    diffuseColor.rgb*=1.08-.19*lee+.067*ripple*wind;
    mineralHeight+=.026*ripple*wind;`,
};

function weathered(material, kind, texture, mineralSurface = null) {
  if (!texture) return material;
  const bone = kind === 'bone';
  const marrow = bone && /marrow|cancellous|fracture/i.test(material.name);
  const chalk = bone && /chalk_edges/i.test(material.name);
  const mineralScale = bone
    ? marrow
      ? 1 / 16
      : chalk
        ? 1 / 24
        : 1 / 32
    : 1 / 54;
  const mineralStrength = bone ? (marrow ? 0.64 : chalk ? 0.43 : 0.58) : 0.72;
  const mineralRelief = bone ? (marrow ? 0.22 : chalk ? 0.085 : 0.146) : 0.24;
  // Also expose the shader-owned sampler to resource collection/accounting.
  material.saffronWeatheringNoise = texture;
  material.onBeforeCompile = (shader) => {
    const mineral = mineralSurface?.texture;
    shader.uniforms.saffronWeatheringNoise = { value: texture };
    if (mineral) {
      shader.uniforms.saffronMineralSurface = { value: mineral };
      // The renderer inventories direct material texture properties.
      material.saffronMineralSurface = mineral;
    }
    shader.vertexShader = replaceShader(
      `varying vec3 vSaffronWorld;\n${shader.vertexShader}`,
      '#include <worldpos_vertex>',
      `#include <worldpos_vertex>\nvec4 saffronWorld=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nsaffronWorld=instanceMatrix*saffronWorld;\n#endif\nvSaffronWorld=${kind === 'armor' ? 'position' : '(modelMatrix*saffronWorld).xyz'};`,
    );
    shader.fragmentShader = `varying vec3 vSaffronWorld;
      uniform highp sampler3D saffronWeatheringNoise;
      ${mineral ? 'uniform sampler2D saffronMineralSurface;' : ''}
      // On edge-on fossil bevels an entire pixel quad can share a coordinate.
      // Normalizing a collapsed gradient sends one NaN through every bloom mip.
      vec3 weatheringDirection(vec3 gradient, vec3 base) {
        float squared=dot(gradient,gradient);
        return squared>1.e-20 ? gradient*inversesqrt(squared) : base;
      }
      float sNoise(vec3 p){vec3 cell=floor(p),f=fract(p);f=f*f*(3.-2.*f);return textureGrad(saffronWeatheringNoise,(cell+f+.5)/64.,dFdx(p)/64.,dFdy(p)/64.).r;}
      ${shader.fragmentShader}`;
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <color_fragment>',
      `#include <color_fragment>
      float broad=sNoise(vSaffronWorld*.041);
      float relief=sNoise(vSaffronWorld*${bone ? '.8' : '.28'});
      float strata=sin(vSaffronWorld.y*${bone ? '.24' : '.075'}+broad*5.);
      float filtered=1.-smoothstep(.3,1.4,length(fwidth(vSaffronWorld)));
      float pores=smoothstep(.64,.87,relief)*filtered;
      float fissure=smoothstep(.76,.94,sNoise(vSaffronWorld*vec3(.07,.20,.12)))*filtered;
      diffuseColor.rgb *= ${bone ? '.74+broad*.31+strata*.018-pores*.045-fissure*.10' : '.80+broad*.28+strata*.095'};
      ${
        bone && !marrow
          ? `
      #ifdef USE_COLOR
      float corticalExposure=smoothstep(.42,.88,(vColor.r+vColor.g+vColor.b)/3.);
      diffuseColor.rgb*=mix(vec3(.74,.64,.52),vec3(1.07,1.045,1.),corticalExposure);
      #endif
      `
          : ''
      }
      float mineralHeight=0.;
      const float wearStrength=${chalk ? '.18' : '1.'};
      ${
        mineral
          ? `
      // Blend all three projections equally if this pixel has no dominant axis.
      vec3 mineralNormal=weatheringDirection(cross(dFdx(vSaffronWorld),dFdy(vSaffronWorld)),vec3(1.));
      vec3 mineralWeights=pow(abs(mineralNormal),vec3(4.));
      mineralWeights/=max(.0001,mineralWeights.x+mineralWeights.y+mineralWeights.z);
      vec3 mineralPoint=vSaffronWorld*${mineralScale.toFixed(8)};
      vec3 mineralColor=texture2D(saffronMineralSurface,mineralPoint.yz).rgb*mineralWeights.x
        +texture2D(saffronMineralSurface,mineralPoint.xz).rgb*mineralWeights.y
        +texture2D(saffronMineralSurface,mineralPoint.xy).rgb*mineralWeights.z;
      float mineralLuminance=dot(mineralColor,vec3(.2126,.7152,.0722));
      float mineralFade=1.-smoothstep(900.,2800.,length(vViewPosition));
      diffuseColor.rgb*=mix(vec3(1.),${bone ? 'vec3(clamp(mineralLuminance*2.25,.56,1.18))' : 'clamp(mineralColor*1.7,vec3(.45),vec3(1.18))'},${mineralStrength.toFixed(3)}*mineralFade);
      ${
        bone && !marrow
          ? `float leached=sNoise(vSaffronWorld*vec3(.012,.020,.009));
      diffuseColor.rgb*=mix(vec3(.91,.89,.83),vec3(1.08,1.06,1.0),smoothstep(.23,.77,leached));`
          : ''
      }
      mineralHeight=(mineralLuminance-.5)*${mineralRelief.toFixed(3)}*mineralFade;
      `
          : ''
      }
      ${erosion[kind] ?? ''}`,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+pores*.14+relief*.12-broad*.09,.45,1.);`,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      float micro=sNoise(vSaffronWorld*${bone ? '.43' : '.32'})*${bone ? '.045' : '.14'}+mineralHeight;
      vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);
      vec3 r0=cross(q1,normal),r1=cross(normal,q0);
      float det=dot(q0,r0);
      vec3 perturbed=abs(det)*normal-sign(det)*(dFdx(micro)*r0+dFdy(micro)*r1);
      normal=weatheringDirection(perturbed,normal);`,
    );
  };
  material.customProgramCacheKey = () =>
    `saffron-baked-weathered-${kind}-v6-${marrow ? 'marrow' : chalk ? 'chalk' : 'shell'}-${Boolean(mineralSurface?.texture)}`;
  return material;
}

export function createSaffronMaterials(
  resources,
  shape = false,
  { loadNoise, loadSurface } = {},
) {
  const noise = createBakedNoise(resources, shape, loadNoise);
  const mineralSurface = createMineralSurface(resources, shape, loadSurface);
  const standard = (name, options) =>
    resources.material(
      new T.MeshStandardMaterial({ name, roughness: 0.88, ...options }),
    );
  return {
    weatheringTexture: noise.texture,
    mineralSurface,
    ready: Promise.all([noise.ready, mineralSurface.ready]).then((loaded) =>
      loaded.some(Boolean),
    ),
    bedrock: weathered(
      standard('Saffron / layered exposed sandstone', {
        color: shape ? '#aaa6a0' : '#ffffff',
        vertexColors: !shape,
        roughness: 0.95,
        flatShading: false,
      }),
      'bedrock',
      noise.texture,
      mineralSurface,
    ),
    terrain: weathered(
      standard('Saffron / wind-smoothed mineral sand', {
        color: shape ? '#9b9590' : '#ffffff',
        vertexColors: true,
      }),
      'sand',
      noise.texture,
    ),
    sand: weathered(
      standard('Saffron / displaced dunes', {
        color: shape ? '#aaa6a0' : '#c9954d',
      }),
      'sand',
      noise.texture,
    ),
    bone: weathered(
      standard('Saffron / stratified ivory fossil', {
        color: shape ? '#c7c4ba' : '#d5c4a2',
      }),
      'bone',
      noise.texture,
      mineralSurface,
    ),
    boneDark: weathered(
      standard('Saffron / old exposed marrow', { color: '#887353' }),
      'bone',
      noise.texture,
      mineralSurface,
    ),
    ceramic: standard('Saffron / survey ceramic', {
      color: '#ccc2a6',
      roughness: 0.6,
      metalness: 0.25,
    }),
    dark: standard('Saffron / aged survey metal', {
      color: '#3c4249',
      roughness: 0.67,
      metalness: 0.55,
    }),
    window: standard('Saffron / smoked survey glazing', {
      color: '#31535a',
      roughness: 0.17,
      metalness: 0.6,
      emissive: '#729696',
      emissiveIntensity: 0.18,
    }),
    signal: standard('Saffron / warm survey lamps', {
      color: '#ffcb74',
      emissive: '#ffc578',
      emissiveIntensity: 0.85,
      roughness: 0.5,
    }),
    cloth: standard('Saffron / ochre shade sails', {
      color: '#a55436',
      roughness: 0.92,
      side: T.DoubleSide,
    }),
  };
}

export function applyFossilWeathering(material, texture, mineralSurface) {
  // Leached cortex separates the fossil from its ochre soil and marrow. Keep
  // the original chalk highlights and dark fracture material as distinct layers.
  if (/pale_fossil/i.test(material.name))
    material.color.lerp(new T.Color().setRGB(0.76, 0.7, 0.56), 0.55);
  material.roughness = Math.max(material.roughness ?? 0.8, 0.8);
  return weathered(material, 'bone', texture, mineralSurface);
}

export function applyGeologicalWeathering(material, texture) {
  return weathered(material, 'sand', texture);
}

export function applyCreatureWeathering(material, texture, mineralSurface) {
  if (/flanks/i.test(material.name))
    material.color.lerp(new T.Color('#bf834c'), 0.55);
  return weathered(material, 'armor', texture, mineralSurface);
}
