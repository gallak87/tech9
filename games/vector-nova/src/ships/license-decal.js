import { SRGBColorSpace, TextureLoader, Vector2, Vector4 } from 'three';
import { licenseBadge } from '../progression/license-badge.js';
import { appendShaderPatch, replaceShader } from '../renderer/shader-patch.js';

// Centres and full print sizes in the metre grids of kestrel/finish.py and
// fleet_finish.py. The fins have their own rotated UV islands. Bastion has
// no numbered fins. Leave the small manufacturer labels below the panels.
const plates = {
  kestrel: { panel: [0.818, 1.215, 0.45, 0.43], fin: [1.35, 2.55] },
  shrike: { panel: [1.365, 0.27, 0.42, 0.34], fin: [1.691, 2.5] },
  bastion: { panel: [1.28, -0.528, 0.56, 0.44] },
  needle: { panel: [0.765, -0.965, 0.46, 0.33], fin: [1.654, 2.451] },
};

// Replace the print beneath the original vertex contact shading and clear
// coat. The old ink was baked into the roughness and normal maps as well.
const print = `
  vec2 sheet = (vMapUv - vec2(.5, uSheet.z)) * uSheet.xy;
  vec2 pos = sheet - uPanel.xy;
  vec2 span = uPanel.zw;
  if (uFin.x > 0. && sheet.y > 2.) {
    pos = vec2((uFin.y - sheet.y) * sign(sheet.x), uFin.x - abs(sheet.x));
    span = vec2(.235, .175);
  }
  bool onPlate = all(lessThan(abs(pos), span * .5));
  vec2 badgeUv = .5 + pos * max(uAspect / span.x, 1. / span.y)
                          / vec2(max(uAspect, .01), 1.) * 1.04;
  vec2 dxBadge = dFdx(badgeUv), dyBadge = dFdy(badgeUv);
  if (onPlate) {
    diffuseColor.rgb = uEnamel.rgb;
    if (uAspect > 0. && all(lessThan(abs(badgeUv - .5), vec2(.5)))) {
      vec4 badge = textureGrad(uBadge, badgeUv, dxBadge, dyBadge);
      diffuseColor.rgb = mix(diffuseColor.rgb, badge.rgb, badge.a);
    }
  }
`;

function bind(material, id, texture, aspect) {
  const { panel, fin = [0, 0] } = plates[id];
  const kestrel = id === 'kestrel';
  const uniforms = {
    uSheet: { value: kestrel ? [3.6, -5.75, 0.67] : [4.4, -7.2, 0.5] },
    uPanel: { value: new Vector4(...panel) },
    uFin: { value: new Vector2(...fin) },
    uEnamel: {
      value: kestrel
        ? [0.495, 0.502, 0.498, 0.23]
        : [0.471, 0.488, 0.498, 0.258],
    },
    uBadge: texture,
    uAspect: aspect,
  };
  appendShaderPatch(material, '/license-decal', (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = replaceShader(
      `uniform sampler2D uBadge;
       uniform float uAspect;
       uniform vec3 uSheet;
       uniform vec4 uPanel, uEnamel;
       uniform vec2 uFin;
       ${shader.fragmentShader}`,
      '#include <map_fragment>',
      `#include <map_fragment>\n${print}`,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <clearcoat_normal_fragment_maps>',
      `#include <clearcoat_normal_fragment_maps>
       if (onPlate) {
         roughnessFactor = uEnamel.a;
         normal = nonPerturbedNormal;
         #ifdef USE_CLEARCOAT
           clearcoatNormal = nonPerturbedNormal;
         #endif
       }`,
    );
  });
}

// createShip owns the cloned materials. Only this texture belongs to the
// decal. Promotions swap its uniform without recompiling the hull shader.
export async function createLicenseDecal(materials, id, tier) {
  const paint = [...materials].find(
    (m) => m.map && m.name.endsWith('_Ceramic'),
  );
  const texture = { value: null };
  // A zero aspect skips the sampler for blank catalogue stills, even when
  // a renderer supplies an opaque default texture for null sampler values.
  const aspect = { value: 0 };
  let current,
    generation = 0,
    disposed = false;
  async function setTier(next) {
    if (!paint || disposed || !next || next === 'demo') return;
    const token = ++generation;
    if (current === next) return;
    let map = null;
    if (next !== 'blank') {
      try {
        map = await new TextureLoader().loadAsync(licenseBadge(next));
      } catch (cause) {
        if (disposed || token !== generation) return;
        throw new Error(`Could not load the ${next} license badge.`, { cause });
      }
    }
    if (disposed || token !== generation) {
      map?.dispose();
      return;
    }
    if (!current) bind(paint, id, texture, aspect);
    if (map) {
      map.colorSpace = SRGBColorSpace;
      map.flipY = false;
      map.anisotropy = 4;
    }
    aspect.value = map ? map.image.width / map.image.height : 0;
    texture.value?.dispose();
    texture.value = map;
    current = next;
  }
  await setTier(tier);
  return {
    setTier,
    dispose() {
      disposed = true;
      texture.value?.dispose();
      texture.value = null;
    },
  };
}
