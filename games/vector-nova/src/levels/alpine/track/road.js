import * as T from 'three';
import { declareCollisionSolid } from '../../../physics/solid-metadata.js';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';
import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';
import { disposeGroup } from '../../../pickups/geometry.js';
import { landingBand } from '../runtime.js';
import { alpineGrain } from '../grain.js';
import { visitSkin } from './skin.js';

const common = /*glsl*/ `
varying vec3 lane;
uniform sampler2D grit;
uniform vec4 zones[3];
uniform float halfWidth;
float mark(float x,float r,float aa){
  float w=max(.0001,.53*aa);
  return (1.-smoothstep(max(0.,r-w),r+w,abs(x)))*min(1.,r/w);
}
float cycle(float x,float period){return mod(x+period*.5,period)-period*.5;}
`;
const deck = /*glsl*/ `
vec2 p=lane.xy;
float s=p.x,x=abs(p.y),edge=halfWidth-x;
vec2 aa=fwidth(p);
vec4 melt=texture2D(grit,p*vec2(.018,.046));
vec4 dust=texture2D(grit,p*.28);
vec4 cut=texture2D(grit,p*vec2(.011,.29));
float glaze=dot(melt.rgb,vec3(.54,.31,.15));
float joint=mark(cycle(s,32.),.052,aa.x);
float panel=mark(cycle(x+3.1,6.2),.025,aa.y);
float trough=mark(edge-.62,.44,aa.y);
float grate=trough*mark(cycle(s,.46),.125,aa.x);
float paint=max(mark(edge-1.64,.135,aa.y),mark(edge-1.28,.05,aa.y));
float stripe=mark(edge-2.09,.135,aa.y)*mark(cycle(s,16.),5.,aa.x);
float frost=smoothstep(.68,.94,.27*dust.g+.55*melt.g+.23*cut.r+.27-edge*.175);
float launch=0.,ruler=0.,reward=0.;
for(int j=0;j<3;j++){
  vec4 a=zones[j];
  float tip=a.x-s;
  float v=tip-.54*x;
  float arrow=mark(cycle(v,12.),1.38,aa.x+.54*aa.y)*mark(v-26.,16.,aa.x)*mark(x,11.,aa.y);
  launch=max(launch,max(mark(tip-1.4,.84,aa.x),arrow));
  float d=s-a.y;
  float bars=mark(cycle(d-2.,18.),1.08,aa.x)*mark(edge-4.,2.9,aa.y);
  ruler=max(ruler,bars*step(0.,d)*step(s,a.w+136.));
  float stripeEnd=max(mark(s-a.z,1.35,aa.x),mark(s-a.w,1.35,aa.x));
  float ends=mark(edge-3.,2.,aa.y)*step(a.z,s)*step(s,a.w);
  reward=max(reward,max(stripeEnd,ends));
}
vec3 slate=vec3(.066,.093,.138)*(.47+.65*glaze+.25*cut.g+.17*dust.a);
slate*=1.-.37*panel-.36*joint-.42*trough-.37*grate;
slate=mix(slate,vec3(.75,.82,.89),max(frost,paint));
slate=mix(slate,vec3(.84,.022,.014),max(stripe,ruler));
slate=mix(slate,vec3(.12,1.,.62),reward);
slate=mix(slate,vec3(1.,.48,.025),launch);
diffuseColor.rgb=slate*mix(.31,1.,smoothstep(0.,2.5,edge));
roughnessFactor=clamp(.265+.17*glaze+.12*(dust.g-.5)+.08*(cut.b-.5)+.36*frost,.27,.78);
totalEmissiveRadiance+=vec3(.07,1.,.56)*reward*1.5+vec3(1.,.44,.02)*launch*1.05;
`;
const rail = /*glsl*/ `
float s=lane.x,h=lane.z,w=fwidth(s);
float t=cycle(s,24.);
float band=mark(h-.97,.35,fwidth(h));
float hot=mark(t,2.1,w)*mark(h-.97,.145,fwidth(h));
float white=mark(cycle(s+1.1*h,36.),7.,w);
float base=step(h,.40);
vec3 enamel=mix(vec3(.7,.012,.012),vec3(.84,.89,.97),white);
enamel=mix(enamel,vec3(.055,.073,.09),max(band,base));
enamel=mix(enamel,vec3(.45,.49,.56),mark(cycle(s,6.),.12,w));
enamel=mix(enamel,vec3(.81,.88,.99),step(1.75,h));
diffuseColor.rgb=enamel*(.84+.25*texture2D(grit,vec2(.08*s,h*.4)).g);
roughnessFactor=.35;
totalEmissiveRadiance+=vec3(5.,1.45,.12)*(hot+.17*mark(t,3.4,w)*band);
`;

