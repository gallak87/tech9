import * as T from 'three';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';
import { patina, leafLitter } from './patina.js';
import { slingRules } from '../slings.js';

const common = /* glsl */ `
varying vec2 pass;
uniform sampler2D wear;
uniform float halfSpan;
uniform vec3 captures[3];
uniform vec2 releases[3];
const vec3 mint=vec3(.16,1.,.69);
const vec3 amber = vec3(1.,.364,.042);
float stroke(float d,float radius,float pixel){
  float aa=max(.0003,.51*pixel);
  return (1.-smoothstep(max(radius-aa,0.),radius+aa,abs(d)))*min(1.,radius/aa);
}
float repeatAt(float t,float period){
  return mod(t+period*.5,period)-period*.5;
}
// Signed direction towards the drum. The same station windows drive the
// road inlays, the inside lamps and the controller's airbrake capture.
float zone(float s){
  float side=0.;
  for(int i=0;i<3;i++){
    vec3 c=captures[i];
    side+=c.z*smoothstep(c.x-2.,c.x+1.,s)*(1.-smoothstep(c.y-1.,c.y+2.,s));
  }
  return side;
}
float releaseZone(float s){
  float open=0.;
  for(int i=0;i<3;i++){
    vec2 d=releases[i];
    open+=smoothstep(d.x-.72,d.x+.72,s)*(1.-smoothstep(d.y-.72,d.y+.72,s));
  }
  return open;
}
`;

const asphalt = /* glsl */ `
  vec2 p=pass;
  float s=p.y,x=abs(p.x),edge=halfSpan-x;
  vec2 pixel=max(vec2(.0001),fwidth(p));
  float dx=pixel.x,ds=pixel.y;
  vec4 cloud=texture2D(wear,p*vec2(.038,.024));
  vec4 coarse=texture2D(wear,p*vec2(.149,.105)+.077*cloud.rg);
  vec4 grit=texture2D(wear,p*.479);
  vec4 grain=texture2D(wear,p*vec2(.374,.012));
  float dust=.63*(coarse.a-.5)+.37*(grit.a-.5);
  float vein=grain.g-.5;
  float film=.61*cloud.r+.39*coarse.r;
  float marks=stroke(edge-1.65,.16,dx);
  float band=stroke(edge-1.18,.05,dx);
  float drains=stroke(edge-.59,.29,dx);
  float grate=stroke(repeatAt(s,.58),.094,ds)*drains;
  float seam=stroke(repeatAt(s,52.),.046,ds);
  float direction=zone(s);
  float arrow=stroke(repeatAt(s+abs(x-halfSpan+3.64)*1.37,13.),.54,ds+dx*1.37)
        *stroke(edge-3.64,1.35,dx)*abs(direction);
  float inner=step(.01,direction*p.x)*abs(direction);
  float coil=max(max(inner*marks,band*abs(direction)),arrow);
  float releaseWindow=releaseZone(s);
  float releaseGuide=releaseWindow*max(marks,stroke(edge-3.42,.46,dx)
    *stroke(repeatAt(s,6.),1.76,ds));
  vec3 bridgeAt=s>=bridges[1].x?bridges[1]:bridges[0];
  float bridge=step(bridgeAt.x,s)*step(s,bridgeAt.y);
  float crossGrain=texture2D(wear,p*vec2(.051,.56)).g;
  float planks=stroke(repeatAt(s,.82),.023,ds);
  float latch=stroke(repeatAt(x,5.6),.13,dx);
  float inlay=stroke(repeatAt(x,5.6),.036,dx)*bridge;
  vec3 wood=mix(vec3(.104,.028,.01),vec3(.372,.139,.053),crossGrain)
      *(1.09-.53*planks-.24*latch+.11*cloud.b);
  float varnish=.66+.72*film+.21*vein+.53*dust;
  vec3 tar=vec3(.033,.034,.048)*varnish;
  vec3 slab=mix(tar,wood,bridge);
  slab*=1.-.26*seam-.31*drains-.39*grate;
  float launch=bridgeAt.y-s-.6*x;
  float arrowhead=stroke(repeatAt(launch-8.,11.),1.37,ds+.6*dx)
                 *stroke(launch-19.,15.,ds)*stroke(x,10.,dx);
  float lip=stroke(bridgeAt.y-s-1.,.68,ds);
  float landing=stroke(bridgeAt.z-s+2.,1.6,ds)*stroke(repeatAt(p.x,2.),.6,dx);
  float stripe=stroke(bridgeAt.z-s+6.,.45,ds);
  vec3 ivory=vec3(.94,.83,.63);
  slab=mix(slab,ivory*(.81+.24*grit.r+.16*dust),max(max(marks,band),landing));
  float guidance=max(max(lip,arrowhead),coil);
  slab=mix(slab,vec3(.91,.48,.082),max(guidance,inlay));
  // Litter tends to settle in the gutter. Vary the drift on a much larger
  // scale than the individual leaves; keep the marked launch swept clean.
  vec4 foliage=texture2D(maples,p*vec2(.146,.132));
  float drift=smoothstep(.18,.68,cloud.r+.43*coarse.g-.041*edge)*(1.-bridge);
  float leaves=drift*foliage.a;
  slab=slab*(1.-leaves)+foliage.rgb*drift;
  float occlusion=smoothstep(0.,2.65,edge);
  diffuseColor.rgb=slab*mix(.34,1.,occlusion);
  roughnessFactor=clamp(.304+.24*(film-.49)+.09*vein+.14*dust+.33*leaves+.12*marks,.19,.79);
  totalEmissiveRadiance+=amber*guidance*1.65+mint*(1.7*releaseGuide+stripe)+
    .104*slab+.18*foliage.rgb*drift+vec3(.052,.036,.031)*marks;
  vec3 across=normalize(acrossView);
  vec3 forward=normalize(cross(across,normal));
  vec2 slope=.037*(coarse.gb-.5)+.026*(grain.rg-.5)+.014*(grit.gb-.5);
  normal=normalize(normal+across*slope.x+forward*slope.y);
`;

