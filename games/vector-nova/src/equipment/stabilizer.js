import * as T from 'three';

// Four gimballed outriggers in hull space, each with a split induction
// collar and an exhaust ribbon. The vent axis points into the drift.
export function createStabilizer() {
  const points = [],
    uvs = [],
    indices = [];
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      for (const part of [0, 1, 2]) {
        const segments = part === 0 ? 10 : 20;
        for (let i = 0; i <= segments; i++) {
          const j = points.length / 3;
          for (const edge of [-1, 1]) {
            points.push(side, end, part);
            uvs.push(i / segments, edge);
          }
          if (i) indices.push(j - 2, j - 1, j, j - 1, j, j + 1);
        }
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), 7);
  const material = new T.ShaderMaterial({
    name: 'Stabilizer / magnetic thrust',
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    blending: T.AdditiveBlending,
    uniforms: {
      age: { value: 0 },
      strength: { value: 0 },
      drift: { value: 0 },
      airborne: { value: false },
      low: { value: false },
      reduced: { value: false },
    },
    vertexShader: `
      uniform float age, drift;
      uniform bool airborne, reduced;
      varying vec2 coord;
      varying float part, power;
      void main() {
        coord = uv;
        float side = position.x, end = position.y;
        part = position.z;
        float drive = max(0., side * drift);
        float wobble = reduced ? 0. : sin(age * 17. + side * end * 2.) * .05;
        power = airborne ? .58 + .42 * drive : .38;
        vec3 root = vec3(side * (end > 0. ? 1.12 : 1.86), .28, end * 1.72);
        vec3 axis = normalize(vec3(side, -.78 + .54 * drive, -.24 - .12 * end));
        vec3 across = normalize(cross(axis, vec3(0.,1.,0.)));
        vec3 up = cross(across, axis);
        float t = uv.x;
        if (part < .5) {
          float reach = airborne ? 1.65 + 1.75 * drive : .94;
          vec3 p = root + axis * (.12 + t * reach * (1. + wobble));
          p.z -= t * t * (airborne ? 1.1 : .44);
          vec3 tangent = normalMatrix * (axis * reach - vec3(0.,0.,t * 2.2));
          vec4 view = modelViewMatrix * vec4(p,1.);
          vec2 width = vec2(-tangent.y,tangent.x);
          view.xy += width / max(.001,length(width)) * uv.y * (.38 - .19 * t);
          gl_Position = projectionMatrix * view;
        } else {
          float a = t * 6.2831853;
          float r = (part < 1.5 ? .32 : .245) + uv.y * .037;
          vec3 p = root + axis * (part * .23) + r * (cos(a) * across + sin(a) * up);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
        }
      }`,
    fragmentShader: `
      uniform float age, strength;
      uniform bool low, reduced;
      varying vec2 coord;
      varying float part, power;
      void main() {
        float t = coord.x, r = abs(coord.y);
        float cycle = reduced ? 0. : age;
        vec3 amber = vec3(1.,.24,.018);
        vec3 hot = vec3(1.,.91,.48);
        vec3 tint;
        float alpha;
        if (part < .5) {
          float fade = (1. - smoothstep(.29, 1., t)) * smoothstep(.0,.09,t);
          float core = exp(-r*r*29.);
          float diamonds = .68 + .32 * cos(t * 34. - cycle * 19.);
          float heat = core * diamonds * (1. - t);
          float sheath = exp(-r*r*3.8);
          float streak = low ? 0. : exp(-abs(r - .66 + t * .44)*24.);
          tint = mix(amber, hot, heat) * (1. + heat);
          alpha = (core + .69 * sheath + .65 * streak) * fade * power;
        } else {
          if (low && part > 1.5) discard;
          float blade = fract(t*3. + cycle * (part < 1.5 ? 1.4 : -1.4));
          if (blade < .12) discard;
          tint = mix(amber, hot, blade * blade);
          alpha = (1. - .4*r) * (.55 + .65 * power);
        }
        gl_FragColor = vec4(tint, min(1.,alpha) * strength);
      }`,
  });
  return new T.Mesh(geometry, material);
}
