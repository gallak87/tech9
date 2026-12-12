import * as T from 'three';

import { replaceShader } from './shader.js';

// A diffuse interior and a shallow glint on fresh edges. Use the glacial
// tile at two physical scales. Large air pockets interrupt snow deposition
// while the smaller fracture network breaks up light on the compact faces.
export function createGlacialIceMaterial(texture) {
  const material = new T.MeshLambertMaterial({
    name: 'Stratified glacial ice',
    vertexColors: true,
    side: T.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.glacier = { value: texture };
    shader.vertexShader = replaceShader(
      `attribute float iceRole, iceRoughness;
      varying vec3 icePoint, iceAxis;
      varying vec2 iceKind;
      ` + shader.vertexShader,
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vec4 p=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        p=instanceMatrix*p;
      #endif
      icePoint=p.xyz;
      iceAxis=transformDirectionByInverseViewMatrix(transformedNormal,viewMatrix);
      iceKind=vec2(iceRole,iceRoughness);
      `,
    );
    shader.fragmentShader = replaceShader(
      `uniform sampler2D glacier;
      varying vec3 icePoint,iceAxis;
      varying vec2 iceKind;
      float inclusion(vec2 uv) {
        return dot(texture2D(glacier,uv).rgb,vec3(.24,.56,.20));
      }
      ` + shader.fragmentShader,
      '#include <color_fragment>',
      `
      #include <color_fragment>
      vec3 n=normalize(iceAxis);
      vec3 w=n*n; w*=w;w/=max(.001,w.x+w.y+w.z);
      vec3 p=icePoint;
      // The slow fold spans neighbouring faces and persists at racing distance.
      float beds=inclusion(vec2(dot(p.xz,vec2(.67,.74)),p.y*.69)*.0061);
      float level=p.y+.12*p.z-.056*p.x+21.*beds;
      float ripple=inclusion(vec2(p.x+.53*p.z,level*3.8)*.011);
      vec3 q=(p+vec3(1.,.65,-.5)*beds*1.8)*.032;
      float detail=dot(w,vec3(inclusion(q.zy),inclusion(q.xz+.28),inclusion(q.xy+.52)));
      float chip=smoothstep(.39,.67,detail);
      float rock=1.-step(.5,iceKind.x);
      float fresh=step(2.5,iceKind.x);
      float mantle=1.-step(.47,abs(iceKind.x-2.));
      float snow=smoothstep(.26,.71,n.y*.74+detail*.48+beds*.38-.095+mantle*.53)*(1.-rock);
      float clarity=clamp((beds-.21)*2.7,0.,1.);
      float strata=smoothstep(.33,.51,ripple);
      float crack=chip*(.25+.58*clarity);
      vec3 dense=diffuseColor.rgb*mix(vec3(.57,.71,.86),vec3(.88,.99,1.09),clarity);
      dense*=.64+detail*.73+ripple*.29;
      dense+=vec3(.066,.108,.132)*(strata*.19+crack)*(.39+fresh);
      vec3 basalt=diffuseColor.rgb*vec3(.53,.59,.76)*(.32+1.12*detail+strata*.34);
      vec3 frost=vec3(.74,.867,.98)*(.72+detail*.68);
      diffuseColor.rgb=mix(mix(dense,basalt,rock),frost,snow);
      `,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <normal_fragment_maps>',
      `
      #include <normal_fragment_maps>
      float relief=detail*.16+ripple*.044+chip*.035;
      vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
      vec3 r1=cross(dy,normal),r2=cross(normal,dx);
      float det=dot(dx,r1);
      vec3 slope=dFdx(relief)*r1+dFdy(relief)*r2;
      normal=normalize(max(.000001,abs(det))*normal-sign(det)*slope);
      `,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <opaque_fragment>',
      `
      // Directional glints and grazing scatter break up the dense blue core.
      vec3 eye=normalize(vViewPosition);
      float grazing=1.-clamp(dot(normal,eye),0.,1.);
      float sheen=0.;
      #if NUM_DIR_LIGHTS > 0
        vec3 reflected=reflect(-eye,normal);
        sheen=pow(max(0.,dot(reflected,directionalLights[0].direction)),28.);
      #endif
      float edge=grazing*grazing*grazing;
      float ice=(1.-snow)*(1.-rock);
      outgoingLight+=vec3(.20,.32,.44)*(.25*edge+sheen*.62)*(.98-iceKind.y);
      outgoingLight+=vec3(.021,.077,.138)*ice*(.19+fresh*.44+crack)*(.31+clarity);
      // The buried core picks up diffuse blue light from the ice around it.
      outgoingLight+=vec3(.012,.039,.075)*rock*(.22+detail*1.3+strata*.26);
      #include <opaque_fragment>
    `,
    );
  };
  return material;
}

// Snow settles on the high windward ridges. Measure the cap in the original
// Blender template so it stays attached through non-uniform instance scaling.
export function packSnow(geometry, bounds = geometry.boundingBox) {
  if (!bounds || bounds.max.y <= bounds.min.y)
    throw new RangeError('Ice crown needs nonempty vertical bounds');
  const { position, color, iceRoughness } = geometry.attributes;
  const height = bounds.max.y - bounds.min.y;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    const crown =
      (y - bounds.min.y) / height +
      0.035 * Math.sin(0.16 * z + 0.055 * x) +
      0.017 * Math.sin(0.23 * x);
    const drift = T.MathUtils.smoothstep(crown, 0.824, 0.97);
    const deep = 0.44 + 0.56 * T.MathUtils.smoothstep(crown, 0.22, 0.84);
    const amount = 1 - drift;
    color.setXYZ(
      i,
      color.getX(i) * deep * amount + 0.78 * drift,
      color.getY(i) * deep * amount + 0.88 * drift,
      color.getZ(i) * deep * amount + 0.97 * drift,
    );
    iceRoughness.setX(i, iceRoughness.getX(i) * amount + 0.85 * drift);
  }
}
