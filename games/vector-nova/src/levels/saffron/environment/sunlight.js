import * as T from 'three';
import { skullPlacement } from './placements.js';
import { UP } from './geometry.js';

export const saffronSun = new T.Vector3(-0.72, 0.48, 0.49).normalize();

// Cross-sections of the two sunlit windows through the orbital galleries.
// The center rays clear both lips of the actual skull at this solar angle.
// One batch, no frame buffer or screen-space blur.
export function cranialDustLight(track, resources) {
  const skull = skullPlacement(track).matrix;
  const windows = [
    [94, 12],
    [113, 6],
    [128, 17],
    [149, 4],
    [221, 8],
    [238, 14],
    [256, 5],
  ];
  const geometry = resources.geometry(
    new T.CylinderGeometry(1, 1, 1, 16, 1, true),
  );
  const material = resources.material(
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
        varying vec3 eye, radial;
        varying float t;
        void main() {
          vec4 viewPoint = modelViewMatrix * instanceMatrix * vec4(position, 1.);
          eye = -viewPoint.xyz;
          radial = normalMatrix * mat3(instanceMatrix) * normal;
          t = position.y + .5;
          gl_Position = projectionMatrix * viewPoint;
        }`,
      fragmentShader: `
        varying vec3 eye, radial;
        varying float t;
        void main() {
          float chord = max(0., dot(normalize(eye), normalize(radial)));
          float fade = smoothstep(0.,.40,t) * (1.-smoothstep(.74,1.,t));
          fade *= smoothstep(4.,30.,length(eye)) * (1.-smoothstep(320.,610.,length(eye)));
          gl_FragColor = vec4(1.,.64,.29, .12*chord*chord*fade);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  const beams = new T.InstancedMesh(geometry, material, windows.length);
  const rotation = new T.Quaternion().setFromUnitVectors(UP, saffronSun);
  windows.forEach(([depth, radius], i) => {
    const center = new T.Vector3(-10, 3, depth)
      .applyMatrix4(skull)
      .addScaledVector(saffronSun, 47);
    beams.setMatrixAt(
      i,
      new T.Matrix4().compose(
        center,
        rotation,
        new T.Vector3(radius, 184, radius),
      ),
    );
  });
  beams.userData.aoExclude = true;
  beams.name = 'Saffron / light in suspended silt through the orbits';
  return beams;
}
