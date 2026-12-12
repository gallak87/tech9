import * as THREE from 'three';
import { replaceShader } from './shader.js';
import { finishIceMaterial, finishCrystalPane } from './surface.js';

// The frost and transparent layers already have their own compile hooks.
// Include their original key so pane and hardware programs cannot alias.
function layer(material, suffix, patch) {
  const base = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  material.onBeforeCompile = function (shader, renderer) {
    base.call(this, shader, renderer);
    patch(shader);
  };
  material.customProgramCacheKey = () => key + suffix;
  material.needsUpdate = true;
}

// Sunlight also reaches the driver through the clear floor from the
// load-bearing metalwork. Compress highlights on both physical layers.
const compressGlare = `
  float peak = max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
  float hot = max(0.,peak-.32);
  outgoingLight *= (.32+hot/(1.+hot*2.2))/max(.32,peak);`;

function finishStructure(material) {
  layer(material, ':ice-deck-structure', (shader) => {
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <opaque_fragment>',
      compressGlare + '\n#include <opaque_fragment>',
    );
  });
}

function finishCassette(material, kind, texture) {
  layer(material, ':ice-deck-joints-' + kind, (shader) => {
    const frost = kind === 'frost';
    const tie = kind === 'tie';
    if (tie) shader.uniforms.tieGrain = { value: texture };
    const frostVarying = frost ? 'varying float vFrostEdge;\n' : '';
    shader.vertexShader = replaceShader(
      (frost ? 'attribute float frostEdge;\n' : '') +
        frostVarying +
        'attribute vec2 roadCoord; varying vec4 vJoint;\n' +
        shader.vertexShader,
      '#include <begin_vertex>',
      '#include <begin_vertex>\n vJoint = vec4(roadCoord,uv);' +
        (frost ? 'vFrostEdge = frostEdge;' : ''),
    );
    shader.fragmentShader = replaceShader(
      (tie ? 'uniform sampler2D tieGrain;\n' : '') +
        frostVarying +
        'varying vec4 vJoint;\n' +
        shader.fragmentShader,
      '#include <opaque_fragment>',
      `
      ${compressGlare}
      // Filter in unwrapped metre coordinates. The longer joints line up
      // with the inner rib and the deep load chord below the clear glass.
      vec2 pixel = max(fwidth(vJoint.xy),vec2(.001));
      float across = abs(vJoint.y);
      float joint = min(vJoint.z,vJoint.w);
      float rib = min(abs(across-4.3),abs(across-10.));
      float sideSeal = (1.-smoothstep(.028,.062+pixel.y,rib))*min(1.,.11/pixel.y);
      float crossSeal = (1.-smoothstep(.026,.065+pixel.x,joint))*min(1.,.11/pixel.x);
      float seal = max(sideSeal,crossSeal);
      float edge = (1.-smoothstep(.005,.035+pixel.y,abs(rib-.105)))*min(1.,.07/pixel.y);
      float socket = length(vec2(rib-.26,joint-.27));
      float stud = (1.-smoothstep(.044,.094+pixel.y,socket))*(1.-smoothstep(.05,.27,pixel.x));
      ${
        kind === 'crystal'
          ? `
      // Polished floor, light-scattering edge lands and a clear centre.
      float shoulder = smoothstep(11.7,14.4,across+paneCloud*.38);
      diffuseColor.a = min(.94,diffuseColor.a*.92+shoulder*.15+.35*max(seal,stud));
      outgoingLight *= vec3(.78,.90,.96);
      outgoingLight += vec3(.048,.095,.132)*shoulder;
      `
          : kind === 'frost'
            ? `
      // Keep the exact grip boundary. Compression near its edge leaves a
      // darker bed with a brighter ragged crest just inside the frost.
      float rime = vFrostEdge+.78*iceLuma;
      outgoingLight *= .74+.26*smoothstep(.22,.76,rime);
      outgoingLight += vec3(.08,.106,.125) * (1.-smoothstep(.01,.29,abs(rime-.57)));
      outgoingLight += vec3(.14,.19,.23) * (1.-smoothstep(.065,.13+pixel.y,vFrostEdge));
      `
            : `
      // The opaque cross ties have a recessed steel centre and split ribs.
      // Stretch the existing mineral grain along the rolling direction.
      float brush = texture2D(tieGrain,vJoint.xy*vec2(.66,.054)).g;
      float oxidation = texture2D(tieGrain,vJoint.xy*.05).g;
      float crown = 1.-smoothstep(.0,.38,min(joint,rib));
      float land = 1.-smoothstep(.05,.32,abs(joint-.62));
      outgoingLight *= .8+.55*crown;
      outgoingLight += vec3(.019,.034,.047) * (.7+crown+land);
      outgoingLight *= .77+.44*brush+.31*oxidation;
      float lug = abs(across-12.2);
      float vent = smoothstep(1.,1.25,joint)*(1.-smoothstep(.53,.68,lug));
      float slot = 1.-smoothstep(.17,.27+pixel.x,abs(fract(vJoint.z*1.45)-.5));
      outgoingLight *= 1.-vent*slot*.63*(1.-smoothstep(.18,.45,pixel.x));
      `
      }
      outgoingLight = mix(outgoingLight,vec3(.007,.022,.04),seal*.8);
      outgoingLight += vec3(.17,.244,.3)*edge + vec3(.43,.38,.28)*stud;
      #include <opaque_fragment>`,
    );
  });
}

