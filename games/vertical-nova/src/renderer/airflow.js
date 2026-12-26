import * as T from 'three';
import { seededRandom } from '../track/geometry.js';

// A fixed field of faint glints gives even wide, empty stretches a near
// reference. The eye travels through the field in world metres. No scroll
// clock, history, or route sampling across gaps and alternate decks.
export function createAirflow() {
  const random = seededRandom(1942);
  const points = new Float32Array(448 * 3);
  for (let i = 0; i < points.length; i++) points[i] = random() * 104;
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  geometry.setAttribute('centre', new T.InstancedBufferAttribute(points, 3));
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: { reach: { value: 0 }, amount: { value: 0 } },
    vertexShader: `
      attribute vec3 centre;
      uniform float reach, amount;
      varying float alpha;
      varying vec2 edge;
      void main() {
        vec3 relative=mod(centre-cameraPosition+52.,104.)-52.;
        vec3 eye=mat3(viewMatrix)*relative;
        float range=length(eye);
        float depth=-eye.z;
        float variety=fract(centre.x*.781);
        float span=reach*(.65+.7*variety);
        // Wrap outside the visible sphere. Fade before the near plane,
        // and keep even the distant tip outside the central sightline.
        vec2 lens=vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
        vec2 screen=lens*eye.xy/max(1.,depth+span);
        alpha=amount*smoothstep(6.,16.,depth)*(1.-smoothstep(34.,51.,range))
          *smoothstep(.45,.74,abs(screen.x))*(1.-smoothstep(.35,.76,abs(screen.y)));
        if (alpha<=0.) { gl_Position=vec4(2.,2.,2.,1.); return; }
        edge=position.xy;
        vec2 normal=normalize(vec2(-eye.y,eye.x));
        eye.xy+=normal*position.x*depth*.0032*(1.-.72*position.y);
        eye.z-=span*position.y;
        gl_Position=projectionMatrix*vec4(eye,1.);
      }`,
    fragmentShader: `
      varying float alpha;
      varying vec2 edge;
      void main() {
        float taper=(1.-abs(edge.x))*smoothstep(0.,.16,edge.y)*(1.-edge.y);
        gl_FragColor=vec4(.58,.81,1.,alpha*taper);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Peripheral airflow';
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.userData.aoExclude = true;
  mesh.userData.reflectionExclude = true;
  return {
    mesh,
    update(active, speed, { boost = 0, draft = 0 }, catapulting) {
      const rush = T.MathUtils.smoothstep(speed, 50, 175);
      mesh.visible = active && rush > 0;
      if (!mesh.visible) return;
      const thrust = catapulting ? 1 : boost;
      material.uniforms.reach.value = Math.min(
        11,
        speed * (0.02 + thrust * 0.009),
      );
      material.uniforms.amount.value =
        rush * (0.34 + thrust * 0.16) * (1 - draft * 0.65);
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
