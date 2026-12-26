import * as T from 'three';

// Both nozzles fire on one side in a single draw. The owner mirrors the
// entire mesh across the hull when the opposite charge fires.
export function createThrusters() {
  const points = [],
    uvs = [],
    indices = [];
  for (const end of [-1, 1]) {
    // Crossed sheets keep the plume visible from above and behind the ship.
    for (const vertical of [false, true]) {
      const start = points.length / 3;
      for (const t of [0, 1]) {
        for (const edge of [-1, 1]) {
          const w = edge * (0.34 + t * 0.12);
          points.push(
            end > 0 ? 0.84 : 1,
            0.33 + (vertical ? w : 0),
            end * 1.25 + (vertical ? 0 : w),
          );
          uvs.push(t, edge);
        }
      }
      indices.push(
        start,
        start + 1,
        start + 2,
        start + 1,
        start + 3,
        start + 2,
      );
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), 6);
  const material = new T.ShaderMaterial({
    name: 'Lateral Thrusters / impulse exhaust',
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    blending: T.AdditiveBlending,
    uniforms: {
      phase: { value: 0 },
      low: { value: false },
      reduced: { value: false },
    },
    vertexShader: `
      uniform float phase;
      uniform bool reduced;
      varying vec2 coord;
      void main() {
        coord = uv;
        float reach = reduced ? 3.1 : 3.3 + smoothstep(0., .25, phase)
                                         - 1.6 * smoothstep(.35, 1., phase);
        vec3 p = position + uv.x * vec3(reach, -.08, -.67);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      uniform float phase;
      uniform bool low, reduced;
      varying vec2 coord;
      void main() {
        float t = coord.x, r = abs(coord.y);
        float knots = low || reduced ? 1. : .84 + .16 * cos(t * 32. - phase * 10.);
        float core = exp(-r*r*28.) * knots * (1. - t);
        float gas = exp(-r*r*4.8);
        float fade = smoothstep(0., .08, t) * (1. - smoothstep(.24, 1., t));
        float power = (1. - smoothstep(.24, 1., phase)) * (reduced ? .6 : 1.);
        vec3 color = mix(vec3(.44, .09, 1.), vec3(1., .96, 1.), core);
        gl_FragColor = vec4(color * 1.5, min(1., gas * .68 + core) * fade * power);
      }`,
  });
  return new T.Mesh(geometry, material);
}
