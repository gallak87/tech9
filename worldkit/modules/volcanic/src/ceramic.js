import * as THREE from 'three';
import { replaceShader } from './shader.js';

export function createKilnMaterials({
  shape = false,
  textured = !shape,
  heat = [],
} = {}) {
  const materials = new Set();
  const material = (parameters) => {
    const result = new THREE.MeshStandardMaterial(parameters);
    materials.add(result);
    return result;
  };
  const bodyFinish = { normalScale: new THREE.Vector2(0.38, 0.38) };
  const plateFinish = { normalScale: new THREE.Vector2(0.7, 0.7) };
  const ivory = material({
    color: shape ? 0xb4bdc0 : 0xd9ceb7,
    roughness: 0.94,
    metalness: 0.025,
    ...bodyFinish,
  });
  const charcoal = material({
    color: shape ? 0x89979c : 0x60696b,
    roughness: 0.9,
    metalness: 0.055,
    ...bodyFinish,
  });
  const oxide = material({
    color: shape ? 0x7b8b90 : 0x914d3c,
    roughness: 0.93,
    metalness: 0.03,
    ...bodyFinish,
  });
  const palePlate = material({
    color: 0xdbd0b8,
    roughness: 0.78,
    metalness: 0.055,
    ...plateFinish,
  });
  const darkPlate = material({
    color: 0x646569,
    roughness: 0.88,
    metalness: 0.09,
    ...plateFinish,
  });
  const redPlate = material({
    color: 0x974d39,
    roughness: 0.88,
    metalness: 0.055,
    ...plateFinish,
  });
  const blackglass = new THREE.MeshPhysicalMaterial({
    color: 0x37484f,
    roughness: 0.76,
    metalness: 0.06,
    normalScale: new THREE.Vector2(0.48, 0.48),
    clearcoat: 0.22,
    clearcoatRoughness: 0.42,
    clearcoatNormalScale: new THREE.Vector2(0.2, 0.2),
  });
  materials.add(blackglass);
  const keel = material({
    color: shape ? 0x77878e : 0x343b3e,
    roughness: 0.95,
    ...bodyFinish,
  });
  const edge = material({
    color: shape ? 0xc0c8ca : 0xe0d4b8,
    roughness: 0.83,
    ...bodyFinish,
  });
  const basalt = material({
    name: 'Basalt / stable support plinths',
    color: 0x424a55,
    roughness: 0.98,
  });
  const amber = material({
    color: shape ? 0xc2ad79 : 0xd5a750,
    roughness: 0.72,
    emissive: shape ? 0x000000 : 0xff9125,
    emissiveIntensity: 0.95,
  });
  const white = material({ color: 0xf5e6c5, roughness: 0.85 });
  const ceramics = [
    ivory,
    charcoal,
    oxide,
    palePlate,
    darkPlate,
    redPlate,
    blackglass,
    keel,
    edge,
  ];
  const panels = [palePlate, darkPlate, redPlate, blackglass];
  if (textured) {
    panels.forEach((panel) => applyCeramicPanelFinish(panel, heat));
    fitCasting(ivory, 'shell');
    fitCasting(edge, 'cap');
    fitCasting(oxide, 'brace');
  }
  return {
    materials,
    ivory,
    charcoal,
    oxide,
    palePlate,
    darkPlate,
    redPlate,
    blackglass,
    keel,
    edge,
    basalt,
    amber,
    white,
    ceramics,
    panels,
  };
}

