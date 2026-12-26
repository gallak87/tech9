import { MeshStandardMaterial } from 'three';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';

export const STONE = 1,
  TILE = 2,
  SHOJI = 3,
  LAMP = 4,
  GOLD = 5,
  LACQUER = 6,
  TEMPLE = 7,
  MOSS = 8;
export const SLATE = 0x393747;

// Readable window light in the silhouette, finer kumiko and kawara only up
// close. Fade repeating features before they shrink to a single pixel.
const surface = /* glsl */ `
varying vec3 vFinish;
float villageRand(vec2 uv) {
  vec3 p=fract(uv.xyx*vec3(.1031,.103,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float grid(vec2 uv, vec2 pixel, vec2 bar) {
  vec2 d=abs(fract(uv)-.5);
  vec2 aa=max(pixel*.5,vec2(.001));
  vec2 cover=smoothstep(.5-bar-aa,.5-bar+aa,d);
  cover=mix(cover,2.*bar,smoothstep(.28,.75,pixel));
  return max(cover.x,cover.y);
}
void shadeVillage(inout vec3 paint,inout float gloss,inout vec3 glow) {
  vec2 uv=vFinish.xy;
  vec2 pixel=fwidth(uv);
  float aa=max(pixel.x,pixel.y);
  float kind=vFinish.z;
  if(kind<.5 || (kind>5.5 && kind<6.5)){
    float fiber=sin(uv.x*22.+1.8*cos(uv.y*1.2)+1.5*sin(uv.x*9.));
    paint*=1.+.08*fiber*(1.-smoothstep(.03,.18,aa));
    if(kind>5.5) gloss=.37;
  } else if(kind<1.5 || kind>7.5){
    vec2 rock=uv*vec2(.51,.94);
    rock.x+=floor(rock.y)*.5;
    float joint=grid(rock,pixel*vec2(.51,.94),vec2(.018,.036));
    float fleck=villageRand(floor(uv*4.));
    float weather=.66+.53*villageRand(floor(rock))+.16*fleck;
    paint*=mix(weather-.37*joint,.89,smoothstep(.11,.48,aa));
    if(kind>7.5){
      float patchiness=.5+.16*sin(uv.x*1.6+sin(uv.y*.6))+ .14*cos(uv.x*.5+uv.y*.87);
      float moss=smoothstep(.52,.87,patchiness+ .32*(fleck-.4));
      paint=mix(paint,vec3(.056,.092,.02)*(.58+fleck),moss*.84);
      paint*=.64+.36*smoothstep(1.,6.,uv.y);
    }
  } else if(kind<2.5) {
    vec2 tiles=uv*vec2(2.24,2.6);
    float join=grid(tiles,pixel*vec2(2.24,2.6),vec2(.035,.06));
    float barrel=cos(6.2832*tiles.x);
    float ridge=.36*barrel+.42*pow(max(barrel,0.),4.);
    paint*=1.+(ridge-.54*join)*(1.-smoothstep(.04,.2,aa));
    gloss=.54;
  } else if(kind<3.5 || kind>6.5){
    vec2 bay=floor(uv), p=fract(uv);
    float seed=villageRand(bay+43.1*paint.xy);
    float frame=grid(uv,pixel,vec2(.074,.12));
    float bars=grid(uv*vec2(5.,6.),pixel*vec2(5.,6.),vec2(.042,.03));
    float mullion=grid(uv*vec2(2.,1.),pixel*vec2(2.,1.),vec2(.036,.1));
    float glass=(1.-frame)*(1.-max(bars,mullion));
    float warm=kind>6.5 ? 1. : smoothstep(.19,.55,seed);
    float spill=1.-.69*smoothstep(.1,.53,abs(p.y-.46));
    float tone=villageRand(3.2+bay);
    vec3 paper=mix(vec3(1.,.187,.025),vec3(1.,.495,.177),tone);
    glow+=paper*warm*glass*(.52+seed*1.12)*spill;
    paint=mix(paint,mix(vec3(.037,.033,.056),vec3(.19,.127,.068),tone),glass);
  } else if(kind<4.5){
    float rib=cos(uv.y*113.1)*(1.-smoothstep(.016,.06,pixel.y));
    glow+=vec3(3.7,1.12,.12)*(1.+.16*rib)*(1.-.73*pow(abs(2.*uv.y-1.),3.));
  } else {
    gloss=.26;
    glow+=paint*.32;
  }
}`;

export function villageMaterial() {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.87,
  });
  material.name = 'Momiji / cedar, copper, tile and paper screens';
  return appendShaderPatch(material, '/momiji-joinery', (shader) => {
    shader.vertexShader =
      'attribute vec3 finish; varying vec3 vFinish;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvFinish = finish;',
      );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <common>',
      '#include <common>\n' + surface,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\nshadeVillage(diffuseColor.rgb,roughnessFactor,totalEmissiveRadiance);',
    );
  });
}
