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
  mat.normalScale.set(0.52, 0.52);
  mat.envMapIntensity = 1.42;
  const stations = track.jumps.map((j) => [j.takeoff, j.landingStart]);
  appendShaderPatch(mat, '/county-19-v1', (shader) => {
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
   float yellow=band(across-.44,.17);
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
   float shade=1.-smoothstep(0.,2.8,edge);
   diffuseColor.rgb*=1.-.48*shade-.34*joint;
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.96,.47,.027),max(yellow*abrasion,launch*.95));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.78,.65),max(catchPaint,stripe*abrasion*.8));
   roughnessFactor=mix(roughnessFactor,.32,max(launch,max(catchPaint,stripe*.35)));
   // A broken golden reflection falls inboard of each rail lamp.
   float bend=asphaltNoise(roadMetres*vec2(.66,2.8));
   float longitudinal=mod(s-5.,28.)-14.;
   float flare=exp(-abs(longitudinal+.16+2.2*edge+3.*bend)*.42)*exp(-edge*.44);
   totalEmissiveRadiance+=vec3(1.,.32,.028)*(flare*asphaltWet*(.1+bend)+launch*.22+catchPaint*.25);
 `,
    );
  });
  return pavement;
}
