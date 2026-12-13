// Metre UVs on vertical gallery facades. Replace unresolved lights with the
// neighbourhood average rather than flickering between black and full power.
export function bindWardWindows(material, { front } = {}) {
  const key = material.customProgramCacheKey();
  const prepare = material.onBeforeCompile;
  material.customProgramCacheKey = () =>
    key + (front ? '-ward-grid-front-v1' : '-ward-windows-v1');
  material.onBeforeCompile = function (shader, renderer) {
    prepare.call(this, shader, renderer);
    if (front) {
      shader.uniforms.gridFront = front;
      shader.defines = { ...shader.defines, HYDRO_GRID: 1 };
    }
    shader.vertexShader =
      (front ? 'varying float galleryDepth;' : '') +
      'varying vec2 gallery;varying float faceWall;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      ${front ? 'galleryDepth=position.z;' : ''}
      gallery=uv;
      faceWall=1.-abs(normal.y);
    `,
      );
    shader.fragmentShader =
      (front ? 'varying float galleryDepth;uniform float gridFront;' : '') +
      'varying vec2 gallery;varying float faceWall;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
      #include <emissivemap_fragment>
      #ifdef HYDRO_GRID
      vec2 panes=gallery/vec2(5.25,4.45);
      #else
      vec2 panes=gallery/vec2(4.8,4.);
      #endif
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
      #ifdef HYDRO_GRID
        // Shared stair lights and warm groups of occupied rooms. Filter
        // mullions first and the whole room once it shrinks below a pixel.
        float restored=smoothstep(galleryDepth-90.,galleryDepth+90.,gridFront);
        float occupied=smoothstep(-.6,.52,sin(cell.y*2.17+floor(cell.x*.25)*.73));
        float volume=step(.5,seed+occupied*.22)*(.28+.72*occupied);
        float sill=smoothstep(.29,.49,delta.y);
        float mullion=1.-smoothstep(0.,.05+footprint.x,delta.x);
        float lamp=window.x*window.y*volume*(1.-.6*mullion)*(1.-sill);
        vec3 interior=mix(vec3(1.,.47,.18),vec3(.68,.73,.69),smoothstep(.78,.96,seed));
        float pane=window.x*window.y;
        float beam=1.-smoothstep(.02,.095+footprint.y,abs(delta.y-.36));
        diffuseColor.rgb*=mix(1.,mix(1.-pane*.65-.28*beam,.70,fade),faceWall);
        float lighting=(.05+.57*restored)*faceWall;
        totalEmissiveRadiance+=lighting*mix(interior*(lamp*(.26+.47*seed)+.025*volume),vec3(.074,.045,.026),fade);
      #else
        totalEmissiveRadiance+=faceWall*block*mix(glow*openPane*seed,vec3(.094,.059,.032),fade);
      #endif
    `,
      );
  };
}
