// Metre UVs on vertical gallery facades. Replace unresolved lights with the
// neighbourhood average rather than flickering between black and full power.
export function bindWardWindows(material) {
  const key = material.customProgramCacheKey();
  const prepare = material.onBeforeCompile;
  material.customProgramCacheKey = () => key + '-ward-windows-v1';
  material.onBeforeCompile = function (shader, renderer) {
    prepare.call(this, shader, renderer);
    shader.vertexShader =
      'varying vec2 gallery;varying float faceWall;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      gallery=uv;
      faceWall=1.-abs(normal.y);
    `,
      );
    shader.fragmentShader =
      'varying vec2 gallery;varying float faceWall;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
      #include <emissivemap_fragment>
      vec2 panes=gallery/vec2(4.8,4.);
      vec2 cell=floor(panes);
      vec3 key=fract(cell.xyx*vec3(.1031,.11369,.13787));
      key+=dot(key,key.yzx+19.19);
      float seed=fract((key.x+key.y)*key.z);
      vec2 footprint=fwidth(panes);
      vec2 delta=abs(fract(panes)-.5);
      vec2 window=1.-smoothstep(vec2(.33,.28)-footprint*.5,vec2(.33,.28)+footprint*.5+1.e-5,delta);
      float openPane=window.x*window.y*step(.5,seed);
      vec3 glow=mix(vec3(.95,.4,.12),vec3(.81,.81,.65),step(.85,seed));
      float fade=smoothstep(.28,1.15,max(footprint.x,footprint.y));
      float block=.12+.18*smoothstep(-.65,.54,sin(cell.x*.51+floor(cell.y*.21)));
      totalEmissiveRadiance+=faceWall*block*mix(glow*openPane*seed,vec3(.094,.059,.032),fade);
    `,
      );
  };
}