// Project the rails and the bonbori lanterns on the local tangent plane.
// Blur across the pixel footprint before the reflected lamps become dots.
const reflections = /* glsl */ `
  vec3 ray=reflect(-normalize(vViewPosition),normal);
  float vx=dot(ray,across), vy=max(.001,dot(ray,normal));
  float run=max(.0,halfSpan-p.x*sign(vx))/max(.013,abs(vx));
  float t=s+run*dot(ray,forward);
  float y=run*vy;
  float reach=1.-smoothstep(41.,86.,run);
  float blur=.13+.013*run;
  float scarlet=exp(-abs(y-1.62)/blur)+.7*exp(-abs(y-.97)/blur);
  float guide=exp(-abs(y-.256)/blur)*exp(-abs(repeatAt(t-4.,8.))*.81);
  float lamp=exp(-abs(y-2.71)/(2.1*blur))*exp(-abs(repeatAt(t,32.))*.58);
  vec3 light=vec3(.097,.012,.004)*scarlet+amber*(guide*1.14+lamp*1.22);
  float glare=1.-smoothstep(.11,.42,vy);
  float wash=(.23+.66*glare)*(.61+.76*coarse.g+.61*dust);
  vec3 spec=totalSpecular;
  spec/=1.+1.15*max(max(spec.r,spec.g),spec.b);
  outgoingLight=totalDiffuse+totalEmissiveRadiance+spec+
    light*wash*reach*(1.-.83*leaves);
`;

const railing = /* glsl */ `
  float y=joinHeight, s=pass.y;
  float ds=fwidth(s), dy=fwidth(y);
  float curb=1.-step(.56,y);
  float slot=stroke(y-.26,.145,dy)*stroke(repeatAt(s-4.,8.),1.34,ds);
  float marker=stroke(y-.26,.084,dy)*stroke(repeatAt(s-4.,8.),1.04,ds);
  float seam=stroke(repeatAt(s,4.),.024,ds)*curb;
  float cap=stroke(y-1.74,.026,dy);
  vec4 fibre=texture2D(wear,vec2(y*1.21,s*.071));
  vec3 vermilion=vec3(.557,.026,.008)*(.61+.58*fibre.r+.21*fibre.g);
  vec3 sienna=vec3(.097,.072,.071)*(.61+.67*fibre.b+.42*fibre.a);
  diffuseColor.rgb=mix(vermilion,sienna,curb)*(1.-.65*seam-.87*slot);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.359,.078),cap);
  float charge=step(.01,zone(s)*pass.x);
  totalEmissiveRadiance+=vec3(4.46,1.97,.46)*marker+
    (1.-curb)*(.18*vermilion+(amber*charge+mint*releaseZone(s))*(.29+2.*cap));
  metalnessFactor=.53*cap;
  roughnessFactor=.32+.084*fibre.g+.36*curb-.16*cap;
`;

export function passFinish(track) {
  const wear = patina(),
    maples = leafLitter();
  const captures = track.bells.map(
    (b) => new T.Vector3(b.captureStart, b.captureEnd, b.side),
  );
  const releases = track.bells.map(
    (b) =>
      new T.Vector2(
        b.end - slingRules.releaseLead,
        b.end + slingRules.releaseLate,
      ),
  );
  const uniforms = {
    wear: { value: wear },
    maples: { value: maples },
    halfSpan: { value: track.width / 2 },
    bridges: {
      value: track.jumps.map(
        (j) => new T.Vector3(j.approach, j.takeoff, j.landingStart),
      ),
    },
    captures: { value: captures },
    releases: { value: releases },
  };
  function finish(deck) {
    const m = new T.MeshStandardMaterial({
      name: deck ? 'Momiji / wet mountain asphalt' : 'Momiji / lacquered rail',
      envMapIntensity: deck ? 0.51 : 0.83,
    });
    return appendShaderPatch(
      m,
      deck ? '/momiji-asphalt' : '/momiji-rail',
      (shader) => {
        Object.assign(shader.uniforms, uniforms);
        const vary = deck
          ? 'varying vec3 acrossView;'
          : 'varying float joinHeight;';
        shader.vertexShader =
          'attribute vec2 roadCoord; varying vec2 pass; ' +
          vary +
          (deck ? 'attribute vec3 acrossRoad;' : 'attribute float railY;') +
          '\n' +
          replaceShader(
            shader.vertexShader,
            '#include <begin_vertex>',
            '#include <begin_vertex>\npass=roadCoord.yx;' +
              (deck
                ? 'acrossView=normalMatrix*acrossRoad;'
                : 'joinHeight=railY;'),
          );
        shader.fragmentShader =
          common +
          vary +
          (deck ? 'uniform sampler2D maples; uniform vec3 bridges[2];' : '') +
          '\n' +
          replaceShader(
            shader.fragmentShader,
            '#include <normal_fragment_maps>',
            '#include <normal_fragment_maps>\n' + (deck ? asphalt : railing),
          );
        if (deck)
          shader.fragmentShader = replaceShader(
            shader.fragmentShader,
            '#include <opaque_fragment>',
            reflections + '\n#include <opaque_fragment>',
          );
      },
    );
  }
  return {
    deck: finish(true),
    rail: finish(false),
    dispose() {
      wear.dispose();
      maples.dispose();
    },
  };
}
