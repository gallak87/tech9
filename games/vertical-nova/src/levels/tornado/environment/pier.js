import * as T from 'three';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';
// Two inset webs and broad chamfers soften both ends of the cast bents.
// Extrusion and cap profiles remain inside the existing rectangular solids.
export function pierProfile(fluted) {
  const contour = [
    [0.5, 0.352],
    [0.352, 0.5],
    ...(fluted
      ? [
          [0.237, 0.5],
          [0.172, 0.428],
          [-0.172, 0.428],
          [-0.237, 0.5],
        ]
      : []),
    [-0.352, 0.5],
    [-0.5, 0.352],
  ];
  const shape = new T.Shape(
    [...contour, ...contour.map(([x, y]) => [-x, -y])].map(
      ([x, y]) => new T.Vector2(x, y),
    ),
  );
  return new T.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false })
    .translate(0, 0, -0.5)
    .rotateX(-Math.PI / 2);
}

export function bridgeFinish() {
  const mat = new T.MeshStandardMaterial({ roughness: 0.68, metalness: 0.22 });
  // Local metres keep stains and pour marks the same size on the short
  // floodway piers and on the tall, inverted section's portal towers.
  return appendShaderPatch(mat, '/county-bridge-v2', (shader) => {
    const varyings = `
      varying vec3 castPoint;
      varying vec3 castSize;
      varying vec3 castNormal;
      varying float castSeed;
      varying float castKind;
    `;
    shader.vertexShader =
      'attribute float surfaceClass;\n' +
      varyings +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        `#include <begin_vertex>
      castSize=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      castPoint=position*castSize;
      castSeed=dot(instanceMatrix[3].xyz,vec3(.17,.09,.23));
      castNormal=normal;
      castKind=surfaceClass;`,
      );
    shader.fragmentShader =
      varyings +
      `
      float pierHash(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1018,.2183,.0964));
        q+=dot(q,q.yzx+19.19);
        return fract((q.x+q.y)*q.z);
      }
      float pierNoise(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(pierHash(i),pierHash(i+vec2(1.,0.)),f.x),
          mix(pierHash(i+vec2(0.,1.)),pierHash(i+1.),f.x),f.y);
      }
    ` +
      replaceShader(
        shader.fragmentShader,
        '#include <metalnessmap_fragment>',
        `
      #include <metalnessmap_fragment>
      vec3 faceAxis=abs(castNormal);
      vec2 panel=faceAxis.y>.75?castPoint.xz:
        vec2(faceAxis.z>faceAxis.x ? castPoint.x : castPoint.z,castPoint.y);
      float px=max(.001,length(fwidth(panel)));
      float runoff=pierNoise(panel*vec2(1.45,.108)+castSeed);
      float grain=pierNoise(panel*5.8+castSeed)-.5;
      float wet=pierNoise(panel*.36+castSeed*.3);
      float textureFade=1.-smoothstep(.07,.58,px);
      float detail=1.-smoothstep(.09,1.1,px);
      if(castKind>.5){
        float y=castPoint.y+castSize.y*.5;
        float top=castSize.y-y;
        float pour=abs(mod(y,4.2)-2.1);
        float seam=(1.-smoothstep(.025,.066+px,pour))*detail;
        float rows=abs(mod(y,2.1)-1.05);
        float tie=length(vec2(abs(abs(panel.x)-2.),rows));
        float tieHole=(1.-smoothstep(.042,.09+px,tie))*textureFade;
        float groove=1.-smoothstep(.94,1.42,abs(castPoint.x));
        float soil=1.-smoothstep(2.,8.+1.5*wet,y);
        float cap=1.-smoothstep(1.,7.6+runoff*2.5,top);
        float shadow=castKind>1.5 ? .26+.42*soil :
          .42*cap+.43*soil+.26*groove*step(.8,faceAxis.z);
        float stain=smoothstep(.51,.86,runoff*.63+wet*.37);
        vec3 cementColor=vec3(.77+.28*wet+.28*grain*textureFade);
        cementColor*=1.-.38*seam-.53*tieHole;
        cementColor*=mix(vec3(1.),vec3(.52,.43,.32),stain);
        diffuseColor.rgb*=cementColor*max(.21,1.-shadow);
        roughnessFactor=clamp(.82-stain*.27+grain*.14,.39,.93);
        metalnessFactor=.018;
      }else{
        float rust=smoothstep(.41,.89,.54*wet+.46*runoff+.25*grain*textureFade);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.194,.068,.026),.52*rust);
        diffuseColor.rgb*=.74+.39*wet+.27*grain*textureFade;
        roughnessFactor=.42+.34*rust;
        metalnessFactor=.5-.27*rust;
        // Pairs of fasteners at both edges of each flange.
        float edge=min(.5*castSize.y-abs(panel.y),.5*castSize.x-abs(panel.x));
        float along=castSize.y>castSize.x?panel.y:panel.x;
        float d=length(vec2(abs(edge-.18),mod(along,.8)-.4));
        float bolt=(1.-smoothstep(.06,.102+px,d))*textureFade;
        diffuseColor.rgb+=vec3(.19,.14,.10)*bolt;
      }
    `,
      );
  });
}