// Local fixture coordinates keep the milled lands and recessed light guides
// attached to the same metal on both banks, even when the road inverts.
function finishFitting(material, kind) {
  const finish = {
    rail: `
      float lip = 1.-smoothstep(.04,.07,abs(abs(vFitting.y-.5)-.36));
      float core = 1.-smoothstep(.045,.072,abs(vFitting.y-.5));
      float gap = abs(fract(vFitting.x/9.5)-.5)*9.5;
      float splice = 1.-smoothstep(.07,.17+fwidth(vFitting.x),gap);
      outgoingLight += vec3(.025,.054,.082) * (.32+lip*2.+splice);
      outgoingLight += vec3(.14,.36,.55)*core*(1.-splice);
    `,
    blade: `
      float y = vFitting.y;
      float x = abs(vFitting.x);
      float spine = 1.-smoothstep(.298,.367,x);
      float front = 1.-step(0.,vFitting.z);
      float shoulder = smoothstep(.31,.425,x);
      float tip = smoothstep(7.45,8.25,y);
      float px = fwidth(vFitting.x);
      float fillet = (1.-smoothstep(.017,.046+px*.6,abs(x-.324)))*.06/(.06+px);
      float joint = 1.-smoothstep(.018,.052,abs(y-6.05));
      outgoingLight *= 1.-.61*joint;
      outgoingLight += vec3(.023,.064,.118)*(.6+spine+.32*shoulder);
      outgoingLight += vec3(.12,.18,.23)*(fillet+tip*.8)*front;
      outgoingLight += vec3(.44,.68,.79)*front*(1.-smoothstep(.055,.108+px*.6,x))*.2/(.2+px)
        *smoothstep(1.26,1.6,y)*(1.-smoothstep(4.95,5.12,y));
    `,
    socket: `
      float y = vFitting.y;
      float panel = 1.-smoothstep(.25,.34,abs(y-.7));
      float frame = 1.-smoothstep(.04,.095,abs(y-.98));
      float lens = panel*(1.-smoothstep(.28,.42,abs(vFitting.x)))
        *(1.-smoothstep(-2.12,-1.98,vFitting.z));
      float vane = 1.-smoothstep(.02,.045,abs(y-.69));
      outgoingLight *= 1.-.6*panel;
      outgoingLight += vec3(.06,.092,.107)*(.4+frame);
      outgoingLight += vec3(2.8,1.54,.58)*lens*(1.-.85*vane);
      float stud = length(vec2(abs(vFitting.z)-1.37,y-.56));
      outgoingLight += vec3(.17,.185,.21)*(1.-smoothstep(.052,.10,stud));
    `,
    beacon: `
      float y = vFitting.y+.5;
      float strip = 1.-smoothstep(.28,.37,min(abs(vFitting.x),abs(vFitting.z)));
      float bank = smoothstep(.15,.2,y)*(1.-smoothstep(.87,.91,y));
      float shutter = smoothstep(.12,.19,abs(fract(y*7.)-.5));
      outgoingLight *= .13+.52*strip*bank;
      outgoingLight += vec3(.65,1.18,1.47)*bank*shutter*strip;
      outgoingLight += vec3(2.1,1.1,.39)*smoothstep(.92,.96,y);
    `,
    amber: `
      float rim = max(abs(vFitting.x),abs(vFitting.z));
      float trim = smoothstep(.394,.467,rim);
      outgoingLight = mix(outgoingLight+vec3(.53,.187,.04),vec3(.077,.103,.126),trim*.61);
    `,
    diaphragm: `
      float x = abs(vFitting.x);
      float y = abs(vFitting.y);
      float seats = min(abs(x-.31),abs(x-.133));
      float brace = 1.-smoothstep(.008,.017,seats);
      float skirt = smoothstep(.31,.385,y);
      outgoingLight += vec3(.074,.129,.172)*max(brace,skirt);
      outgoingLight += vec3(.65,1.03,1.32)*(1.-smoothstep(.012,.035,abs(x-.421)))
        *(1.-smoothstep(.05,.11,y));
    `,
  }[kind];
  layer(material, ':ice-deck-fitting-' + kind, (shader) => {
    const rail = kind === 'rail';
    shader.vertexShader = replaceShader(
      (rail ? 'attribute vec2 roadCoord; ' : '') +
        'varying vec3 vFitting;\n' +
        shader.vertexShader,
      '#include <begin_vertex>',
      '#include <begin_vertex>\n vFitting = ' +
        (rail ? 'vec3(roadCoord.x,uv.x,0.);' : 'position;'),
    );
    shader.fragmentShader = replaceShader(
      'varying vec3 vFitting;\n' + shader.fragmentShader,
      '#include <opaque_fragment>',
      compressGlare + finish + '\n#include <opaque_fragment>',
    );
  });
}

