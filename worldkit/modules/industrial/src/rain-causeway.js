// Wet aggregate, patched paving runs and local lantern reflections on a
// swept road. roadCoord is (chainage, signed lateral) in metres. The caller
// supplies its PBR scan, lamp pitch and cross section. On independent spans,
// postRange holds the first and last lamp indices and both lip stations in m.
export function bindRainCauseway(
  material,
  { width, lanes, pitch, first, height, offset, bounded = false },
) {
  const prepare = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '-rain-causeway-v2-' + bounded;
  material.onBeforeCompile = function (shader, renderer) {
    prepare.call(this, shader, renderer);
    Object.assign(shader.uniforms, {
      apronHalf: { value: width / 2 },
      lanePitch: { value: (width - 4) / lanes },
      postPitch: { value: pitch },
      firstPost: { value: first },
      postHeight: { value: height },
      postOffset: { value: offset },
    });
    shader.vertexShader =
      (bounded ? 'attribute vec4 postRange; varying vec4 limits;\n' : '') +
      'attribute vec2 roadCoord; varying vec2 paving;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\npaving=roadCoord.yx;' +
          (bounded ? 'limits=postRange;' : ''),
      );
    shader.fragmentShader =
      `
      ${bounded ? '#define BOUNDED_CAUSEWAY\nvarying vec4 limits;' : ''}
      varying vec2 paving;
      uniform float apronHalf,lanePitch,postPitch,firstPost,postHeight,postOffset;
      float toPost(float s){
        float along=s-firstPost;
        float index=floor(along/postPitch+.5);
        ${bounded ? 'index=clamp(index,limits.x,limits.y);' : ''}
        return along-index*postPitch;
      }
      float tarHash(vec2 p){
        vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float tarNoise(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(tarHash(i),tarHash(i+vec2(1,0)),f.x),mix(tarHash(i+vec2(0,1)),tarHash(i+1.),f.x),f.y);
      }
      float paintLine(float d,float radius,float pixel){
        float w=max(pixel*.5,.001);
        return (1.-smoothstep(max(0.,radius-w),radius+w,abs(d)))*min(1.,radius/w);
      }
      ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 metres=paving+vec2(apronHalf,0.);
      vec2 pixel=fwidth(paving);
      float edge=apronHalf-abs(paving.x);
      float closeUp=1.-smoothstep(.15,1.55,pixel.y);
      float streak=tarNoise(metres*vec2(.83,.15));
      float ripples=mix(.5,tarNoise(metres*vec2(3.7,1.4)),closeUp);
      float patches=tarNoise(metres*vec2(.25,.21));
      float pool=smoothstep(.28,.82,streak*.32+patches*.52+ripples*.16);
      float runoff=1.-smoothstep(.8,4.3,edge);
      float wet=clamp(.23+.66*pool+.27*runoff,0.,1.);
      vec2 cell=vec2(5.5,49.);
      vec2 cut=mod(metres,cell);
      float age=tarHash(floor(metres/cell));
      float joint=min(cut.x,cell.x-cut.x);
      float breakLine=paintLine(joint,.041,pixel.x);
      float repair=min(cut.y,cell.y-cut.y);
      float bond=paintLine(repair,.056,pixel.y);
      float laneEdge=mod(metres.x-2.+lanePitch*.5,lanePitch)-lanePitch*.5;
      float lane=paintLine(laneEdge,.115,pixel.x)*paintLine(mod(paving.y,14.)-7.,2.24,pixel.y)
        *smoothstep(2.3,3.5,edge)*mix(.4,.85,ripples);
      float stripe=paintLine(edge-1.625,.17,pixel.x)*mix(.63,.89,ripples);
      float shoulder=paintLine(edge-.62,.12,pixel.x)*paintLine(mod(paving.y,6.)-3.,1.85,pixel.y);
      vec3 pavingColor=diffuseColor.rgb*vec3(1.22,1.72,2.05);
      pavingColor*=mix(.90,1.12,age)*(1.-.30*breakLine-.43*bond-.18*wet);
      diffuseColor.rgb=mix(pavingColor,vec3(.72,.79,.78),max(lane,stripe));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.88,.45,.12),shoulder*.86);
      #ifdef BOUNDED_CAUSEWAY
        // A flush seal with recessed terminal lights at either shoulder.
        // Amber precedes an open drop, ivory picks out the receiving slab.
        vec2 lip=vec2(paving.y-limits.z,limits.w-paving.y);
        float nearLip=min(lip.x,lip.y);
        float seal=paintLine(nearLip-1.46,1.38,pixel.y);
        float housing=paintLine(edge-3.2,2.95,pixel.x);
        float rib=paintLine(mod(edge,1.45)-.725,.55,pixel.x);
        float marker=paintLine(nearLip-1.18,.48,pixel.y)*rib*housing;
        vec3 lampTint=lip.x<lip.y ? vec3(.74,.93,1.) : vec3(1.,.42,.055);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.038,.046,.05),.82*seal);
        diffuseColor.rgb=mix(diffuseColor.rgb,lampTint,marker);
      #endif
    `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
      #include <roughnessmap_fragment>
      float grit=roughnessFactor;
      roughnessFactor=clamp(mix(.62,.255,wet)+.085*(grit-.5)+.04*(age-.5)+max(lane,stripe)*.23+bond*.08,.235,.81);
    `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `
      #include <emissivemap_fragment>
      #ifdef BOUNDED_CAUSEWAY
        totalEmissiveRadiance+=lampTint*marker*2.2;
      #endif
      // Reconstruct the road axes in view space. Intersect the reflected
      // sightline with the actual lantern elevation, including on a roll.
      vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
      vec2 sx=dFdx(paving),sy=dFdy(paving);
      vec3 side=dx*sy.y-dy*sx.y, along=dy*sx.x-dx*sy.x;
      float orient=sign(sx.x*sy.y-sx.y*sy.x);
      vec3 ray=reflect(-normalize(vViewPosition),normalize(cross(dx,dy)));
      vec2 heading=orient*vec2(dot(ray,normalize(side)),dot(ray,normalize(along)));
      float climb=max(.10,dot(ray,normalize(cross(dx,dy))));
      vec2 hit=paving+heading*(postHeight/climb);
      float lateral=abs(hit.x)-postOffset;
      float longitudinal=toPost(hit.y);
      float haze=1.+(1.-wet)*1.4;
      vec2 delta=vec2(lateral*.27,longitudinal*.114)/haze;
      float gleam=1./(1.+dot(delta,delta));
      float warm=gleam*gleam*(.32+wet*1.3)*mix(.26,1.25,ripples)*closeUp;
      float lampDistance=abs(toPost(paving.y));
      float wall=exp(-.15*edge-.004*lampDistance*lampDistance);
      totalEmissiveRadiance+=vec3(1.,.54,.18)*(.28*warm+.09*wall);
    `,
      )
      .replace(
        '#include <lights_fragment_end>',
        `
      #include <lights_fragment_end>
      // Compress grazing-angle sun glints without flattening the diffuse
      // scan, painted lines or the reflection of the amber lanterns.
      vec3 spec=reflectedLight.directSpecular;
      float peak=max(spec.r,max(spec.g,spec.b));
      reflectedLight.directSpecular=spec/(1.+peak*2.65);
    `,
      );
  };
}
