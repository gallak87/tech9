import * as T from 'three';
import { createHelionCeramicMaps } from '../../helion/track/ceramic-maps.js';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';
import { assetURL } from '../../../assets/url.js';

// The licensed dense-mineral substrate is shared with Helion, at its recorded
// 4.4 × 2.2 m scale. Worldspire owns decoded maps and its own coating/joint finish.
export function createWorldspireFinish(renderer, ceramic, mineral) {
  const substrate = createHelionCeramicMaps(renderer, ceramic);
  let disposed = false;
  let mineralMap;
  const ready = Promise.all([
    substrate.ready,
    renderer
      ? new T.TextureLoader()
          .loadAsync(assetURL('assets/levels/worldspire/mineral-v2.png'))
          .then((texture) => {
            if (disposed) {
              texture.dispose();
              return;
            }
            mineralMap = texture;
            texture.colorSpace = T.SRGBColorSpace;
            texture.wrapS = texture.wrapT = T.RepeatWrapping;
            texture.repeat.set(1 / 8, 1 / 12);
            texture.anisotropy = Math.min(
              8,
              renderer.capabilities.getMaxAnisotropy(),
            );
            for (const m of mineral) {
              m.map = texture;
              m.bumpMap = texture;
              m.bumpScale = 0.055;
              m.needsUpdate = true;
            }
          })
      : Promise.resolve(),
  ]).catch((cause) => {
    throw new Error(
      'The Worldspire road finish could not load. Reload to try again.',
      { cause },
    );
  });
  return {
    ready,
    dispose() {
      if (disposed) return;
      disposed = true;
      substrate.dispose();
      mineralMap?.dispose();
    },
  };
}
export function setMetreUV(geometry, profileOffsets) {
  const road = geometry.getAttribute('roadCoord');
  if (!road) return;
  const uv = geometry.getAttribute('uv');
  const position = geometry.getAttribute('position');
  const sweep = geometry.userData.sweep;
  let face = 0,
    faceStart = 0;
  for (let i = 0; i < road.count; i++) {
    let rowWidth = sweep?.columns[face] ?? 2;
    while (sweep && i >= faceStart + sweep.rows * rowWidth) {
      faceStart += sweep.rows * rowWidth;
      rowWidth = sweep.columns[++face];
    }
    const first = i - ((i - faceStart) % rowWidth);
    const last = first + rowWidth - 1;
    const width = Math.hypot(
      position.getX(last) - position.getX(first),
      position.getY(last) - position.getY(first),
      position.getZ(last) - position.getZ(first),
    );
    const offset = profileOffsets?.[face] ?? road.getY(first);
    uv.setXY(i, offset + uv.getX(i) * width, road.getX(i));
  }
  uv.needsUpdate = true;
}

