import { MeshPhysicalMaterial, FrontSide } from 'three';

// UVs measure one laminate panel. A buried edge seal and a narrow silver
// return share the running surface, so they cannot flicker against a decal.
export function createStructuralGlass({ outer = false, solid = false } = {}) {
  const material = new MeshPhysicalMaterial({
    name: outer
      ? 'Structural polymer / outer skin'
      : 'Structural polymer / laminated running face',
    color: solid ? '#8cabb4' : '#6fa4ae',
    roughness: 0.22,
    metalness: 0,
    transparent: !solid,
    opacity: solid ? 1 : outer ? 0.11 : 0.225,
    depthWrite: solid,
    side: FrontSide,
    ior: 1.46,
    specularIntensity: 0.72,
    clearcoat: 0.34,
    clearcoatRoughness: 0.23,
    emissive: '#315c63',
    emissiveIntensity: 0.2,
  });
  if (outer || solid) return material;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 laminateUv;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nlaminateUv=uv;',
      );
    shader.fragmentShader =
      'varying vec2 laminateUv;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec2 cell=abs(fract(laminateUv+.5)-.5);
      vec2 pixel=max(fwidth(laminateUv),vec2(.0001));
      vec2 feather=1.-smoothstep(vec2(.024),vec2(.115),pixel);
      vec2 joint=(1.-smoothstep(vec2(.008,.004),vec2(.008,.004)+pixel,cell))*feather;
      vec2 lip=(1.-smoothstep(vec2(.002,.001),vec2(.002,.001)+pixel,abs(cell-vec2(.013,.006))))*feather;
      float fillet=max(lip.x,lip.y*.68);
      float seal=max(joint.x,joint.y*.75);
      float angle=1.-clamp(abs(dot(normalize(vNormal),normalize(vViewPosition))),0.,1.);
      float glancing=angle*angle;
      float sheen=pow(max(1.-cell.x*2.,0.),5.)*(1.-smoothstep(.03,.16,pixel.x));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.034,.09,.12),seal);
      diffuseColor.rgb+=vec3(.42,.59,.61)*(fillet+sheen*.22);
      diffuseColor.a=min(.86,diffuseColor.a+.24*glancing+.115*sheen+.48*seal+.4*fillet);
      `,
      );
  };
  material.customProgramCacheKey = () => 'worldkit-structural-glass-v1';
  return material;
}