export function createCrystalDeckMaterials({
  neutral: shape = false,
  detail = true,
} = {}) {
  const materials = new Set();
  const material = (parameters, physical = false) => {
    const result = new (
      physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial
    )(parameters);
    materials.add(result);
    return result;
  };
  const crystalHigh = material(
    {
      color: 0xa5c8dc,
      roughness: 0.24,
      metalness: 0.04,
      specularIntensity: 0.65,
      transparent: true,
      opacity: 0.43,
      depthWrite: false,
      side: THREE.DoubleSide,
      // Alpha preserves the canyon/ribs without a scene transmission pass.
      ior: 1.31,
      emissive: 0x16354b,
      emissiveIntensity: 0.3,
    },
    true,
  );
  const crystalLow = material({
    color: 0x9dc2d8,
    roughness: 0.24,
    metalness: 0.12,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    side: THREE.DoubleSide,
    emissive: 0x16354b,
    emissiveIntensity: 0.3,
  });
  const neutral = material({
    color: 0x829399,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const frost = material({
    color: shape ? 0xc3c7c6 : 0xb8d6e2,
    roughness: 0.92,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const cobalt = material({
    color: shape ? 0x596669 : 0x436a87,
    roughness: 0.48,
    metalness: 0.25,
  });
  const ties = material({
    color: 0x496784,
    roughness: 0.37,
    metalness: 0.4,
  });
  const deep = material({
    color: shape ? 0x434b50 : 0x102d58,
    roughness: 0.46,
    metalness: 0.3,
  });
  const edge = material({
    color: shape ? 0xd3d9d7 : 0xcce9ed,
    roughness: 0.38,
    metalness: 0.12,
    emissive: shape ? 0x000000 : 0x225e75,
    emissiveIntensity: 0.17,
    side: THREE.DoubleSide,
  });
  const glow = material({
    color: 0xa4e2ed,
    roughness: 0.44,
    emissive: 0x4599b5,
    emissiveIntensity: 0.45,
  });
  const warm = material({
    color: 0xffd6a0,
    roughness: 0.56,
    emissive: 0xc18a3c,
    emissiveIntensity: 0.36,
  });
  const strut = material({
    color: shape ? 0x8b979c : 0x5e8eae,
    roughness: 0.33,
    metalness: 0.22,
  });
  const plinth = material({ color: 0x304b68, roughness: 0.36, metalness: 0.5 });
  const blades = material({
    color: 0x35517c,
    roughness: 0.27,
    metalness: 0.45,
  });
  const sockets = material({
    color: 0x597184,
    roughness: 0.38,
    metalness: 0.58,
  });
  const diaphragm = material({
    color: 0x456184,
    roughness: 0.4,
    metalness: 0.35,
  });
  if (!shape && detail) {
    finishFitting(plinth, 'rail');
    finishFitting(blades, 'blade');
    finishFitting(sockets, 'socket');
    finishFitting(glow, 'beacon');
    finishFitting(warm, 'amber');
    finishFitting(diaphragm, 'diaphragm');
    for (const mat of [cobalt, strut, deep]) finishStructure(mat);
  }

  return {
    crystalHigh,
    crystalLow,
    neutral,
    frost,
    cobalt,
    ties,
    deep,
    edge,
    glow,
    warm,
    strut,
    plinth,
    blades,
    sockets,
    diaphragm,
    finish(texture) {
      frost.name = 'Opaque frost travel bands';
      edge.name = 'Pale fractured fin ice';
      for (const mat of [frost, edge]) {
        finishIceMaterial(mat, texture);
        mat.needsUpdate = true;
      }
      finishCassette(frost, 'frost');
      finishCassette(ties, 'tie', texture);
      finishStructure(edge);
      for (const mat of [crystalHigh, crystalLow]) {
        finishCrystalPane(mat, texture);
        finishCassette(mat, 'crystal');
        mat.needsUpdate = true;
      }
    },
    dispose() {
      materials.forEach((mat) => mat.dispose());
      materials.clear();
    },
  };
}
