import * as T from 'three';
import { assetURL } from '../../../assets/url.js';
import {
  replaceShader,
  appendShaderPatch,
} from '../../../renderer/shader-patch.js';
import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';
import { finishNightweirRock } from './materials.js';
import { gorge, terrainMeshes } from './city-terrain.js';
import { blockMeshes } from './city-blocks.js';

export function citySolids(track, collectSolid) {
  const layout = gorge(track);
  function submit(name, geometry) {
    collectSolid({ name, geometry, kind: 'structure' });
    geometry.dispose();
  }
  blockMeshes(layout, true, submit);
  terrainMeshes(layout, true, submit);
}

// Material IDs in facade.x encode exposed retaining stone, flats, zinc,
// shops, lamps, painted metal and machinery galleries. Each window belongs
// to an occupied bay. Neighbouring rooms share a warm or cool household.
function finishFronts(material, blackstart, brick, zinc) {
  const io =
    'varying vec4 nwFacade; varying vec2 nwUV; varying vec3 nwPoint;\n';
  material.customProgramCacheKey = () => 'nightweir-districts-v1';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.nwWardPower = blackstart.uniforms.wardFront;
    shader.uniforms.nwBrick = { value: brick };
    shader.uniforms.nwZinc = { value: zinc };
    shader.vertexShader =
      'attribute vec4 facade;\n' +
      io +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        '#include <begin_vertex>\nnwPoint=position;nwUV=uv;nwFacade=facade;',
      );
    shader.fragmentShader =
      io +
      `
    uniform float nwWardPower;
    uniform sampler2D nwBrick, nwZinc;
    float household(vec2 id) {
      vec3 p=fract(id.xyx*vec3(.1031,.1030,.0973));
      p+=dot(p,p.yzx+33.33);
      return fract((p.x+p.y)*p.z);
    }
    ` +
      replaceShader(
        shader.fragmentShader,
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float mode=nwFacade.x, seed=nwFacade.y;
      vec2 span=nwFacade.zw;
      vec2 uv=nwUV;
      float power=smoothstep(-82.,82.,nwWardPower-nwPoint.z+seed*40.-20.);
      float nwFinish=.79;
      diffuseColor.rgb*=vec3(.58,.69,.76);
      float curtain=1.-smoothstep(200.,1650.,length(vViewPosition));
      vec3 glow=vec3(0.);
      vec2 footprint=max(fwidth(uv),vec2(.005));
      vec2 edge=min(uv,span-uv);
      float corner=min(edge.x,edge.y);
      vec3 clay=texture2D(nwBrick,uv/1.25).rgb;
      vec3 sheet=texture2D(nwZinc,uv/8.).rgb;
      float drip=pow(max(0.,sin(.61*uv.x+seed*19.+sin(1.35*uv.x))),6.);
      float clean=1.-.23*drip*exp(-edge.y*.11);
      if(mode<.5){
        vec2 panel=abs(fract(uv/vec2(4.8,2.4)+.5)-.5)*vec2(4.8,2.4);
        float joint=1.-smoothstep(.012,.052+footprint.x,min(panel.x,panel.y));
        float mineral=sin(uv.x*.16 + sin(uv.y*.095))*sin(uv.y*.19+seed);
        diffuseColor.rgb*=clean*(.51+.18*mineral+.56*sheet.r)*(1.-.28*joint);
        diffuseColor.rgb*=mix(vec3(.32,.47,.46),vec3(1.),smoothstep(-15.,34.,uv.y));
        diffuseColor.rgb*=.58+.42*smoothstep(0.,12.,corner);
      } else if(mode>1.5&&mode<2.5) {
        diffuseColor.rgb*=sheet*1.85;
        nwFinish=.53;
      } else if(mode>3.5&&mode<4.5){
        glow=vec3(4.,1.8,.64)*power;
        diffuseColor.rgb*=.25;
      } else if(mode>4.5&&mode<5.5){
        nwFinish=.55;
      } else {
        bool shop=mode>2.5&&mode<3.5, mill=mode>5.5;
        vec2 pitch=shop?vec2(4.5,7.):mill?vec2(5.,6.):vec2(4.,4.15);
        vec2 scale=max(vec2(1.),floor(span/pitch+.5))/span;
        vec2 bay=uv*scale;
        vec2 pix=clamp(footprint*scale,.005,.42);
        vec2 pane=fract(bay);
        vec2 r=abs(pane-.5);
        vec2 halfPane=shop?vec2(.44,.38):mill?vec2(.31,.2):vec2(.305,.29);
        vec2 aperture=1.-smoothstep(halfPane-pix*.5,halfPane+pix*.5,r);
        float glass=aperture.x*aperture.y;
        float near=1.-smoothstep(.3,1.1,length(footprint*scale));
        vec2 id=floor(bay)+floor(seed*79.);
        float occupant=household(floor(id/vec2(2.,1.)));
        float lit=shop?.78:mill?.25:.33+.26*seed;
        float bulb=step(1.-lit,occupant)*(.34+.68*household(id));
        vec3 room=mix(vec3(1.,.29,.05),vec3(1.,.57,.23),household(id+vec2(4,5)));
        if(occupant>.97) room=vec3(.52,.73,.89);
        float jamb=smoothstep(.012,.026+pix.x*.5,r.x);
        float sill=smoothstep(.018,.026+pix.y*.5,abs(r.y-.126));
        vec2 eye=normalize(cameraPosition-nwPoint).xy;
        vec2 inside=pane+eye*.15;
        float wall=mix(.53,1.,smoothstep(.16,.42,inside.y));
        float drape=.77+.23*smoothstep(.03,.26,abs(inside.x-.53));
        float interior=wall*drape*mix(.91,jamb*sill,near);
        vec3 masonry=mix(vec3(.64,.68,.73),clay*1.85,.51);
        diffuseColor.rgb*=clean*masonry*mix(.56,1.,smoothstep(.08,1.5,corner));
        diffuseColor.rgb*=1.-.31*exp(-abs(pane.y-.17)*24.)*near;
        float fill=4.*halfPane.x*halfPane.y;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.025,.043,.055),mix(fill,glass,near));
        float current=mix(.005,power, .995);
        diffuseColor.rgb*=mix(.44,1.,smoothstep(.0,5.,uv.y));
        diffuseColor.rgb*=mix(.72,1.,curtain);
        glow=current*mix(vec3(1.,.52,.17)*lit*fill*.50,room*glass*interior*bulb,near)*2.65;
        nwFinish=mix(.81,.26,glass);
      }
    `,
      );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=glow;',
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\nroughnessFactor=nwFinish;',
    );
  };
}

export function createCity(
  track,
  blackstart,
  { view, loadTexture = (url) => new T.TextureLoader().loadAsync(url) } = {},
) {
  const group = new T.Group();
  group.name = 'Nightweir / gorge districts';
  const rock = new T.MeshStandardMaterial({
    name: 'Nightweir / damp fractured gorge',
    color: '#60727b',
  });
  const front = new T.MeshStandardMaterial({
    name: 'Nightweir / occupied streets',
    vertexColors: true,
  });
  const layout = gorge(track);
  const add = (material) => (name, geometry) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    geometry.computeBoundingBox();
    group.add(mesh);
  };
  blockMeshes(layout, false, add(front));
  terrainMeshes(layout, false, add(rock));
  let disposed = false;
  const owned = new Set();
  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const mesh of group.children) mesh.geometry.dispose();
    group.clear();
    rock.dispose();
    front.dispose();
    for (const t of owned) t.dispose();
    owned.clear();
  }
  const ready = Promise.all(
    [
      'shatterline/limestone-v1.png',
      'nightweir/gorge-strata-v1.png',
      'nightweir/damp-scree-v1.png',
      'nightweir/fired-brick-v1.png',
      'nightweir/zinc-roof-v1.png',
    ].map(async (path) => {
      const texture = await loadTexture(assetURL('assets/levels/' + path));
      if (disposed) {
        texture.dispose();
        return;
      }
      texture.wrapS = texture.wrapT = T.RepeatWrapping;
      texture.anisotropy = Math.min(
        4,
        view?.renderer?.capabilities.getMaxAnisotropy() ?? 1,
      );
      texture.colorSpace = T.SRGBColorSpace;
      owned.add(texture);
      return texture;
    }),
  )
    .then(([stone, strata, scree, clay, zinc]) => {
      if (disposed) return;
      finishNightweirRock(rock, stone, strata, scree);
      appendShaderPatch(rock, '/veined-rock', (shader) => {
        shader.fragmentShader = replaceShader(
          shader.fragmentShader,
          '#include <normal_fragment_maps>',
          `
          float bedding=zephyrNoise(nwStonePoint*vec3(.013,.005,.012));
          float split=zephyrNoise(nwStonePoint*vec3(.039,.007,.031));
          float stratum=nwStonePoint.y+.12*nwStonePoint.x+.07*nwStonePoint.z+88.*geology+35.*bedding+7.*cliffValue;
          float seam = abs(fract(stratum*.047)-.5);
          float fold = .5+.5*sin(stratum*.132);
          float fault = sin(nwStonePoint.x*.051+nwStonePoint.z*.063+8.*damp);
          float shadow=smoothstep(.21,.69,split*.67+.33*bedding);
          diffuseColor.rgb*=.49+.36*shadow+.12*fold+.10*fault;
          diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.81,.85,.9),diffuseColor.rgb*vec3(1.12,1.04,.92),bedding);
          diffuseColor.rgb*=mix(vec3(.74,.78,.81),vec3(1.),smoothstep(.015,.12,seam));
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.56,.86,.68),
            smoothstep(.62,.93,damp)*soil);
          #include <normal_fragment_maps>
        `,
        );
      });
      finishFronts(front, blackstart, clay, zinc);
      fadeSunShadowEdges(group, { boundPointLights: true });
    })
    .catch((error) => {
      dispose();
      throw error;
    });
  return {
    group,
    ready,
    dispose,
    setReflection(texture) {
      front.envMap = texture;
      front.envMapIntensity = 0.53;
      front.needsUpdate = true;
    },
    update({ camera }) {
      if (!camera) return;
      for (const mesh of group.children) {
        mesh.visible =
          mesh.geometry.boundingBox.distanceToPoint(camera.position) < 4300;
      }
    },
  };
}
