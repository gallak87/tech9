import { replaceShader } from '../../../renderer/shader-patch.js';
import { leaseUmbraSurfaceNoise } from './surface-noise.js';
// Member-space surfaces and CPU-baked contact shading stay attached during
// stretching. Mineral structure, exposed breaks and machined metal have distinct
// response; fine detail fades with screen footprint instead of sparkling.
export function finishUmbraMaterial(
  material,
  kind = 'stone',
  surfaceTexture = null,
  bakedLight = false,
) {
  const noiseTexture = leaseUmbraSurfaceNoise(material);
  if (surfaceTexture) material.map = surfaceTexture;
  const stone = ['stone', 'fresh', 'aged'].includes(kind);
  const metal = ['metal', 'plate'].includes(kind);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.umbraNoiseVolume = { value: noiseTexture };
    if (surfaceTexture) shader.uniforms.umbraAtlas = { value: surfaceTexture };
    shader.vertexShader = replaceShader(
      replaceShader(
        shader.vertexShader,
        '#include <common>',
        `#include <common>\n${bakedLight ? 'attribute float _umbralight; varying float umbraLight;' : ''} varying vec3 umbraMember; varying vec3 umbraRaw; varying vec3 umbraSurface; varying vec3 umbraNormal; varying vec2 umbraDeck; varying float umbraSeed; ${kind === 'deck' ? 'attribute vec4 umbraCassette; varying vec4 umbraPanel;' : ''}`,
      ),
      '#include <begin_vertex>',
      `#include <begin_vertex>
        ${bakedLight ? 'umbraLight=_umbralight;' : ''}
        umbraRaw=position; umbraMember=position; umbraSurface=position; umbraNormal=normal; umbraDeck=position.xz; umbraSeed=0.;
        ${kind === 'deck' ? 'umbraDeck=uv; umbraPanel=umbraCassette;' : ''}
        #if defined(USE_INSTANCING) || defined(USE_BATCHING)
          #ifdef USE_BATCHING
            mat4 umTransform=batchingMatrix;
          #else
            mat4 umTransform=instanceMatrix;
          #endif
          umbraSeed=dot(umTransform[3].xyz,vec3(.013,.021,.037));
          umbraMember=position*vec3(length(umTransform[0].xyz),length(umTransform[1].xyz),length(umTransform[2].xyz));
          umbraSurface=mat3(umTransform)*position;
          mat3 umBasis=mat3(umTransform);
          umbraNormal=normalize(umBasis*(normal/vec3(dot(umBasis[0],umBasis[0]),dot(umBasis[1],umBasis[1]),dot(umBasis[2],umBasis[2]))));
          ${kind === 'plate' ? 'umbraNormal=normalize(normal/vec3(length(umBasis[0]),length(umBasis[1]),length(umBasis[2])));' : ''}
        #endif`,
    );
    shader.fragmentShader = replaceShader(
      replaceShader(
        replaceShader(
          replaceShader(
            replaceShader(
              replaceShader(
                shader.fragmentShader,
                '#include <common>',
                `#include <common>
      ${bakedLight ? 'varying float umbraLight;' : ''}
      varying vec3 umbraMember; varying vec3 umbraRaw; varying vec3 umbraSurface; varying vec3 umbraNormal; varying vec2 umbraDeck; varying float umbraSeed; ${kind === 'deck' ? 'varying vec4 umbraPanel;' : ''}
      ${
        surfaceTexture
          ? `
      uniform sampler2D umbraAtlas;
      vec3 umTile(vec2 p){
        vec2 q=fract(p)*.988+.006;
        q.x=(q.x+${stone ? '1.' : metal ? '2.' : '0.'})/3.;
        return textureGrad(umbraAtlas,q,dFdx(p)*vec2(.988/3.,.988),dFdy(p)*vec2(.988/3.,.988)).rgb;
      }
      vec3 umSurfaceMap(vec3 p){
        vec3 weights=pow(abs(normalize(umbraNormal)),vec3(6.));
        weights/=max(dot(weights,vec3(1.)),.00001);
        p=p*${stone ? '.10' : metal ? '.30' : '.12'}+vec3(umbraSeed*2.7);
        return umTile(p.yz)*weights.x+umTile(p.xz)*weights.y+umTile(p.xy)*weights.z;
      }`
          : ''
      }
      uniform sampler3D umbraNoiseVolume;
      float umHash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
      float umNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture(umbraNoiseVolume,(i+f+.5)/64.).r;}
      float umFbm(vec3 p){return umNoise(p)*.64+umNoise(p*2.17)*.25+umNoise(p*4.31)*.11;}
      vec3 umBump(vec3 n,float h){vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition),cx=cross(dy,n),cy=cross(n,dx);float det=dot(dx,cx);return normalize(n-sign(det)*(dFdx(h)*cx+dFdy(h)*cy)/max(abs(det),.00001));}`,
              ),
              '#include <color_fragment>',
              `#include <color_fragment>
      vec3 up=${kind === 'plate' ? 'umbraMember' : 'umbraSurface'};
      float macro=${kind === 'deck' ? 'umFbm(vec3(umbraDeck.x*.8,umbraDeck.y*.26,1.))' : 'umFbm(up*.065+vec3(umbraSeed))'};
      float grain=umNoise(up*2.1);
      float fine=umNoise(up*18.7);
      float visible=1.-smoothstep(.10,.65,max(length(dFdx(up)),length(dFdy(up))));
      float relief=0.;
      ${
        surfaceTexture
          ? `
        vec3 authoredSurface=${kind === 'deck' ? 'umTile(umbraDeck*vec2(.32,.11))' : 'umSurfaceMap(up)'};
        float surfaceTone=dot(authoredSurface,vec3(.2126,.7152,.0722));

      `
          : ''
      }
      ${
        stone
          ? `
        float mineral=umFbm(up*vec3(.16,.41,.12)+vec3(macro*.8));
        float strata=sin(up.y*1.3+mineral*7.)*.5+.5;
        float splitField=umFbm(up*.32+vec3(macro*.7));
        float sparseSplit=(1.-smoothstep(.008,.035,abs(splitField-.51)))*smoothstep(.48,.73,macro);
        float deposit=smoothstep(.58,.77,macro);
        diffuseColor.rgb*=mix(${kind === 'fresh' ? '.82,1.10' : '.62,1.15'},macro)*mix(.96,1.025,mineral);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.49,.41,.29),deposit*${kind === 'fresh' ? '.08' : '.34'});
        diffuseColor.rgb*=mix(.90,1.07,mineral)*(1.-sparseSplit*.48);
        relief=(smoothstep(.32,.68,mineral)*.24+strata*.036+grain*.043+fine*.010*visible-sparseSplit*.045)*${kind === 'fresh' ? '.6' : '1.'};
      `
          : metal
            ? `
        float brush=umNoise(up*${kind === 'plate' ? 'vec3(.5,36.,.23)' : 'vec3(48.,.5,.7)'});
        brush=mix(.5,brush,1.-smoothstep(.15,1.,length(dFdx(up*${kind === 'plate' ? 'vec3(.5,36.,.23)' : 'vec3(48.,.5,.7)'}))+length(dFdy(up*${kind === 'plate' ? 'vec3(.5,36.,.23)' : 'vec3(48.,.5,.7)'}))));
        diffuseColor.rgb*=mix(.82,1.06,macro)*mix(.96,1.02,brush);
        float patina=smoothstep(.55,.72,macro)*umNoise(up*.9);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.79,.78,.72),patina*.32);
        relief=grain*.003+brush*.0012;
        ${
          kind === 'plate'
            ? `
          float arris=min(.5-abs(umbraRaw.y),.5-abs(umbraRaw.z));
          float edgeWear=(1.-smoothstep(.005,.035,arris))*smoothstep(.32,.67,umNoise(up*6.));
          float protectedFinish=1.-smoothstep(.03,.10,arris);
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.85+vec3(.045),edgeWear*.65);
          float contact=(1.-smoothstep(.015,.18,.5-abs(umbraRaw.z)))*(1.-smoothstep(.03,.28,.5-abs(umbraRaw.y)));
          float seamDeposit=protectedFinish*smoothstep(.24,.78,umNoise(up*vec3(.2,3.,.7)));
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.66,.59,.49),contact*.38+seamDeposit*.30);
          diffuseColor.rgb*=1.-protectedFinish*.10;
          relief+=seamDeposit*.006;
        `
            : ''
        }
      `
            : kind === 'deck'
              ? `
        // The same grain drives tone and subtle roughness variation.
        float longitudinal=macro;
        float panelEdge=min(min(umbraPanel.x,1.-umbraPanel.x),min(umbraPanel.y,1.-umbraPanel.y));
        float acrossEdge=min(umbraPanel.x,1.-umbraPanel.x)*umbraPanel.z;
        float alongEdge=min(umbraPanel.y,1.-umbraPanel.y)*umbraPanel.w;
        float edgeMetres=min(acrossEdge,alongEdge);
        float edgePixel=max(fwidth(edgeMetres),.001);
        float gasket=1.-smoothstep(-edgePixel,edgePixel,edgeMetres);
        float dirt=1.-smoothstep(.012,.065,panelEdge);
        float polished=(1.-smoothstep(.004,.015,panelEdge))*smoothstep(.35,.7,longitudinal);
        float pathOffset=(abs(umbraDeck.x)-5.8)/3.3;
        float wear=exp(-pathOffset*pathOffset)*(1.-dirt);
        vec2 cell=floor(umbraDeck/vec2(1.7,4.8));
        float scratchSeed=umHash(vec3(cell,3.));
        vec2 mark=fract(umbraDeck/vec2(1.7,4.8))-.5;
        mark.x+=(scratchSeed-.5)*.68+mark.y*(umHash(vec3(cell,7.))-.5)*.18;
        float scratchWidth=mix(.006,.016,umHash(vec3(cell,9.)));
        float abrasion=(1.-smoothstep(scratchWidth,scratchWidth+max(fwidth(mark.x)*1.5,.002),abs(mark.x)))*(1.-smoothstep(.17+scratchSeed*.08,.30+scratchSeed*.12,abs(mark.y)))*(1.-dirt)*smoothstep(.18,.5,wear)*step(.58,umHash(vec3(cell,11.)));
        // The panel UVs extend 85 mm into each longitudinal joint. Measure
        // the seal and recessed catches in metres, filtering down to a pixel.
        vec2 edge=vec2(acrossEdge,alongEdge);
        vec2 pixel=max(vec2(.002),fwidth(umbraPanel.xy)*umbraPanel.zw*.57);
        float reveal=1.-smoothstep(.064-pixel.x,.064+pixel.x,acrossEdge);
        float sill=1.-smoothstep(.07-pixel.y,.07+pixel.y,alongEdge);
        float seal=max(reveal,sill);
        float lip=1.-smoothstep(.04-pixel.x,.04+pixel.x,abs(acrossEdge-.155));
        float slot=max(abs(acrossEdge-.385)-.128,abs(alongEdge-.78)-.35);
        float aa=max(pixel.x,pixel.y);
        float latch=(1.-smoothstep(-aa,aa,slot))*(1.-smoothstep(.16,.64,aa));
        float stud=(1.-smoothstep(.05-aa,.05+aa,length(vec2(acrossEdge-.385,abs(alongEdge-.78)-.19))))
                    * (1.-smoothstep(.06,.2,aa));
        float trackGrain=umNoise(vec3(umbraDeck.x*11.,umbraDeck.y*.32,2.));
        float scuff=(longitudinal-.5)*.48+(trackGrain-.5)*.16;
        float shoulder=abs(umbraDeck.x);
        float edging=(1.-smoothstep(.045-pixel.x,.045+pixel.x,abs(shoulder-21.8)))
                     *(1.-smoothstep(.055,.23,pixel.x));
        float brass=edging*(1.-smoothstep(6.-pixel.y,6.+pixel.y,alongEdge));
        diffuseColor.rgb*=1.+scuff+abrasion*.27-dirt*.15+wear*.065+polished*.16;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.014,.019,.022),seal*.9);
        diffuseColor.rgb+=vec3(.069,.082,.09)*lip*(1.-smoothstep(.07,.29,pixel.x));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.009,.016,.022),latch);
        diffuseColor.rgb+=vec3(.47,.49,.45)*stud;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.64,.39,.14),brass);
        relief=(longitudinal*.004+trackGrain*.0016*visible)*(1.-wear*.55);
        relief+=.024*smoothstep(0.,.14,max(acrossEdge,0.))*(1.-gasket)-.035*latch;
      `
              : `
        diffuseColor.rgb*=mix(.89,1.06,macro)*mix(.97,1.015,grain);
        relief=macro*.008+grain*.006+fine*.002*visible;
      `
      }
      ${surfaceTexture ? `diffuseColor.rgb*=mix(vec3(1.),clamp(authoredSurface/${stone ? 'vec3(.59,.53,.44)' : metal ? 'vec3(.26,.265,.27)' : 'vec3(.085)'},vec3(.68),vec3(1.32)),${kind === 'deck' ? '(.52+dirt*.18+abrasion*.13)' : stone ? '.93' : kind === 'plate' ? '.44' : metal ? '.22' : '.24'});` : ''}
      ${surfaceTexture ? `relief=relief*${stone ? '.5' : '.25'}+surfaceTone*${stone ? '.06' : metal ? '.0015' : kind === 'deck' ? '.011' : '.0012'};` : ''}`,
            ),
            '#include <map_fragment>',
            surfaceTexture ? '' : '#include <map_fragment>',
          ),
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+${surfaceTexture ? (stone ? '(surfaceTone-.35)*.14+' : '(surfaceTone-.35)*.035+') : ''}(macro-.5)*${stone ? '.14' : '.06'}${metal ? `+patina*.24${kind === 'plate' ? '-edgeWear*.13+protectedFinish*.10+contact*.13+seamDeposit*.09' : ''}` : kind === 'deck' ? '+dirt*.16-wear*.105-polished*.09-abrasion*.065+seal*.14+scuff*.22' : ''},${stone ? '.72' : metal ? '.19' : '.24'},.98);`,
        ),
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>' +
          (bakedLight
            ? `
        // The light bake already includes visibility. Remove the separate
        // vertex contact occlusion only from this direct receiver contribution.
        vec3 receiverAlbedo=diffuseColor.rgb;
        #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
          receiverAlbedo/=max(vColor.rgb,vec3(.31));
        #endif
        totalEmissiveRadiance+=receiverAlbedo*vec3(1.,.46,.17)*umbraLight*3.2;`
            : ''),
      ),
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal=umBump(normal,relief);',
    );
    if (kind === 'deck') {
      shader.fragmentShader = replaceShader(
        shader.fragmentShader,
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
         // Preserve the warm ring in the clear lane through repair gates.
         vec3 solar=reflectedLight.directSpecular;
         reflectedLight.directSpecular=solar/(1.+max(solar.r,max(solar.g,solar.b))*1.28);
         // Spill from the continuous guide falls away toward the racing line.
         float rimDistance=max(0.,23.82-shoulder);
         totalEmissiveRadiance+=vec3(.018,.085,.145)*exp(-rimDistance*.86)*(1.-seal*.7);
        `,
      );
    }
  };
  material.customProgramCacheKey = () =>
    `${kind === 'deck' ? 'umbra-deck-sheen-v5' : 'umbra-surface-v8'}-${kind}-${!!surfaceTexture}-${bakedLight}`;
  return material;
}

export function finishUmbraAssets(scene, surfaceTexture = null) {
  const materials = new Set();
  scene.traverse((node) => {
    for (const material of [node.material].flat().filter(Boolean))
      materials.add(material);
  });
  for (const material of materials) {
    if (/fractures/i.test(material.name))
      finishUmbraMaterial(material, 'fresh', surfaceTexture, true);
    else if (/aged/i.test(material.name))
      finishUmbraMaterial(material, 'aged', surfaceTexture, true);
    else if (/ivory/i.test(material.name))
      finishUmbraMaterial(material, 'stone', surfaceTexture, true);
    else if (/titanium|instrument/i.test(material.name))
      finishUmbraMaterial(material, 'metal', surfaceTexture, true);
    else if (/graphite/i.test(material.name))
      finishUmbraMaterial(material, 'graphite', surfaceTexture, true);
  }
}
