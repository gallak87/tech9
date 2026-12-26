import {
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
} from 'three';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';

// One camera-facing plume per open bath. The rising steam disperses into the
// same fog as the architecture. All plumes share one draw and ambient clock.
export function bathSteam(sites) {
  const position = [],
    plume = [],
    indices = [];
  for (const site of sites) {
    if (!site.pool) continue;
    const { x, y, z, yaw, bodyDepth } = site;
    const inset = bodyDepth / 2 + 3.68;
    const i = position.length / 3;
    for (const [u, v] of [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 1],
    ]) {
      position.push(
        x + Math.sin(yaw) * inset,
        y + 0.73,
        z + Math.cos(yaw) * inset,
      );
      plume.push(u, v, x * 0.43 - z * 0.17);
    }
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('plume', new Float32BufferAttribute(plume, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += 50;

  const material = new MeshBasicMaterial({
    color: 0xffdfcd,
    transparent: true,
    depthWrite: false,
  });
  const seconds = { value: 0 };
  appendShaderPatch(material, '/momiji-onsen', (shader) => {
    shader.uniforms.uSteam = seconds;
    shader.vertexShader =
      'attribute vec3 plume; varying vec3 vPlume;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <project_vertex>',
        `
        vPlume=plume;
        vec4 mvPosition=modelViewMatrix*vec4(transformed,1.);
        mvPosition.xy+=plume.xy*vec2(15.,29.+11.*sin(plume.z));
        gl_Position=projectionMatrix*mvPosition;
      `,
      );
    shader.fragmentShader =
      /* glsl */ `
      varying vec3 vPlume;
      uniform float uSteam;
      float steamHash(vec2 p){
        vec3 t=fract(p.xyx*vec3(.1031,.124,.1177));
        t+=dot(t,t.yzx+18.9);
        return fract((t.x+t.y)*t.z);
      }
      float mist(vec2 p){
        vec2 u=fract(p),i=floor(p);
        u=u*u*(3.-2.*u);
        return mix(mix(steamHash(i),steamHash(i+vec2(1,0)),u.x),
                   mix(steamHash(i+vec2(0,1)),steamHash(i+vec2(1)),u.x),u.y);
      }
    ` +
      replaceShader(
        shader.fragmentShader,
        '#include <color_fragment>',
        `
      float h=vPlume.y;
      vec2 p=vPlume.xy*vec2(3.7,4.1)+vec2(vPlume.z,-uSteam*.38);
      float curl=mist(p*.67);
      float steam=mist(p+curl)+.42*mist(p*2.2+curl*1.5)+.22*mist(p*5.);
      float drift=h*(curl-.35)*.86;
      float body=1.-smoothstep(.02,.44+h*.29,abs(vPlume.x-drift));
      diffuseColor.a*=.39*body*smoothstep(.0,.13,h)*(1.-smoothstep(.2,1.,h))
        *smoothstep(.46,1.2,steam);
    `,
      );
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'Momiji / open-air baths';
  mesh.userData.reflectionExclude = true;
  return { mesh, seconds };
}
