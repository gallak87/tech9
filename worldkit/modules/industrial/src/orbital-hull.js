// The hull builder supplies planar UVs at eight metres per repeat. Use
// derivatives for the space between plates and the narrow reflective lip.
export function bindOrbitalHull(material, { photovoltaic = false } = {}) {
  material.customProgramCacheKey = () => 'orbital-hull-v1-' + photovoltaic;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec2 hullMetres;\n' + shader.vertexShader.replace(
      '#include <uv_vertex>', '#include <uv_vertex>\n hullMetres = uv * 8.;'
    );
    shader.fragmentShader = 'varying vec2 hullMetres;\n' + shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      vec2 pitch = vec2(${photovoltaic?'2.4, 1.2':'7.2, 3.6'});
      vec2 tile = hullMetres / pitch;
      vec2 gaps = (.5-abs(fract(tile)-.5))*pitch;
      float width = max(.005,max(length(dFdx(hullMetres)),length(dFdy(hullMetres))));
      float fade = 1.-smoothstep(.35,2.1,width);
      float dist = min(gaps.x,gaps.y);
      float seal = 1.-smoothstep(.0,.075+width,dist);
      float rim = 1.-smoothstep(.0,.045+width,abs(dist-.135));
      vec3 batch = fract(floor(tile).xyx * vec3(.139,.173,.237));
      batch += dot(batch, batch.yzx + 19.19);
      float sheet = fract((batch.x+batch.y)*batch.z)-.5;
      ${photovoltaic ? `
      vec3 cell = mix(vec3(.24,.38,.64),vec3(.53,.63,.94),sheet+.5);
      diffuseColor.rgb = mix(diffuseColor.rgb*cell,vec3(.49,.39,.21),.42*seal*fade);
      `:`
      float latch = 1.-smoothstep(.045,.16+width,length(gaps-vec2(.44,.32)));
      diffuseColor.rgb *= 1.+fade*(sheet*.23-.66*seal+.31*rim-.54*latch);
      `}
      roughnessFactor = clamp(roughnessFactor+fade*(.085*sheet+.24*seal-.14*rim),.23,.98);`
    );
  };
  material.needsUpdate = true;
  return material;
}
