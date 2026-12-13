// A world-scale, non-repeating shadow and lichen layer over the two
// scales of bark. Object UVs continue to carry the finer relief.
export function applyForestPatina(
  material,
  { foliage = false, trunk = false } = {},
) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 groveP;\n' +
      shader.vertexShader
        .replace(
          '#include <project_vertex>',
          `
     vec4 stem=vec4(transformed,1.);
     #ifdef USE_INSTANCING
       stem=instanceMatrix*stem;
     #endif
     groveP=(modelMatrix*stem).xyz;
     #include <project_vertex>`,
        )
        .replace(
          '#include <fog_vertex>',
          `
     #include <fog_vertex>
     #ifdef USE_FOG
       vFogDepth*=1.-.67*smoothstep(135.,495.,groveP.y*.66+cameraPosition.y*.7);
     #endif
    `,
        );
    shader.fragmentShader =
      `varying vec3 groveP;
    float groveHash(vec2 p){
      vec3 h=fract(p.xyx*vec3(.1031,.1030,.0973));
      h+=dot(h,h.yzx+33.33);
      return fract((h.x+h.y)*h.z);
    }
    float groveNoise(vec2 p){
      vec2 a=floor(p),b=fract(p);
      b=b*b*(3.-2.*b);
      return mix(mix(groveHash(a),groveHash(a+vec2(1,0)),b.x),
        mix(groveHash(a+vec2(0,1)),groveHash(a+1.),b.x),b.y);
    }
    ` +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        foliage
          ? `
     #include <emissivemap_fragment>
     float light=groveNoise(groveP.xz*.028+groveP.y*.013);
     vec3 transmission=mix(vec3(.13,.38,.36),vec3(.59,.64,.24),light);
     totalEmissiveRadiance+=transmission*(.015+.46*diffuseColor.g);
     diffuseColor.rgb*=vec3(.88,1.03,.97);`
          : `
     #include <emissivemap_fragment>
     vec2 g=vec2(groveP.x+.7*groveP.z,groveP.y+.33*groveP.z-.19*groveP.x);
     g+=vec2(9.*groveNoise(g*.041),15.*groveNoise(g*.076));
     float wide=groveNoise(g*.03);
     float moss=wide*.5+.27*groveNoise(g*vec2(.085,.05))+.16*groveNoise(g*.47)+.07*groveNoise(g*1.13);
     float lichen=smoothstep(.49,.61,moss);
     diffuseColor.rgb*=mix(vec3(.69,.72,.8),vec3(.37,.60,.39),lichen)*(.41+.93*wide);
     totalEmissiveRadiance+=vec3(.014,.018,.021)+diffuseColor.rgb*.205+vec3(.008,.021,.013)*lichen;`,
      );
    // Thin leaves scatter light. The unattenuated grazing reflection of
    // a flat cutout would otherwise turn entire sprays into silver ribbons.
    if (foliage)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `
      #include <lights_fragment_end>
      reflectedLight.directSpecular*=.06;
      reflectedLight.indirectSpecular*=.08;
   `,
      );
    // Across the fused trunk UV charts, project the large plates along
    // the upright grain. Ease back into the sculpted UVs on the forks.
    if (trunk)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec3 n=abs(normalize(cross(dFdx(groveP),dFdy(groveP))));
      vec2 shift=vec2(.025*sin(groveP.y*.107+groveP.x*.03),0.);
      vec3 alongX=texture2D(map,groveP.zy/52.+shift).rgb;
      vec3 alongZ=texture2D(map,groveP.xy/52.+shift).rgb;
      vec3 plates=mix(alongX,alongZ,smoothstep(-.32,.32,n.z-n.x));
      diffuseColor.rgb*=mix(plates,texture2D(map,vMapUv).rgb,smoothstep(104.,167.,groveP.y));
   `,
      );
  };
  material.customProgramCacheKey = () =>
    'living-forest-patina-' + foliage + ':' + trunk;
}
