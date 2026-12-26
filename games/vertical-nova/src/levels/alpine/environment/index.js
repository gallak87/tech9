import { createCrossings } from './crossings.js';
import { plantForest } from './forest.js';
import * as T from 'three';
import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';
import { disposeGroup } from '../../../pickups/geometry.js';
import { createGlider } from '../glider.js';
import { landscape } from './land.js';
import { createResort } from './resort.js';
import { alpineGrain } from '../grain.js';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';

// Retain contact beneath the distant forest and buildings outside the
// moving shadow map. Red stores occlusion in world space at 4 m/texel.
function contactField() {
  const w = 1536,
    h = 4096,
    scale = 4;
  const data = new Uint8Array(w * h);
  const map = new T.DataTexture(data, w, h, T.RedFormat);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  function shade(x, z, r, strength) {
    const u = (x + 3200) / scale,
      v = (z + 15200) / scale;
    const radius = Math.max(1.2, r / scale);
    for (
      let j = Math.max(0, Math.ceil(v - radius));
      j <= Math.min(h - 1, v + radius);
      j++
    ) {
      for (
        let i = Math.max(0, Math.ceil(u - radius));
        i <= Math.min(w - 1, u + radius);
        i++
      ) {
        const weight = Math.max(
          0,
          1 - ((i - u) ** 2 + (j - v) ** 2) / (radius * radius),
        );
        const k = j * w + i;
        data[k] = Math.min(200, data[k] + 255 * strength * weight);
      }
    }
  }
  return {
    map,
    shade,
    projection: new T.Vector4(
      3200 + scale / 2,
      15200 + scale / 2,
      w * scale,
      h * scale,
    ),
  };
}

function snowpack(noise, contact) {
  const snow = new T.MeshStandardMaterial({ roughness: 0.91 });
  return appendShaderPatch(snow, '/alpine-snow', (shader) => {
    shader.uniforms.crust = { value: noise };
    shader.uniforms.coverMap = { value: contact.map };
    shader.uniforms.coverUV = { value: contact.projection };
    shader.vertexShader =
      'varying vec4 drift;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        '#include <begin_vertex>\ndrift=vec4(position,normal.y);',
      );
    shader.fragmentShader =
      'varying vec4 drift; uniform sampler2D crust,coverMap; uniform vec4 coverUV;\n' +
      replaceShader(
        shader.fragmentShader,
        '#include <color_fragment>',
        `
    #include <color_fragment>
    vec2 uvSnow=drift.xz+vec2(.27,-.52)*drift.y;
    vec4 n=texture2D(crust,uvSnow*.0028);
    vec4 b=texture2D(crust,uvSnow*.012+vec2(.04*n.b));
    vec4 f=texture2D(crust,uvSnow*.117);
    float stone=dot(n,vec4(.39,.33,.23,.05));
    float pocket=dot(b,vec4(.47,.27,.16,.1));
    // Exposed gneiss has folded, raking bedding and seams in world height.
    vec2 strata=vec2(.77*drift.x+.53*drift.z,drift.y+.46*drift.x-.18*drift.z);
    vec4 layers=texture2D(crust,strata*vec2(.005,.022)+.096*(n.rg-.5));
    vec4 faults=texture2D(crust,strata*vec2(.057,.049)+layers.gb*.043);
    float shelf=dot(layers,vec4(.44,.26,.2,.1));
    float scatter=.44*(stone-.5)+.41*(pocket-.5)+.67*(shelf-.5)+.16*(faults.g-.5);
    float cliff=1.-smoothstep(.67,.773,drift.w+scatter);
    float fracture=smoothstep(.24,.59,faults.g*.47+layers.g*.39+b.r*.14);
    vec3 ice=mix(vec3(.52,.69,.88),vec3(.96,.98,1.),.48*stone+.32*pocket+.15*f.r);
    vec4 flake=texture2D(crust,strata*.172+faults.rb*.039);
    float ledge=smoothstep(.52,.67,flake.r*.24+faults.r*.36+layers.b*.13+b.g*.27);
    cliff*=1.-ledge*(.24+.52*smoothstep(.22,.72,drift.w));
    vec3 rock=mix(vec3(.033,.042,.063),vec3(.24,.216,.19),shelf);
    rock*=.33+.72*fracture+.66*(pocket-.5)+.56*(flake.g-.5)+.24*(f.b-.5);
    ice*=.77+.38*stone+.05*shelf;
    float occlusion=texture2D(coverMap,(drift.xz+coverUV.xy)/coverUV.zw).r;
    diffuseColor.rgb=mix(ice,rock,cliff)*(vec3(1.)-vec3(1.09,.96,.75)*occlusion);
   `,
      );
  });
}

export function createAlpineWorld({ track, shape }) {
  const group = new T.Group();
  group.name = 'Alpine Rush / Bernese highlands';
  if (shape) return { group, dispose() {} };
  const land = landscape(track);
  const contact = contactField();
  const grain = alpineGrain(),
    snow = snowpack(grain, contact);
  const tiles = [];
  land.tiles((name, geo) => {
    const mesh = new T.Mesh(geo, snow);
    mesh.name = name;
    geo.computeBoundingBox();
    mesh.receiveShadow = true;
    group.add(mesh);
    tiles.push(mesh);
  });
  const resort = createResort({
    track,
    group,
    ground: land.ground,
    shade: contact.shade,
  });
  const move = createCrossings({
    track,
    ground: land.ground,
    group,
    shade: contact.shade,
  });
  for (const lot of resort.exclusions)
    if (lot.radius < 37) contact.shade(lot.x, lot.z, lot.radius * 1.4, 0.86);
  const forest = plantForest({
    track,
    group,
    land,
    exclusions: resort.exclusions,
    shade: contact.shade,
  });
  const glider = createGlider({ track, group });
  fadeSunShadowEdges(group);
  return {
    group,
    update(frame) {
      const { camera } = frame;
      if (!camera) return;
      for (const mesh of tiles) {
        const d = mesh.geometry.boundingBox.distanceToPoint(camera.position);
        mesh.visible = d < 4100;
        mesh.castShadow = d < 375;
      }
      resort.update(frame);
      forest.update(frame);
      move(frame);
      glider.update(frame);
    },
    dispose() {
      glider.dispose();
      forest.dispose();
      contact.map.dispose();
      grain.dispose();
      disposeGroup(group);
      group.clear();
    },
  };
}
