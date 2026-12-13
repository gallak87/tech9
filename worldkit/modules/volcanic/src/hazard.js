import * as T from 'three';
import { replaceShader } from './shader.js';

// A warped cellular field splits the cooling crust along the boundary
// between its nearest two plates. Local metre coordinates follow the bends
// of a channel, keeping the current independent of the world's orientation.
const field = `
  varying vec2 vCinderFlow;
  varying float vCinderEdge;
  uniform float cinderFlowTime, cinderPulse, cinderSpeed;

  vec2 cinderSeed(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.xx+q.yz)*q.zy);
  }
  float cinderNoise(vec2 p){
    vec2 k=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(cinderSeed(k).x,cinderSeed(k+vec2(1,0)).x,f.x),
               mix(cinderSeed(k+vec2(0,1)).x,cinderSeed(k+1.).x,f.x),f.y);
  }
  vec2 cinderPlate(vec2 p){
    vec2 square=floor(p),local=fract(p);
    vec2 nearest=vec2(8.);
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      vec2 delta=vec2(float(x),float(y));
      vec2 offset=delta+.09+.82*cinderSeed(square+delta)-local;
      float d=dot(offset,offset);
      nearest.y=min(nearest.y,max(nearest.x,d));
      nearest.x=min(nearest.x,d);
    }
    return sqrt(nearest);
  }
`;

const surface = `
  // The slowly curling plates drift above a faster moving incandescent core.
  // Freeze both by holding the supplied clock. Reduce small features when
  // they become narrower than a pixel on a grazing view.
  vec2 cinderUv=vCinderFlow;
  float cinderFootprint=max(length(dFdx(cinderUv)),length(dFdy(cinderUv)));
  float cinderFine=1.-smoothstep(.035,.19,cinderFootprint);
  float cinderMid=1.-smoothstep(.16,.85,cinderFootprint);
  float travel=cinderFlowTime*cinderSpeed;
  vec2 crustUv=cinderUv-vec2(0.,travel*.62);
  float meander=cinderNoise(crustUv*vec2(.27,.16))-.5;
  vec2 stream=crustUv+vec2(1.9*meander,.8*meander);
  float braid=cinderNoise((stream-vec2(0.,travel*.38))*vec2(1.16,.29))-.5;
  mat2 turn=mat2(.8,.6,-.6,.8);
  float chips=cinderNoise(turn*stream*2.25)-.5;
  float fineNoise=cinderNoise(stream*9.6)-.5;
  float grit=fineNoise*cinderFine;
  // Faster striations in the molten channels break up the broadest pools.
  float strand=(cinderNoise(vec2(4.7*stream.x+braid+chips*.55,
    .83*stream.y-.31*travel))-.5)*cinderFine;
  vec2 plates=cinderPlate(stream*vec2(.54,.34)+vec2(chips,braid)*.26);
  float gap=plates.y-plates.x+chips*.16+grit*.13;
  float fissure=1.-smoothstep(.022,.093,gap);
  float edge=abs(vCinderEdge);
  float bank=smoothstep(.62,.99,edge);
  float margin=smoothstep(.82,.964,edge+.068*braid+.054*chips);
  float channel=.48+meander*.62+braid*.68+chips*.39+grit*.23+strand*.18-bank*.21;
  float crustHeight= .052*smoothstep(.04,.21,plates.y-plates.x+chips*.19)
    +.015*chips+.007*fineNoise;
  float hot=smoothstep(.33,.65,channel);
  // At a grazing angle the plates disappear long before the broad currents
  // do. Retain those bands until even their metre-scale curls are subpixel.
  float current=meander*(1.-smoothstep(.8,3.2,cinderFootprint))
    +.55*braid*(1.-smoothstep(.28,1.24,cinderFootprint));
  float farHeat=clamp(.51+current-.18*bank,.12,.9);
  float liquid=max(hot,fissure*(.83+.3*chips));
  liquid=mix(farHeat,liquid,cinderMid)*(1.-.94*margin);
  float bead=smoothstep(.24,.44,grit+.18*chips);
  float lip=smoothstep(.983,.998,edge);
  float warmth=mix(.26+.52*farHeat,.095+.54*hot+.16*braid+.23*chips+.52*bead+.16*fissure+.55*strand,cinderMid);
  vec3 cinderHeat=mix(vec3(.46,.017,.001),vec3(1.34,.161,.006),smoothstep(.13,.82,warmth));
  cinderHeat=mix(cinderHeat,vec3(2.21,.46,.037),smoothstep(.78,1.08,warmth));
  cinderHeat*=.032+.94*liquid;
  // Preserve a readable contact edge even where the surface has skinned over.
  cinderHeat=mix(cinderHeat,vec3(.82,.076,.006)*(.82+.52*braid),lip);
  vec3 glass=vec3(.037,.029,.032)*(.81+.86*chips+.76*grit+.64*plates.x);
  diffuseColor.rgb=mix(glass,vec3(.15,.027,.003),liquid);
`;

/** Opaque flowing lava for geometry with metre UVs (+V downstream) and
 * cinderEdge running from -1 to +1 across the banks. time and pulse are
 * borrowed Three.js uniforms. Speed is in metres per second. */
export function createLavaFlowMaterial({
  time = { value: 0 },
  pulse = { value: 1 },
  speed = 3,
} = {}) {
  if (![time?.value, pulse?.value, speed].every(Number.isFinite))
    throw new TypeError(
      'Supply finite time and pulse uniforms and a flow speed',
    );
  const material = new T.MeshStandardMaterial({
    name: 'Cooling lava flow',
    side: T.DoubleSide,
    roughness: 0.67,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.cinderFlowTime = time;
    shader.uniforms.cinderPulse = pulse;
    shader.uniforms.cinderSpeed = { value: speed };
    shader.vertexShader =
      `
      attribute float cinderEdge;
      varying vec2 vCinderFlow;
      varying float vCinderEdge;
    ` +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vCinderFlow=uv;
      vCinderEdge=cinderEdge;
    `,
      );
    shader.fragmentShader =
      field +
      replaceShader(
        shader.fragmentShader,
        '#include <color_fragment>',
        '#include <color_fragment>\n' + surface,
      )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        roughnessFactor=mix(.42+.22*grit,.83,liquid);
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        #include <normal_fragment_maps>
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        vec3 rx=cross(dy,normal),ry=cross(normal,dx);
        float det=dot(dx,rx)*faceDirection;
        normal=normalize(max(abs(det),.0000001)*normal-sign(det)*(1.-liquid)*cinderMid*
          (dFdx(crustHeight)*rx+dFdy(crustHeight)*ry));
      `,
        );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <emissivemap_fragment>',
      `
        #include <emissivemap_fragment>
        totalEmissiveRadiance=cinderHeat*cinderPulse;
      `,
    );
  };
  return material;
}
