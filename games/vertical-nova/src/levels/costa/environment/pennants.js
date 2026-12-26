import * as T from 'three';
import { batch } from '../batch.js';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';

export function pennants(group, track, posts) {
  const cloth = new T.MeshStandardMaterial({
    roughness: 0.72,
    side: T.DoubleSide,
  });
  const clock = { value: 0 };
  appendShaderPatch(cloth, '/costa-silk', (shader) => {
    shader.uniforms.breeze = clock;
    shader.vertexShader =
      'uniform float breeze; varying vec2 fabric; varying float fold;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        `
     #include <begin_vertex>
     float u=uv.x,v=uv.y;
     float f=u*9.+breeze+instanceMatrix[3].x*.27+v*1.7;
     fold=sin(f);
     transformed.x=u*(.91-.12*pow(v,4.)-.33*pow(1.-v,6.));
     transformed.z=u*.28*fold;
     transformed.y+=u*.035*cos(f*.66);
     fabric=uv;`,
      );
    shader.fragmentShader =
      'varying vec2 fabric; varying float fold;\n' +
      replaceShader(
        shader.fragmentShader,
        '#include <color_fragment>',
        `
     #include <color_fragment>
     vec2 p=fabric;
     float v=p.y+.056*p.x;
     float trim=1.-smoothstep(.013,.023,abs(v-.16));
     float under=1.-smoothstep(.211,.263,v);
     float crest=abs(abs(p.x-.5)*.75+abs(p.y-.65)*2.-.246);
     float border=smoothstep(.88,.92,p.x);
     vec3 ink=mix(diffuseColor.rgb,vec3(.92,.88,.76),max(border,max(1.-smoothstep(.036,.054,crest),under)));
     diffuseColor.rgb=mix(ink,vec3(1.,.48,.018),trim)*(.88+fold*.18);
     diffuseColor.rgb+=ink*.12;`,
      );
  });
  const flags = batch(
    group,
    new T.PlaneGeometry(1, 1, 6, 7),
    cloth,
    'Costa / regatta pennants',
  );
  const p = new T.Vector3(),
    q = new T.Quaternion();
  const m = track.landmarks;
  const races = [
    0,
    m.regatta + 220,
    m.orchid + 358,
    m.regina - 377,
    m.palace + 266,
    m.capo + 425,
    m.spire + 280,
    m.limone + 470,
    m.vineyard + 207,
    m.campanile + 45,
    m.corniche - 89,
    m.kink - 125,
  ];
  for (const [i, at] of races.entries()) {
    const color = [0x075eb0, 0xbd1735, 0x00928d][i % 3];
    for (let k = -4; k <= 4; k++)
      for (const sign of [-1, 1]) {
        const f = track.sample(at + k * 22);
        const point = (y) =>
          p
            .set(23.54 * sign, y, 0)
            .applyQuaternion(f.quaternion)
            .add(f.position);
        const height = 10.22 + Math.sin(k * 0.84) * 1.28;
        posts.at(
          point(height * 0.5 - 1),
          f.quaternion,
          0.217,
          height + 2,
          0.217,
          0x949ba4,
        );
        posts.at(point(1.63), f.quaternion, 0.56, 3.55, 0.56, 0xc4b189);
        posts.at(
          point(height + 0.19),
          f.quaternion,
          0.39,
          0.38,
          0.39,
          0xe4af32,
        );
        q.setFromAxisAngle(
          new T.Vector3(0, 1, 0),
          sign < 0 ? -2.86 : -0.27,
        ).premultiply(f.quaternion);
        flags.at(
          point(height - 3.69),
          q,
          2.53,
          7.33,
          2.7,
          k % 3 === 0 ? 0x0c346d : color,
        );
      }
  }
  flags.finish();
  return clock;
}
