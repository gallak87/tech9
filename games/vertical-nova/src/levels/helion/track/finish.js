import { Float32BufferAttribute, MathUtils, Vector2, Vector4 } from 'three';
import { bindThermalDeck } from '@worldkit/environment/industrial';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';
import { HELION_ECLIPSE } from '../thermal.js';

export const HINGE_PITCH = 14;

// Exposure and the right refuge interpolate on the running skin.
function deckCues(track, s) {
  let shade = 0;
  let refuge = 0;
  const smooth = MathUtils.smoothstep;
  for (const zone of track.thermalZones) {
    if (zone.kind === 'shelter') {
      shade = Math.max(
        shade,
        smooth(s, zone.start - 12, zone.start + 12) *
          (1 - smooth(s, zone.end - 12, zone.end + 12)),
      );
    } else if (zone.kind !== 'cooling') {
      refuge = Math.max(
        refuge,
        smooth(s, zone.start - 135, zone.start - 32) *
          (1 - smooth(s, zone.end, zone.end + 30)),
      );
    }
  }
  return [shade, refuge];
}

export function finishHelionDeck(track, mesh) {
  const geometry = mesh.geometry;
  const coords = geometry.getAttribute('roadCoord');
  const cues = new Float32Array(coords.count * 2);
  let station, values;
  for (let i = 0; i < coords.count; i++) {
    if (station !== coords.getX(i)) {
      station = coords.getX(i);
      values = deckCues(track, station);
    }
    cues.set(values, i * 2);
  }
  geometry.setAttribute('thermalCue', new Float32BufferAttribute(cues, 2));

  bindThermalDeck(mesh.material, {
    halfWidth: track.width / 2,
    pitch: HINGE_PITCH,
  });
  appendShaderPatch(mesh.material, '-helion-eclipse-v1', (shader) => {
    shader.uniforms.vaults = {
      value: new Vector4(
        ...track.jumps.flatMap((j) => [j.takeoff, j.landingStart]),
      ),
    };
    shader.uniforms.coolingIntervals = {
      value: track.thermalZones
        .filter((z) => z.kind === 'cooling')
        .map((z) => new Vector2(z.start, z.end)),
    };
    shader.uniforms.shelterEdge = { value: HELION_ECLIPSE.shelterEdge };
    shader.vertexShader = replaceShader(
      `attribute vec2 thermalCue;
       varying vec2 shieldCue;
       ${shader.vertexShader}`,
      '#include <begin_vertex>',
      `#include <begin_vertex>
       shieldCue=thermalCue;`,
    );
    shader.fragmentShader = replaceShader(
      `varying vec2 shieldCue;
       uniform float shelterEdge;
       uniform vec4 vaults;
       uniform vec2 coolingIntervals[3];
       ${shader.fragmentShader}`,
      '#include <alphamap_fragment>',
      `#include <alphamap_fragment>
      // Fitted cassettes with a narrow dark gasket, satin fired return,
      // small bevel highlights and differing heat histories.
      vec2 tileUV=tileCoord;
      vec2 stamp=floor(tileUV/vec2(14.,5.));
      float aging=fract(52.982*fract(dot(stamp,vec2(.06711,.00584))));
      float scorch=smoothstep(.84,.99,aging);
      float fresh=1.-smoothstep(.03,.11,aging);
      float gasketX=abs(mod(tileUV.x+7.,14.)-7.);
      float gasketY=abs(mod(tileUV.y+2.5,5.)-2.5);
      float trim=max(tileLine(gasketX,.048,pixel.x),tileLine(gasketY,.044,pixel.y));
      float bevel=max(tileLine(gasketX-.10,.042,pixel.x),tileLine(gasketY-.094,.048,pixel.y));
      diffuseColor.rgb*=(.94+.06*aging+.095*fresh-.84*trim+.18*bevel);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.69,.62,.53),scorch);
      // Paired copper expansion joints over the coolant pipes. Fade the
      // rib pattern before its spacing passes below the projected pixel.
      float jointDist=abs(abs(tileUV.y)-10.);
      float channel=tileLine(jointDist,.31,pixel.y);
      float rim=tileLine(jointDist-.355,.055,pixel.y);
      float slat=tileLine(abs(mod(tileUV.x+.21,.42)-.21),.092,pixel.x);
      float grate=mix(.46,slat,1.-smoothstep(.075,.315,pixel.x));
      float interruption=1.-tileLine(gasketX,1.42,pixel.x);
      channel*=interruption;
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.026,.021,.023),vec3(.37,.20,.087),grate),channel);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.48,.326,.17),rim*.84);
      float exposed=1.-shieldCue.x;
      diffuseColor.rgb*=mix(vec3(.46,.68,.91),vec3(1.),exposed);
      // Fixed graphite bed under the right eave and along both detours.
      vec2 limits=mix(vaults.xy,vaults.zw,step(.5*(vaults.y+vaults.z),tileUV.x));
      float toLip=limits.x-tileUV.x;
      float fromCatch=tileUV.x-limits.y;
      float approach=step(0.,toLip)*(1.-smoothstep(265.,365.,toLip));
      float catchment=step(0.,fromCatch)*(1.-smoothstep(150.,295.,fromCatch));
      float split=max(max(approach,catchment),step(toLip,0.)*step(fromCatch,0.));
      float boundary=mix(shelterEdge,0.,step(.001,split));
      float safe=max(split,shieldCue.y)*(1.-smoothstep(boundary-pixel.y,boundary+pixel.y,tileUV.y));
      diffuseColor.rgb*=mix(vec3(1.),vec3(.135,.22,.24),safe);
      float stripe=tileLine(tileUV.y-boundary+.65,.19,pixel.y)+
                   .53*tileLine(tileUV.y-boundary+1.19,.085,pixel.y);
      float runway=tileLine(abs(tileUV.y-14.)-11.,.26,pixel.y);
      float bars=tileLine(abs(mod(tileUV.x,12.)-6.),3.6,pixel.x);
      float arrow=tileLine(abs(mod(toLip-2.*abs(tileUV.y-14.)+14.,28.)-14.),1.2,pixel.x)
                  * (1.-smoothstep(7.,8.,abs(tileUV.y-14.)))
                  * (1.-smoothstep(72.,79.,toLip))*step(3.,toLip);
      float warningMarks=approach*max(arrow,runway*bars);
      float litEdge=tileLine(edge-2.02,.10,pixel.y)*.6;
      float mintMarks=split*safe*stripe+catchment*runway*bars+litEdge*max(safe,split);
      warningMarks+=litEdge*(1.-max(safe,split));
      diffuseColor.rgb*=1.-.67*max(warningMarks,mintMarks);`,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <metalnessmap_fragment>',
      `roughnessFactor=clamp(roughnessFactor+.13*scorch-.08*fresh-.12*safe,.26,.97);
      #include <metalnessmap_fragment>
      metalnessFactor=mix(metalnessFactor,.31,safe);
      metalnessFactor=mix(metalnessFactor,.66,max(channel,rim));`,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      totalEmissiveRadiance+=vec3(1.85,.69,.055)*warningMarks+vec3(.05,1.18,.92)*mintMarks;`,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <opaque_fragment>',
      `// A broad, low-angle amber bounce on the outside, opposed by the
       // eave's cool reflected strip. The main light follows the actual sun.
       float warmth=smoothstep(4360.,4800.,tileUV.x)*(1.-smoothstep(6430.,7070.,tileUV.x));
       warmth=max(warmth,smoothstep(8180.,8550.,tileUV.x)*(1.-smoothstep(9840.,10150.,tileUV.x)));
       float cover=max(shieldCue.x,safe);
       float edgeFill=exp(-edge*.115);
       float pool=.45+.55*pow(abs(cos(tileUV.x*.039)),6.);
       vec3 reflected=vec3(.074,.42,.55)*cover*(.22+pool*(.59+edgeFill));
       reflected+=vec3(.9,.32,.06)*(1.-safe)*(.07+.19*edgeFill+warmth*(.61-.32*cover));
       outgoingLight+=reflected*(diffuseColor.rgb+vec3(.037))*(1.-.62*trim);
       // Retain colour through specular peaks at grazing incidence.
       float peak=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
       float excess=max(0.,peak-.85);
       outgoingLight*=(peak-excess+excess/(1.+1.72*excess))/max(peak,.0001);
       // Coolant wets the tile below the transparent vapour. Absorb
       // direct amber reflections right up to each physical threshold.
       float wet=0.;
       for(int i=0;i<3;i++){
         vec2 limits=coolingIntervals[i];
         wet+=step(limits.x,tileUV.x)*step(tileUV.x,limits.y);
       }
       outgoingLight=mix(outgoingLight,
         outgoingLight*vec3(.065,.72,1.12)+vec3(.007,.093,.106)*(1.-.68*trim),wet);
       #include <opaque_fragment>`,
    );
  });
}