// The former map baked seams and broad grain into the same low-resolution tile.
// Keep construction at cassette scale and mineral detail at its own metre scale.
// Filter the sealed joint/rounded return in screen space; no raised overlay.
function applyCeramicPanelFinish(material, heat) {
  material.onBeforeCompile = (shader) => {
    const heating = heat.length > 0;
    if (heating) shader.uniforms.kilnHeat = { value: heat };
    const thermal = heating
      ? `attribute vec4 heatCoord;uniform vec2 kilnHeat[${heat.length}];`
      : '';
    const apply = heating
      ? `
        vec2 source=kilnHeat[int(heatCoord.w)];
        vSource=vec4(heatCoord.x,heatCoord.y,heatCoord.z+source.x,source.y);`
      : 'vSource=vec4(0.);';
    shader.vertexShader = replaceShader(
      `${thermal} attribute vec2 ceramicPanel; varying vec4 vSource; varying vec2 vCeramicPanel;\n${shader.vertexShader}`,
      '#include <begin_vertex>',
      `#include <begin_vertex>\n vCeramicPanel = ceramicPanel; ${apply}`,
    );
    shader.fragmentShader = `
      varying vec2 vCeramicPanel; varying vec4 vSource;
      vec3 ceramicEdgeNormal(vec3 n, vec3 p, float height, float faceSign) {
        vec3 dx = dFdx(p), dy = dFdy(p);
        vec3 rx = cross(dy, n), ry = cross(n, dx);
        float det = dot(dx, rx) * faceSign;
        return normalize(max(.000001,abs(det)) * n - sign(det) * (dFdx(height) * rx + dFdy(height) * ry));
      }
      ${shader.fragmentShader}`;
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <color_fragment>',
      `#include <color_fragment>
       vec2 edges = min(vCeramicPanel, 1. - vCeramicPanel) * vec2(6., 12.);
       float edge = max(0., min(edges.x, edges.y));
       float pixel = max(fwidth(edge), .001);
       float joint = 1. - smoothstep(.014, .042 + pixel, edge);
       float nearMask = 1.-smoothstep(.05,.23,pixel);
       float frame = 1.-smoothstep(.105,.135+pixel,edge);
       vec2 socket = abs(edges-vec2(.22,.29))-vec2(.085,.144);
       float d = max(max(socket.x,socket.y),dot(socket,vec2(.71))+.032);
       float filterWidth=max(.012,fwidth(d));
       float seat=(1.-smoothstep(-.009,filterWidth,d))*nearMask;
       float pin=(1.-smoothstep(.032,.056+filterWidth,length(edges-vec2(.22,.29))))*nearMask;
       float returnHeight = (.016*smoothstep(.015,.116+pixel,edge)
          -.012*seat+.013*pin)*nearMask;
       float tint=1.+.08*sin(vCeramicPanel.y*3.14159)*sin(vCeramicPanel.x*3.14159);
       diffuseColor.rgb *= tint*(1.-.64*joint-.17*frame);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.049,.045,.043)+.29*pin,.89*seat);
       float heatDistance=length(max(vec2(vSource.x,abs(vSource.y)+vSource.z),0.));
       float kilnGlow=vSource.w*exp2(-.52*heatDistance);
       totalEmissiveRadiance+=vec3(.58,.082,.007)*kilnGlow*(.32+diffuseColor.r);`,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, .83, joint);',
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <normal_fragment_maps>',
      '#include <normal_fragment_maps>\n normal = ceramicEdgeNormal(normal, -vViewPosition, returnHeight, faceDirection);',
    );
    if (material.isMeshPhysicalMaterial)
      shader.fragmentShader = replaceShader(
        shader.fragmentShader,
        '#include <clearcoat_normal_fragment_maps>',
        '#include <clearcoat_normal_fragment_maps>\n clearcoatNormal = ceramicEdgeNormal(clearcoatNormal, -vViewPosition, returnHeight, faceDirection);',
      );
  };
  material.customProgramCacheKey = () => `volcanic-ceramic-v2-${heat.length}`;
}

// Keep the same castings on both presets. Work in local coordinates for
// the cast ends and in metres for repeating expansion rings on long piers.
const finishes = {
  shell: `
    if (castScale.y>10.) {
      float foot=(vCast.y+.5)*castScale.y;
      float crown=(.5-vCast.y)*castScale.y;
      float bay=abs(mod(foot+7.,14.)-7.);
      float web=abs(p.x-p.z);
      float channel=1.-smoothstep(.228,.245,web);
      float inset=1.-smoothstep(.12,.155,web);
      float ring=1.-smoothstep(.27,.61,bay);
      float cuff=1.-smoothstep(4.7,5.1,min(foot,crown));
      diffuseColor.rgb*=mix(vec3(.86,.87,.89),vec3(.081,.088,.105),channel);
      diffuseColor.rgb+=vec3(.09,.091,.094)*inset;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.195,.044,.028),cuff);
      diffuseColor.rgb*=1.-.76*ring;
    } else {
      float channel=1.-smoothstep(.237,.286,p.y);
      float shoes=smoothstep(4.65,4.73,p.z);
      float slot=(1.-smoothstep(.058,.107,p.y))*(1.-smoothstep(3.48,3.54,p.z));
      diffuseColor.rgb*=1.-.78*channel;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.076,.058,.051),shoes*.83);
      totalEmissiveRadiance+=vec3(1.8,.717,.229)*slot;
    }`,
  cap: `
    float strap=1.-smoothstep(.19,.24,abs(p.z-4.95));
    float keyway=1.-smoothstep(.53,.59,p.x);
    diffuseColor.rgb*=1.-.69*max(strap,keyway);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.31,.071,.035),smoothstep(5.6,5.72,p.z));
    totalEmissiveRadiance+=vec3(.82,.23,.047)*strap*(1.-smoothstep(.037,.091,p.y));`,
  brace: `
    if(castScale.z>9.) {
      float collar=smoothstep(.35,.362,p.z);
      float recess=1.-smoothstep(.21,.24,p.y);
      diffuseColor.rgb*=1.-.74*recess;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.043,.041,.047),collar);
    }`,
};
function fitCasting(material, kind) {
  const vary = 'varying vec3 vCast,castScale;\n';
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = replaceShader(
      vary + shader.vertexShader,
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vCast=position;
      castScale=vec3(0.);
      #ifdef USE_INSTANCING
        castScale=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      #endif`,
    );
    shader.fragmentShader = replaceShader(
      vary + shader.fragmentShader,
      '#include <color_fragment>',
      `
      #include <color_fragment>
      if(castScale.x>0.){
        vec3 p=abs(vCast);
        ${finishes[kind]}
      }`,
    );
  };
  material.customProgramCacheKey = () => `volcanic-casting-${kind}`;
}
