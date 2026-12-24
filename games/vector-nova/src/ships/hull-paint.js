import { Color, Vector2, Vector4 } from 'three';
import { raceStencil } from './race-stencil.js';

// Center of each mirrored stripe at the shoulder, slope along the foredeck,
// and longitudinal slash offset in metres. Keep the slash clear of the plate.
const paths = {
  kestrel: [0.88, -0.29, 1.29],
  shrike: [0.93, -0.36, 0.48],
  bastion: [1.27, -0.02, 0.26],
  needle: [0.52, -0.155, 0.48],
};

export const paintHeader = `
  uniform vec4 uPrimary, uTrim;
  uniform vec3 uPath;
  uniform vec2 uMark;
  uniform float uStripe;
  uniform sampler2D uStencil;
`;

export const paintBody = `
  vec3 baseCoat = mix(uEnamel.rgb, uPrimary.rgb, uPrimary.a);
  if (uPrimary.a + uTrim.a + uStripe > 0.) {
    // Baked factory stripes are saturated, unlike the grey technical
    // stencils. Retain enamel microvariation and existing contact shading.
    vec3 src = diffuseColor.rgb;
    float low = min(src.r, min(src.g, src.b));
    float high = max(src.r, max(src.g, src.b));
    float factoryInk = smoothstep(.08, .28, high-low);
    float enamel = smoothstep(.07,.22,high);
    vec3 freePaint = src * baseCoat / uEnamel.rgb;
    diffuseColor.rgb = mix(src,freePaint,enamel * uPrimary.a);
    vec3 trim = uStripe > .5 ? baseCoat : mix(src, uTrim.rgb, uTrim.a);
    diffuseColor.rgb = mix(diffuseColor.rgb,trim,factoryInk);

    if (uStripe > 1.5) {
      float x = abs(sheet.x);
      float d = uStripe < 2.5
        ? x - (uPath.x + max(sheet.y, 0.) * uPath.y)
        : sheet.y - x * .77 - uPath.z;
      float width = uStripe < 2.5 ? .078 : .19;
      float edge = min(abs(d) - width, abs(d - 1.84*width) - .33*width);
      float aa = max(.001, fwidth(d)*.52);
      if (!(uFin.x > 0. && sheet.y > 2. && x > 1.))
        diffuseColor.rgb = mix(diffuseColor.rgb, uTrim.rgb,
          1. - smoothstep(-aa,aa,edge));
    }
  }
`;

// Cover the factory badge with a race number on the starboard shoulder and
// fins. The port shoulder has its own decal, clear of the pilot's plate.
export const paintMarks = `
  vec2 port = sheet - vec2(-uPanel.x,uPanel.y);
  bool onPort = uMark.y > 0. && all(lessThan(abs(port), uPanel.zw*.5));
  vec2 markUv = .5 + (onPort ? port / uPanel.zw : pos / span);
  markUv.x = .5 * (markUv.x + (onPort ? 1. : 0.));
  vec2 dxMark = dFdx(markUv), dyMark = dFdy(markUv);
  if (onPort || (onPlate && uMark.x > 0.)) {
    float coverage = textureGrad(uStencil, markUv, dxMark, dyMark).a;
    float luma = dot(baseCoat, vec3(.213,.715,.072));
    vec3 ink = luma > .23 ? vec3(.009,.014,.020) : vec3(.88,.90,.95);
    diffuseColor.rgb = mix(baseCoat,ink,coverage);
    onPlate = true;
  }
`;

function finishMaterial(material) {
  const { roughness, metalness, clearcoat, clearcoatRoughness } = material;
  const original = { roughness, metalness, clearcoat, clearcoatRoughness };
  const matte = {
    roughness: 2.6 * roughness,
    metalness: 0.05,
    clearcoat: 0.045,
    clearcoatRoughness: 0.65,
  };
  const metallic = {
    roughness: 0.9 * roughness,
    metalness: 0.84,
    clearcoat: 0.64,
    clearcoatRoughness: 0.14,
  };
  const finishes = { ceramic: original, matte, metallic };
  return (finish) => Object.assign(material, finishes[finish]);
}

export function createHullPaint(materials, id) {
  const trim = materials.find((m) => /_(accent|Vermilion)$/.test(m.name));
  const originalTrim = trim?.color.clone() ?? new Color();
  const applyFinish = materials
    .filter((m) => /_(Ceramic|CeramicService|accent|Vermilion)$/.test(m.name))
    .map(finishMaterial);
  const primary = new Vector4(0, 0, 0, 0);
  const secondary = new Vector4(0, 0, 0, 0);
  const flags = new Vector2();
  const stencil = { value: null };
  const stripe = { value: 0 };
  let number = null,
    decal = 'none';
  return {
    uniforms: {
      uPrimary: { value: primary },
      uTrim: { value: secondary },
      uStripe: stripe,
      uPath: { value: paths[id] },
      uStencil: stencil,
      uMark: { value: flags },
    },
    update(style) {
      for (const apply of applyFinish) apply(style.finish);
      const base = new Color(style.primary ?? 0xffffff);
      const accent = style.secondary
        ? new Color(style.secondary)
        : originalTrim;
      primary.set(base.r, base.g, base.b, style.primary ? 1 : 0);
      secondary.set(accent.r, accent.g, accent.b, style.secondary ? 1 : 0);
      if (style.stripe === 'none') trim?.color.set(style.primary ?? 0xbabdc0);
      else trim?.color.copy(accent);
      stripe.value = ['factory', 'none', 'twin', 'slash'].indexOf(style.stripe);
      if (style.number === number && style.decal === decal) return;
      number = style.number;
      decal = style.decal;
      const previous = stencil.value;
      stencil.value = raceStencil(previous, number, decal);
      if (!stencil.value) previous?.dispose();
      flags.set(number == null ? 0 : 1, decal === 'none' ? 0 : 1);
    },
    dispose() {
      stencil.value?.dispose();
      stencil.value = null;
    },
  };
}
