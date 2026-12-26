import * as T from 'three';
import { appendShaderPatch, replaceShader } from '../renderer/shader-patch.js';
import { getBossHull } from './boss-hulls.js';
import { createBossTarget } from './boss-targets.js';

const accent = { goliath: '#df3321', wraith: '#01cce3', bulwark: '#ec9e22' };
const varyings = `
  varying vec3 vHullCoord;
  varying vec3 vHullNormal;
`;
const projection = `
  mat4 localPart = uHullFrame * modelMatrix;
  #ifdef USE_INSTANCING
    localPart *= instanceMatrix;
  #endif
  vec3 localP = (localPart*vec4(transformed,1.)).xyz;
  vHullCoord = (localP - uHullOrigin)*uHullScale;
  vHullNormal = normalize(mat3(localPart)*normal);
`;
// Left half is the plan, the quarters to its right are the two elevations.
// Both projections follow the rigid hull even while it banks and turns.
// Fade out at the keel, stern and inward-facing returns. In particular,
// never wrap a painted registration across an engine mouth.
const coating = `
  vec3 nHull=normalize(vHullNormal);
  vec3 coord=clamp(vHullCoord,vec3(-.493),vec3(.493));
  vec2 elevation=vec2((coord.x>0.? .625 : .875)+coord.y*.25,.5-coord.z);
  vec4 roof=texture2D(uHullFinish,vec2(.25+coord.x*.5,.5-coord.z));
  vec4 wall=texture2D(uHullFinish,elevation);
  vec2 weight = smoothstep(.38,.85,vec2(nHull.y,nHull.x*sign(coord.x)));
  weight.y*=smoothstep(.16,.32,abs(coord.x));
  weight /= max(1.,weight.x+weight.y);
  vec4 bond=vec4(1.,0.,0.,1.)*(1.-weight.x-weight.y)+roof*weight.x+wall*weight.y;
  float crevice = clamp(bond.a*bond.a, .17, 1.);
  #ifdef HULL_MARKINGS
    diffuseColor.rgb = diffuseColor.rgb*bond.r + vec3(.96,.985,1.)*bond.g + uHullPaint*bond.b;
    float joint = 1.-smoothstep(.04,.45,bond.r+bond.g+bond.b);
    roughnessFactor=mix(roughnessFactor,.49,joint);
    metalnessFactor*=1.-.65*joint;
  #endif
`;

function bindBossLivery(body, id, map) {
  const { min, max } = getBossHull(id).bounds;
  const frame = new T.Matrix4();
  const uniforms = {
    uHullFrame: { value: frame },
    uHullScale: {
      value: new T.Vector3(1, 1, 1).divide(
        new T.Vector3(...max).sub(new T.Vector3(...min)),
      ),
    },
    uHullOrigin: { value: new T.Vector3(0, (max[1] + min[1]) * 0.5, 0) },
    uHullPaint: { value: new T.Color(accent[id]) },
    uHullFinish: { value: map },
  };
  const done = new Set();
  const previous = new T.Matrix4();
  function updateFrame() {
    if (previous.equals(body.matrixWorld)) return;
    previous.copy(body.matrixWorld);
    frame.copy(previous).invert();
  }
  body.traverse(({ material }) => {
    const kind = material?.userData.bossFinish;
    if (
      !kind ||
      kind === 'glass' ||
      material.name.endsWith('_Ion') ||
      done.has(material)
    )
      return;
    done.add(material);
    const painted =
      !material.userData.unpainted &&
      ['ceramic', 'paint', 'service'].includes(kind);
    material.onBeforeRender = updateFrame;
    appendShaderPatch(
      material,
      '/interceptor-' + (painted ? 'ink' : 'metal') + '-v1',
      (shader) => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = replaceShader(
          `${varyings}
       uniform mat4 uHullFrame;
       uniform vec3 uHullScale, uHullOrigin;
       ${shader.vertexShader}`,
          '#include <project_vertex>',
          `#include <project_vertex>\n${projection}`,
        );
        shader.fragmentShader = replaceShader(
          `${varyings}
       uniform sampler2D uHullFinish;
       uniform vec3 uHullPaint;
       ${painted ? '#define HULL_MARKINGS' : ''}
       ${shader.fragmentShader}`,
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>\n${coating}`,
        );
        shader.fragmentShader = replaceShader(
          shader.fragmentShader,
          '#include <aomap_fragment>',
          `#include <aomap_fragment>
       reflectedLight.indirectDiffuse*=crevice;
       reflectedLight.indirectSpecular*=crevice;
       reflectedLight.directDiffuse*=mix(.55,1.,crevice);
       #ifdef USE_CLEARCOAT
         clearcoatSpecularIndirect*=crevice;
       #endif`,
        );
      },
    );
  });
}

export async function loadBossTarget(id, settings = {}) {
  const file = id + (settings.quality === 'low' ? '-low' : '');
  const url = new URL(`../../assets/ships/bosses/${file}.png`, import.meta.url);
  const map = await new T.TextureLoader().loadAsync(url.href);
  map.flipY = false;
  map.anisotropy = 4;
  map.name = id + ' / armor markings and contact shading';
  let target;
  try {
    target = createBossTarget(id, settings);
    const body = target.group.children.find(
      (o) => o.userData.role === 'boss-body',
    );
    bindBossLivery(body, id, map);
    target.livery = map;
    const dispose = target.dispose;
    let disposed = false;
    target.dispose = () => {
      if (disposed) return;
      disposed = true;
      map.dispose();
      dispose();
    };
    return target;
  } catch (error) {
    target?.dispose();
    map.dispose();
    throw error;
  }
}