// Set the launch warnings and oblique receiving guides into the same ceramic
// surface. Metre coordinates stay attached across every bank and inversion.
export function inlayCourse(deck, track) {
  const profiles = track.jumps.map(
    (j) => new T.Vector3(j.takeoff, j.landingStart, j.landingEnd),
  );
  appendShaderPatch(deck, '/worldspire-inlay-' + profiles.length, (shader) => {
    shader.uniforms.spireCrossings = { value: profiles };
    shader.uniforms.spireFinish = { value: track.finishDistance };
    shader.uniforms.spireWidth = { value: track.width / 2 };
    shader.vertexShader = replaceShader(
      shader.vertexShader,
      '#include <common>',
      `
      #include <common>
      attribute vec2 roadCoord;
      varying vec2 inlay;
    `,
    );
    shader.vertexShader = replaceShader(
      shader.vertexShader,
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      inlay = roadCoord;
    `,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <common>',
      `
      #include <common>
      varying vec2 inlay;
      uniform float spireFinish;
      uniform float spireWidth;
      uniform vec3 spireCrossings[${profiles.length}];
      // Integrate partial coverage at oblique angles to suppress line crawl.
      float seam(float d, float w, float pixel) {
        return clamp(.5 + (w-abs(d))/pixel,0.,min(1.,2.*w/pixel));
      }
    `,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <normal_fragment_begin>',
      `
      vec2 extent=max(fwidth(inlay),vec2(.003));
      float u=abs(inlay.y), m=spireWidth-u, d=inlay.x;
      float spireLip=1.e6, shelf=0., mouth=1.e6;
      for(int i=0;i<${profiles.length};i++){
        vec3 j=spireCrossings[i];
        spireLip=min(spireLip,abs(j.x-d));
        mouth=min(mouth,abs(j.y-d));
        shelf+=smoothstep(j.y-2.,j.y,d)*(1.-smoothstep(j.z-240.,j.z,d));
      }
      // Twin brass reveals and a broken opal seam down each shoulder. The
      // opal fans out into a wide guide on the four catching shelves.
      float approach=1.-smoothstep(225.,335.,spireLip);
      float guide=max(shelf,approach);
      // Mineral slurry settles along the cut returns. Streak the coating
      // down the grade, while the frequently traversed centre stays polished.
      float flute=sin(inlay.y*2.19+.14*sin(d*.39)+d*.03);
      float grainDrift=sin(inlay.y*.82+sin(d*.057)+d*.022);
      float fallLine=.48+.29*flute+.19*grainDrift;
      float returnCut=abs(mod(u,10.)-5.);
      float plateCross=abs(mod(d+5.*floor(u*.1+.5)+9.,18.)-9.);
      float footDust=max(1.-smoothstep(.01,.64,returnCut),
        (1.-smoothstep(.06,.8,plateCross))*(1.-smoothstep(.3,1.8,extent.x)));
      float shoulderSoil=smoothstep(13.,23.5,u);
      float grit=(.18+.29*fallLine)*footDust+.21*shoulderSoil+.065*fallLine;
      diffuseColor.rgb*=vec3(1.)-grit*vec3(.58,.77,.9);
      roughnessFactor=clamp(roughnessFactor+grit*.31-.047,.27,.95);

      // Broken jade keystones at the outer return joints. The tapered
      // bronze recesses point down-course and grow into the shelf markings.
      float flit=mod(d+u*.64+30.,60.)-30.;
      float reach=extent.x+.64*extent.y;
      float chine=abs(m-8.42);
      float bed=seam(flit+.45*chine,1.74,reach)*seam(chine,2.5,extent.y);
      float stud=seam(flit+.45*chine,.88,reach)*seam(chine,2.13,extent.y);
      float notch=seam(flit+.45*chine,.13,reach)*seam(chine,1.74,extent.y);
      float brace=(1.-guide)*bed;
      vec3 reveal=mix(vec3(.39,.202,.07),vec3(.032,.117,.114),stud);
      diffuseColor.rgb=mix(diffuseColor.rgb,reveal,brace);
      metalnessFactor=mix(metalnessFactor,.58,brace);
      totalEmissiveRadiance+=vec3(.23,.88,.73)*notch*brace;
      // Bronze pegs clinch the outer plates in the 18 m lap joints.
      float cleat=abs(mod(d+1.,18.)-9.);
      float rivet=max(abs(u-15.)-.39,cleat-.12);
      float nib=seam(max(rivet,0.),.1,max(extent.x,extent.y));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.46,.262,.095),nib);

      float channelDist=abs(m-4.32);
      float housing=seam(channelDist,.48+.56*guide,extent.y);
      float inlayEdge=seam(channelDist-.57-.56*guide,.044,extent.y);
      float gapMask=seam(mod(d+12.,24.)-12.,.57,extent.x);
      float insert=seam(channelDist,.119+.42*guide,extent.y)*(1.-gapMask);
      vec3 spireEnamel=vec3(.024,.031,.043);
      vec3 alloyPlate=vec3(.55,.28,.12);
      vec3 opal=mix(vec3(.16,1.35,.88),vec3(2.12,.68,.13),approach);
      float bandMask=max(housing,inlayEdge);
      diffuseColor.rgb=mix(diffuseColor.rgb,spireEnamel,housing);
      diffuseColor.rgb=mix(diffuseColor.rgb,alloyPlate,inlayEdge);
      roughnessFactor=mix(roughnessFactor,.35,bandMask);
      metalnessFactor=mix(metalnessFactor,.51,bandMask);
      totalEmissiveRadiance+=insert*opal*(.91+guide);
      // Paired inbound arrowheads in the outer ceramic return courses.
      float mark=seam(mod(d+u*.64+30.,60.)-30.,1.06,extent.x+extent.y*.64)
        *seam(m-8.2,2.45,extent.y)*guide;
      float bar=max(seam(spireLip-2.85,1.68,extent.x),seam(mouth-3.5,2.75,extent.x));
      float keyline=max(seam(spireLip-9.,.44,extent.x),seam(mouth-11.,.81,extent.x));
      float crossing=max(max(bar,keyline),mark);
      diffuseColor.rgb=mix(diffuseColor.rgb,spireEnamel,crossing);
      totalEmissiveRadiance+=opal*(bar+keyline+mark*.65);
      // Inlaid two-course timing band at Root Gate.
      float finish=seam(d-spireFinish,2.25,extent.x);
      float check=mod(floor((inlay.y+spireWidth)/2.25)+step(spireFinish,d),2.);
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(spireEnamel,vec3(.89,.76,.56),check),finish);
      #include <normal_fragment_begin>
    `,
    );
  });
}
