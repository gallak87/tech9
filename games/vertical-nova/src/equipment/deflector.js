import * as T from 'three';

// Paired swept blades leave the engine outlets clear. The shoulder plates
// follow the fuselage while the prow forms a narrow wedge in front of it.
const profile = [
  [0, 4.44, 0.88],
  [1.31, 3.42, 1.05],
  [2.03, 1.67, 1.31],
  [2.44, -0.48, 1.5],
  [2.38, -2.63, 1.63],
  [1.52, -3.82, 1.45],
  [0, -4.01, 0.97],
];

function armor() {
  const points = [],
    uvs = [],
    normals = [],
    indices = [];
  for (const side of [-1, 1]) {
    for (let i = 1; i < profile.length; i++) {
      const [ax, az, ah] = profile[i - 1];
      const [bx, bz, bh] = profile[i];
      const base = points.length / 3;
      const normal = new T.Vector2(side * (az - bz), bx - ax).normalize();
      // The upper edge is inset and swept aft. The aft blades have a
      // shorter skirt, so the exhaust remains visible from chase view.
      for (const v of [0, 1]) {
        for (const u of [0, 1]) {
          const f = 0.025 + u * 0.95;
          const x = T.MathUtils.lerp(ax, bx, f);
          const z = T.MathUtils.lerp(az, bz, f);
          const h = T.MathUtils.lerp(ah, bh, f);
          const bottom = i === 6 ? 0.75 : -0.23;
          points.push(
            side * x * (1 - v * 0.19),
            T.MathUtils.lerp(bottom, h, v),
            z - v * (0.24 + 0.105 * z),
          );
          uvs.push(u, v);
          normals.push(normal.x, normal.y);
        }
      }
      indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('outward', new T.Float32BufferAttribute(normals, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += 1.5;
  return geometry;
}

export function createDeflector() {
  const uniforms = {
    phase: { value: 0 },
    strength: { value: 0 },
    direction: { value: new T.Vector2(0, -1) },
    block: { value: 0 },
    release: { value: 0 },
    reduced: { value: false },
    low: { value: false },
    pilot: { value: false },
  };
  const material = new T.ShaderMaterial({
    name: 'Deflector / cobalt vanes',
    uniforms,
    side: T.DoubleSide,
    forceSinglePass: true,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      attribute vec2 outward;
      uniform vec2 direction;
      uniform float phase, block, release;
      uniform bool reduced;
      varying vec2 blade;
      varying float charge, strike, station;
      void main() {
        blade = uv;
        station = position.z * .112 + .5;
        float incidence = max(0., dot(direction, outward));
        strike = block * pow(incidence, 6.);
        float sweep = .5 - .5 * outward.y;
        charge = reduced ? 1. : smoothstep(0., .125, phase - .12 * sweep);
        vec3 p = position;
        if (!reduced) {
          float fold = max(1. - charge, release);
          p.y = mix(p.y, .44, fold * .94);
          p.xz += outward * (.52 * strike * (1. - block) * 4. - .35 * fold);
          p.z -= fold * .38;
        }
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      varying vec2 blade;
      varying float charge, strike, station;
      uniform float phase, strength;
      uniform bool reduced, low, pilot;
      void main() {
        vec2 p = blade;
        vec2 d = min(p, 1. - p);
        float edge = min(min(d.x,d.y), (d.x + d.y - .134) * .707);
        float aa = clamp(fwidth(edge), .004, .07);
        if (edge < 0.) discard;
        float line = 1. - smoothstep(.009, .017 + aa, edge);
        float rail = exp(-abs(p.y - .86) * 34.) * smoothstep(.05,.14,d.x);
        float chase = reduced ? 0. : exp(-abs(fract(station*.6 + phase*.58)-.5)*27.);
        float etch = 0.;
        if (!low) {
          // Three slanted conductor cuts recessed in the lower bezel.
          float mark = p.x + .21 * p.y;
          etch = step(.18,mark) * step(mark,.42) * step(.095,p.y) * step(p.y,.215)
               * step(.46,fract((mark-.18)*12.5));
          etch += .38 * exp(-abs(edge - .068)*94.);
        }
        float flare = 3. * charge * (1. - charge) + strike * (reduced ? .36 : 1.);
        float glow = exp(-edge*13.) * .55 + .14 * chase;
        float light = line + .85 * rail + etch + glow + flare;
        vec3 blue = mix(vec3(.008,.047,.49), vec3(.018,.5,1.), clamp(light,0.,1.));
        blue += vec3(.54,.92,1.) * (line*.64 + rail + .58*etch + .4*chase + flare);
        float alpha = (low ? .035 : .095 + .06 * p.y) + .86 * light;
        if (pilot) alpha *= .1;
        gl_FragColor = vec4(blue, min(.96, alpha) * strength * (.3 + .7 * charge));
      }`,
  });
  material.onBeforeRender = (_renderer, _scene, camera) => {
    uniforms.pilot.value = !!camera.userData.pilot;
  };
  return new T.Mesh(armor(), material);
}

// The blocked shot skips off the contacted vane. All splinters share a
// single draw, and their lengths and travel are sampled from block age.
export function createRicochet() {
  const points = [],
    uvs = [];
  for (let i = 0; i < 28; i++) {
    const angle = i * 2.39996;
    const radial = 0.3 + (0.7 * ((i * 13) % 29)) / 29;
    for (const [u, v] of [
      [-1, 0],
      [1, 0],
      [0, 1],
    ]) {
      points.push(
        Math.cos(angle) * radial,
        Math.sin(angle) * radial,
        0.3 + (i % 7) * 0.17,
      );
      uvs.push(u, v);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), 7);
  const material = new T.ShaderMaterial({
    uniforms: { age: { value: 0 } },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform float age;
      varying vec2 coord;
      void main() {
        coord = uv;
        float speed = (1. - exp(-age * 3.)) * 3.;
        vec3 p = position * (speed + uv.y * (1.35 - age));
        p.y += .22 * speed - age * age;
        p.xy += normalize(vec2(-position.y,position.x)) * uv.x * (.09 - .075 * age);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      uniform float age;
      varying vec2 coord;
      void main() {
        float core = 1. - abs(coord.x);
        vec3 light = mix(vec3(.025,.31,1.), vec3(.67,1.,1.), core * core);
        gl_FragColor = vec4(light, core * (1. - age) * (1. - coord.y));
      }`,
  });
  return new T.Mesh(geometry, material);
}
