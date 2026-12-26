import { SHOULDER_START, VANE_OFFSET } from './solids.js';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';

// Only the curved running surface has deck coordinates. Trace a reflected
// ray to the two nearby ceramic baffles in its local tangent plane. The
// scene probe covers distant forms, this resolves the near-field parallax.
export function finishRunningSurface(material) {
  appendShaderPatch(material, '/saffron-polish-v4', (shader) => {
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      vec2 brushing=vec2(vDeckMetres.x*.12,vDeckMetres.y*4.);
      float brush=gNoise(vec3(brushing,warped*2.))-.5;
      float clarity=1.-smoothstep(.25,2.4,deckPixel.y);
      float edgeRise=smoothstep(14.,25.,lateral);
      float guide=jointCoverage(lateral-${SHOULDER_START - 0.57},.095,deckPixel.y);
      float edgeLight=jointCoverage(lateral-${SHOULDER_START - 0.91},.32,deckPixel.y);
      float rim=jointCoverage(lateral-${SHOULDER_START - 0.32},.085,deckPixel.y);
      float expansion=jointCoverage(mod(vDeckMetres.x-5.+8.,16.)-8.-.13,.08,deckPixel.x);
      float borders=jointCoverage(abs(lateral-8.8)-.12,.065,deckPixel.y);
      float boundary=jointCoverage(lateral-8.8,.125,deckPixel.y);
      diffuseColor.rgb*=1.+.22*brush*clarity+.09*skin+.24*expansion+.23*borders-.49*boundary;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.30,.074),.25*edgeRise+rim*.6);
      diffuseColor.rgb*=1.-.52*edgeLight;`,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <lights_physical_fragment>',
      `roughnessFactor=clamp(.145+haze*.069+(.09*brush+.045*skin)*clarity+.04*vein,.12,.32);
      // The windward face pitches straight into the sun. A more deeply
      // etched finish spreads its reflection as the road rolls overhead.
      float windward = smoothstep(7640.,8100.,vDeckMetres.x)
                    * (1.-smoothstep(8700.,9070.,vDeckMetres.x));
      roughnessFactor+=.094*windward;
      #include <lights_physical_fragment>`,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <opaque_fragment>',
      `vec3 sight=normalize(vViewPosition);
      vec2 ds=vec2(dFdx(vDeckMetres.x),dFdy(vDeckMetres.x));
      vec2 dl=vec2(dFdx(vDeckMetres.y),dFdy(vDeckMetres.y));
      float orientation=sign(ds.x*dl.y-ds.y*dl.x);
      vec3 forwardAxis=normalize(dx*dl.y-dy*dl.x)*orientation;
      vec3 sideAxis=normalize(dy*ds.x-dx*ds.y)*orientation;
      vec3 reflected=reflect(-sight,normal);
      float crossRay=dot(reflected,sideAxis);
      float reach=(${VANE_OFFSET}-sign(crossRay)*vDeckMetres.y)/max(.04,abs(crossRay));
      float height=reach*max(0.,dot(reflected,normal));
      float station=vDeckMetres.x+reach*dot(reflected,forwardAxis);
      float channel=abs(mod(station-5.+8.,16.)-8.);
      float blur=min(1.,.12+.017*reach+.45*fwidth(height));
      float enamel=1.-smoothstep(.27,.72+blur,min(abs(height-.96),abs(height-2.1)));
      float span=1.-smoothstep(5.6,6.9+blur,channel);
      float post=1.-smoothstep(.19,.52+blur,abs(channel-3.8));
      float factor=(1.-smoothstep(26.,73.,reach))*(1.-smoothstep(2.5,3.6+blur,height));
      vec3 baffle=mix(vec3(.055,.029,.017),vec3(.68,.51,.32),enamel*span*(1.-post));
      outgoingLight=mix(outgoingLight,baffle,.37*factor*clarity);
      float glint=guide*.74+edgeLight*.23+.09*exp(-abs(lateral-${SHOULDER_START - 0.6})*1.3);
      outgoingLight+=vec3(1.,.48,.093)*glint*(.9+.17*brush);
      // Compress the combined sky, sun and coat on steeply banked pads.
      float crest=max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);
      float excess=max(0.,crest-.39);
      outgoingLight*=min(1.,(.39+excess/(1.+excess/.36))/max(crest,.0001));
      float peak=max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);
      outgoingLight*=mix(1.,1./(1.+1.9*peak),windward);
      // Dark seats and inset gold ferrules trace each shoulder in the sky.
      float radius=jointCoverage(lateral-21.35,.84,deckPixel.y);
      float seat=jointCoverage(lateral-21.35,1.18,deckPixel.y);
      float segment=jointCoverage(mod(vDeckMetres.x-5.+16.,32.)-16.,18.,deckPixel.x);
      float saddle=1.-smoothstep(192.,425.,abs(vDeckMetres.x-4990.));
      float edgeCue=max(windward,saddle);
      outgoingLight=mix(outgoingLight,vec3(.048,.023,.015),.82*seat*edgeCue);
      outgoingLight+=edgeCue*radius*segment*vec3(.97,.56,.18);
      #include <opaque_fragment>`,
    );
  });
}
