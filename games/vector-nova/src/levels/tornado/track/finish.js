import { createAsphalt } from '../../halcyon/track/asphalt.js';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';

// All paint is filtered in surface metres. Avoid coplanar stripes or quads
// that cut the road as the cross-slope changes through the switch.
export function highwayFinish(renderer, track) {
  const pavement = createAsphalt(renderer, track.width, {
    label: 'Tornado Alley',
    moisture: 0.84,
    dryRoughness: 0.73,
  });
  const mat = pavement.material;
  mat.normalScale.set(1.24, 1.24);
  mat.envMapIntensity = 1.03;
  const stations = track.jumps.map((j) => [j.takeoff, j.landingStart]);
  appendShaderPatch(mat, '/county-19-v2', (shader) => {
    shader.uniforms.lips = { value: new Float32Array(stations.flat()) };
    shader.fragmentShader =
      `
 uniform vec2 lips[3];
 float band(float delta,float w){
   float aa=max(.008,.65*fwidth(delta));
   return 1.-smoothstep(w-aa,w+aa,abs(delta));
 }
 ` + shader.fragmentShader;
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <roughnessmap_fragment>',
      `
   #include <roughnessmap_fragment>
   float x=roadMetres.x-24.,across=abs(x),s=roadMetres.y;
   float edge=24.-across;
   float wear=asphaltNoise(roadMetres*vec2(8.0,2.3))*.4+asphaltNoise(roadMetres*vec2(1.8,.94))*.6;
   float abrasion=mix(.28,.9,smoothstep(.14,.56,wear));
   float yellow=band(across-.46,.207);
   float seam=band(abs(across-10.)-.12,.033);
   float safety=band(edge-2.45,.33)*band(mod(s,1.16)-.58,.19)*(1.-smoothstep(.25,1.5,fwidth(s)));
   float stripe=band(edge-1.65,.22);
   float joint=band(edge-.82,.05);
   float launch=0.,catchPaint=0.;
   for(int i=0;i<3;i++){
     float left=lips[i].x-s,land=s-lips[i].y;
     float tip=left-.38*across;
     float chevrons=max(max(band(tip-7.,1.2),band(tip-17.,1.2)),band(tip-27.,1.2));
     launch+=max(band(left-1.,1.),chevrons*smoothstep(4.,5.,across)*smoothstep(2.,3.,edge));
     float stripeRow=mod(floor(x/3.)+floor(land/3.),2.);
     catchPaint+=step(0.,land)*step(land,12.)*(.32+.6*stripeRow);
   }
   // Use a second scale of the scan for aggregate under broken ribbons
   // of water. Wheel tracks leave two smoother lines in each lane.
   vec2 grainUV=roadMetres*vec2(.074,.062);
   vec3 aggregate=texture2D(map,grainUV).rgb;
   vec3 chips=texture2D(map,roadMetres*.147).rgb;
   float fleck=clamp((aggregate.g+chips.r)*3.8,0.,1.);
   float pair=abs(mod(across,10.)-5.);
   float tracks=1.-smoothstep(.38,.96,abs(pair-1.52)+.4*(wear-.5));
   float spray=asphaltNoise(roadMetres*vec2(1.62,.24));
   float sheet=smoothstep(.2,.91,asphaltWet+.25*(spray-.55)-.39*(fleck-.45));
   float repairs=band(mod(s,62.)-31.,.072);
   float paint=max(max(yellow,stripe),max(catchPaint,launch));
   float shade=1.-smoothstep(0.,4.8,edge);
   diffuseColor.rgb*=vec3(.87,1.04,1.24)*(.74+.55*fleck)*(.93+spray*.18);
   diffuseColor.rgb*=max(.19,1.-.61*shade-.47*joint-.33*repairs-.36*seam-.32*safety-.18*tracks);
   abrasion*=clamp(.58+fleck,.22,1.);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.96,.47,.027),max(yellow*abrasion,launch*.95));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.78,.65),max(catchPaint,stripe*abrasion*.8));

   // A broken golden reflection falls inboard of each rail lamp.
   float bend=asphaltNoise(roadMetres*vec2(.66,2.8));
   float longitudinal=mod(s-5.,28.)-14.;
   float flare=exp(-abs(longitudinal+.16+2.2*edge+3.*bend)*.42)*exp(-edge*.44);
   totalEmissiveRadiance+=vec3(1.,.32,.028)*(flare*asphaltWet*(.52+bend)+launch*.22+catchPaint*.25+yellow*.1);
 `,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <normal_fragment_maps>',
      `
   #include <normal_fragment_maps>
   #ifdef USE_NORMALMAP_TANGENTSPACE
    vec3 pits=texture2D(normalMap,grainUV).xyz*2.-1.;
    vec2 grit=pits.xy*(.88-.59*sheet)+mapN.xy*(.87-.44*sheet);
    normal=normalize(tbn*vec3(grit*(1.-.36*paint),1.));
   #endif
   roughnessFactor=clamp(mix(roughnessFactor,.49-.32*sheet,.55)
       +.27*(fleck-.5)+.093*spray-.031*tracks+.19*(safety+repairs),.128,.84);
   roughnessFactor=mix(roughnessFactor,.43,.8*paint);
    `,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <opaque_fragment>',
      `
    // Compress the solar glint without flattening the darker wet areas.
    // Retain the double centre line through a backlit crest.
    vec3 glint=totalSpecular*mix(vec3(.73,.84,.96),vec3(.39),paint);
    float energy=max(glint.r,max(glint.g,glint.b));
    outgoingLight=totalDiffuse+totalEmissiveRadiance+glint/(1.+energy*(.58+.83*paint));
    #include <opaque_fragment>
    `,
    );
  });
  // Two scales of the same scan run across the full screen. Filtering
  // the packed masks at four taps leaves the aggregate's normal map intact.
  const ready = pavement.ready;
  pavement.ready = ready.then(() => {
    for (const tex of [mat.map, mat.roughnessMap])
      if (tex) tex.anisotropy = Math.min(4, tex.anisotropy);
  });
  return pavement;
}