// Keep the low winter sun in the brushed surface without bleaching the
// controls or markings. Under the snow shed only the gaps see full sky.
const specular = /*glsl*/ `
float span=smoothstep(9570.,9590.,lane.x)*(1.-smoothstep(9916.,9943.,lane.x));
vec3 sheen=totalSpecular/(1.+2.9*max(totalSpecular.r,max(totalSpecular.g,totalSpecular.b)));
float streak=texture2D(grit,lane.xy*vec2(.098,.167)).g;
float lamp=1.-smoothstep(0.,7.,abs(cycle(lane.x-9585.+2.*streak,17.)));
float shoulder=smoothstep(7.,22.,abs(lane.y));
outgoingLight=totalDiffuse*mix(vec3(1.),vec3(.21,.27,.42),span)
             +sheen*(.82-.78*span)+totalEmissiveRadiance
             +vec3(.175,.072,.027)*span*shoulder*(.22+.56*lamp)*(.55+.79*streak);
`;
function finish(track, grit, guard) {
  const m = new T.MeshStandardMaterial({
    envMapIntensity: guard ? 0.54 : 0.74,
  });
  const zones = track.jumps.map(
    (j) => new T.Vector4(j.takeoff, j.landingStart, ...landingBand(j)),
  );
  return appendShaderPatch(
    m,
    guard ? '/alpine-guard' : '/alpine-slate',
    (shader) => {
      shader.fragmentShader = replaceShader(
        shader.fragmentShader,
        '#include <opaque_fragment>',
        specular + '\n#include <opaque_fragment>',
      );
      Object.assign(shader.uniforms, {
        zones: { value: zones },
        grit: { value: grit },
        halfWidth: { value: track.width / 2 },
      });
      shader.vertexShader =
        'attribute vec2 roadCoord; varying vec3 lane; ' +
        (guard ? 'attribute float railHeight;' : '') +
        '\n' +
        replaceShader(
          shader.vertexShader,
          '#include <begin_vertex>',
          '#include <begin_vertex>\nlane=vec3(roadCoord,' +
            (guard ? 'railHeight' : '0.') +
            ');',
        );
      shader.fragmentShader =
        common +
        '\n' +
        replaceShader(
          shader.fragmentShader,
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\n' + (guard ? rail : deck),
        );
    },
  );
}
function undercarriage() {
  const material = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    roughness: 0.74,
  });
  return appendShaderPatch(material, '/alpine-spine', (shader) => {
    shader.vertexShader =
      'attribute vec2 roadCoord; varying vec2 ribs;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        '#include <begin_vertex>\nribs=roadCoord;',
      );
    shader.fragmentShader =
      'varying vec2 ribs;\n' +
      replaceShader(
        shader.fragmentShader,
        '#include <color_fragment>',
        `
    #include <color_fragment>
    float u=abs(ribs.y);
    float flange=smoothstep(16.,16.23,u);
    float brace=1.-smoothstep(.24,.49,abs(mod(u+.5*abs(mod(ribs.x,16.)-8.),8.)-4.));
    float channel=1.-smoothstep(1.1,1.3,abs(u-6.));
    vec3 steel=mix(vec3(.046,.064,.094),vec3(.22,.28,.32),max(brace,channel));
    diffuseColor.rgb=mix(steel,vec3(.55,.046,.018),flange);
    float strip=(1.-smoothstep(.15,.38,abs(u-17.6)))*step(mod(ribs.x,24.),16.);
    totalEmissiveRadiance+=vec3(1.6,.58,.15)*strip;
    `,
      );
  });
}

export function createAlpineRoad({ track, shape }) {
  const group = new T.Group();
  group.name = 'Alpine Rush / ski flying hill';
  const grain = shape ? null : alpineGrain();
  const materials = {
    deck: shape
      ? new T.MeshStandardMaterial({ color: 0x62758f })
      : finish(track, grain, false),
    rail: shape
      ? new T.MeshStandardMaterial({ color: 0xe32826 })
      : finish(track, grain, true),
    structure: new T.MeshStandardMaterial({
      color: 0x667483,
      side: T.DoubleSide,
    }),
  };
  const spine = undercarriage();
  visitSkin(track, (id, geo, { kind, roadBoundary }) => {
    const mesh = new T.Mesh(
      geo,
      id.startsWith('spine-') ? spine : materials[kind],
    );
    mesh.name = 'Alpine Rush / ' + id;
    mesh.userData.drivingSurface = mesh.userData.roadSurface = kind === 'deck';
    mesh.receiveShadow = mesh.castShadow = true;
    declareCollisionSolid(mesh, {
      id,
      kind,
      roadBoundary,
      routeCoordinates: geo.attributes.roadCoord
        ? { attribute: 'roadCoord', distance: 0, lateral: 1 }
        : undefined,
    });
    geo.computeBoundingBox();
    group.add(mesh);
  });
  fadeSunShadowEdges(group);
  const spans = [...group.children];
  return {
    group,
    setReflection(texture) {
      for (const m of [materials.deck, materials.rail]) {
        m.envMap = texture;
        m.needsUpdate = true;
      }
    },
    update({ camera }) {
      if (!camera) return;
      for (const mesh of spans) {
        const d = mesh.geometry.boundingBox.distanceToPoint(camera.position);
        mesh.visible = d < 2850;
        mesh.castShadow = d < 365;
      }
    },
    dispose() {
      materials.deck.envMap = materials.rail.envMap = null;
      grain?.dispose();
      disposeGroup(group);
      group.clear();
    },
  };
}
