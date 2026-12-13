// The pressed steel plant uses the industrial finish's two maps. Project the
// larger service panels in the part's own frame, so moving tooling keeps its
// fasteners, oil trails and chipped edges through the entire stroke.
export function bindWorksCoating(material, kind) {
  const painted = kind === 'shell';

  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    // Reuse the finish projection and triplanar weights. Keep the grain
    // registered to each moving casting as well as the painted panels.
    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nindustrialPoint=position;',
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <metalnessmap_fragment>',
      `#include <metalnessmap_fragment>
    vec2 uvPlate=iw.y>max(iw.x,iw.z) ? industrialPoint.xz :
       vec2(iw.z>iw.x ? industrialPoint.x : industrialPoint.z,industrialPoint.y);
    float soil=texture2D(industrialDetail,uvPlate/vec2(5.6,26.)).g;
    ${
      painted
        ? `
    vec2 span=vec2(11.8,7.4);
    vec2 metric=uvPlate+span*vec2(.5,.48);
    metric.x+=mod(floor(metric.y/span.y),2.)*5.9;
    vec2 footprint=max(fwidth(metric),vec2(.006));
    float px=max(footprint.x,footprint.y);
    vec2 localPlate=mod(metric,span);
    vec2 gap=min(localPlate,span-localPlate);
    vec2 seam=(1.-smoothstep(vec2(.018),vec2(.06)+footprint,gap))*min(vec2(1.),.09/footprint);
    float joint=max(seam.x,seam.y);
    float socket=length(gap-vec2(.42,.38));
    float fixing=1.-smoothstep(.125,.17+.68*px,socket);
    float steelRim=(1.-smoothstep(.06,.095+px,abs(socket-.15)))*(1.-smoothstep(.07,.32,px));
    float fastener=fixing*(1.-smoothstep(.18,.55,px));
    // A wide wash at the seams, then a much finer broken edge. Fade at
    // grazing angles so these never become a moving dotted outline.
    float runoff=1.-smoothstep(.0,1.45,min(gap.x,gap.y*.82));
    float dust=clamp(1.-detailLuma*1.4,0.,1.);
    float weather=clamp(dust*1.55+runoff*.47-soil*.40,0.,1.);
    float chips=smoothstep(.48,.79,weather+joint*.22)*(1.-smoothstep(.5,1.7,px));
    vec3 oxide=mix(vec3(.36,.22,.115),vec3(.125,.113,.106),chips);
    diffuseColor.rgb*=mix(vec3(1.),oxide,clamp(weather*.60+joint*.64+fastener*.84+chips*.48,0.,.94));
    diffuseColor.rgb+=vec3(.075,.064,.054)*steelRim;
    roughnessFactor=clamp(roughnessFactor+weather*.22+joint*.21-steelRim*.27,.26,.91);
    metalnessFactor=mix(metalnessFactor,.77,chips*.69);`
        : `
    float scale=clamp(1.0-detailLuma*2.4-soil*1.45,0.,1.);
    diffuseColor.rgb*=mix(vec3(1.23,1.21,1.2),vec3(.68,.49,.41),scale);
    roughnessFactor=clamp(roughnessFactor+scale*.15-soil*.18,.26,.89);`
    }`,
    );
  };
  material.customProgramCacheKey = () => key + '-formed-works-v1-' + kind;
}
