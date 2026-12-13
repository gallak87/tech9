import * as T from 'three';
// The cut faces have no useful longitudinal UVs across a turn. Sample a
// continuous 3D field in object space to carry the growth layers around it.
const rings = `
varying vec3 bole;
uniform sampler2D plates;
varying float reflected;
float grain(vec3 p){
  float a = texture2D(plates,p.xy).r;
  float b = texture2D(plates,p.zy+vec2(0.23,0.51)).r;
  return a+b-1.;
}
`;

/** The caller owns both the returned clone and the borrowed tiling height map. */
export function createHeartwoodMaterial({ wood, relief }) {
  const material = wood.clone();
  material.name = 'Living Forest / cut heartwood and sap pockets';
  material.color.set('#8a624a');
  material.bumpScale = 0.34;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.plates = { value: relief };
    shader.vertexShader =
      'varying vec3 bole; varying float reflected; attribute float foxfire;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
     bole=transformed;reflected=foxfire;`,
      );
    shader.fragmentShader =
      rings +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
     vec3 p=bole;
     float fluting=grain(p*vec3(.009,.005,.009));
     float grainFine=grain(p*vec3(.045,.015,.045));
     float curl=sin(p.x*.083+p.z*.039+sin(p.y*.055))+.63*sin(.123*p.z-.075*p.y);
     float depth=length(p.xz)+curl*2.34+sin(p.y*.15+curl)*.54;
     float growth=depth*.52+p.y*.076+fluting*1.85+grainFine*.28;
     float w=max(.015,fwidth(growth));
     float gap=abs(fract(growth)-.5);
     float ring=(1.-smoothstep(.026,.038+w,gap))*(1.-smoothstep(.045,.32,w));
     float shade=.68+.23*sin(depth*.76+p.y*.11+fluting*3.)+.16*sin(growth*3.14)+.64*fluting+.48*grainFine;
     float sap=smoothstep(.32,1.6,curl*.65+sin(p.y*.22+p.z*.041)+fluting*2.2);
     float pulse=.5+.5*sin(p.z*.052+p.x*.048+1.2*curl);
     vec3 bounce=mix(vec3(.043,.049,.068),vec3(.24,.084,.03),pulse);
     vec3 timber=bounce*clamp(shade,.12,1.46)*(.53+1.25*diffuseColor.r)*(1.-.58*ring);
     totalEmissiveRadiance=timber*(1.-.69*reflected)+vec3(.008,.084,.062)*reflected*(.12+clamp(.55+grainFine+fluting,.06,.98))+vec3(1.,.34,.046)*sap*(.048+ring*.46);
   `,
      );
  };
  material.customProgramCacheKey = () => 'living-forest-heartwood-1';
  return material;
}

// Bake a soft local response into the existing wall vertices, avoiding a
// per-pixel light loop or independent halos that show through the tree.
export function bakeFoxfire(shell, sites) {
  const p = shell.geometry.attributes.position;
  const field = new Float32Array(p.count);
  const v = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(shell.matrixWorld);
    for (const { point, radius } of sites) {
      const d2 = v.distanceToSquared(point) + 1.8 * (v.y - point.y) ** 2;
      const falloff = 1 - d2 / ((8 + 2 * Math.sin(point.z)) * radius * radius);
      if (falloff > 0)
        field[i] = Math.max(
          field[i],
          falloff * falloff * (1 - 0.87 * falloff ** 5),
        );
    }
  }
  shell.geometry.setAttribute('foxfire', new T.BufferAttribute(field, 1));
}
