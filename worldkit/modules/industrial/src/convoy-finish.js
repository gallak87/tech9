import { bindConvoyHull } from './convoy-hull.js';

// A drum retains its turning axis in industrialCoord, even after packing.
// Vary the oxide and polish axially so every annular band wraps continuously.
const latheWear = `
 float station=industrialLocal.y;
 float radius=length(industrialLocal.xz);
 float machiningAA=max(.002,fwidth(station));
 float seam=abs(mod(station+11.,22.)-11.);
 float gasket=1.-smoothstep(1.14,2.95+machiningAA,seam);
 float burnish=smoothstep(2.,5.,seam)*(1.-smoothstep(6.,10.9,seam));
 float grease=industrialNoise(vec2(station*.68,radius*.72));
 float latheMark=sin(station*4.21)*(1.-smoothstep(.18,.69,machiningAA));
 float oxidation=clamp(grease*.69+gasket*.67+detailLuma*.57-.4*burnish,0.,1.);
 diffuseColor.rgb*=mix(vec3(1.15,1.21,1.24),vec3(.39,.27,.17),oxidation);
 diffuseColor.rgb*=1.+latheMark*.13;
 roughnessFactor=clamp(roughnessFactor+.31*oxidation-.11*burnish,.22,.73);
`;

function required(source, token, replacement) {
  if (!source.includes(token))
    throw new Error('Shader patch anchor not found: ' + token);
  return source.replaceAll(token, replacement);
}

/** Project the shared industrial maps in moving assembly space. */
export function bindConvoyPart(material, finish, kind) {
  if (!finish) return;
  finish.bind(material, kind, 'part');
  const compile = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    if (kind === 'machined') {
      const anchor = '#include <metalnessmap_fragment>';
      shader.fragmentShader = required(
        shader.fragmentShader,
        anchor,
        anchor + latheWear,
      );
      return;
    }
    shader.fragmentShader = required(
      shader.fragmentShader,
      'texture2D(industrialDetail,vec2(industrialLocal.y,length(industrialLocal.xz))/3.).rgb',
      '(texture2D(industrialDetail,industrialLocal.yz/7.).rgb*iw.x+texture2D(industrialDetail,industrialLocal.xz/7.).rgb*iw.y+texture2D(industrialDetail,industrialLocal.xy/7.).rgb*iw.z)',
    );
    if (kind === 'shell')
      shader.fragmentShader = required(
        shader.fragmentShader,
        'industrialPoint.xz*.015',
        'industrialLocal.xz*.015',
      );
  };
  material.customProgramCacheKey = () => key + '-convoy-part-v1';
}

const surfaces = {
  shell: 'armour',
  steel: null,
  dark: 'machinery',
  cast: 'alloy',
  machined: null,
  amber: 'freight',
};
export function bindConvoyMachinery(materials, finish) {
  if (!finish) return;
  for (const [kind, surface] of Object.entries(surfaces)) {
    const material = materials[kind];
    bindConvoyPart(material, finish, kind);
    if (surface) bindConvoyHull(material, surface);
  }
}
