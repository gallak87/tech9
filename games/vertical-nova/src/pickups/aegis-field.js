import * as THREE from 'three';
import { DEVICE_COLORS } from './theme.js';

function point(u, v) {
  const angle = u * 1.72;
  const aft = 1 - THREE.MathUtils.smoothstep(v, 0, 0.29);
  const bow = THREE.MathUtils.smoothstep(v, 0.3, 1);
  const width = 2.37 - 0.38 * aft - 1.45 * bow;
  const height = 1.73 - 0.59 * aft - 1.2 * bow;
  return [
    width * Math.sin(angle),
    0.15 + height * Math.cos(angle),
    -3.72 + 7.85 * v - 0.48 * bow * u * u,
  ];
}

// Low draws a single unlit outline. Give the ribs real width so they
// survive at chase distance. From the seat keep just the forward frame.
export function createAegisOutline() {
  const vertices = [];
  function band(edge, count) {
    let [a, b] = edge(0);
    for (let i = 1; i <= count; i++) {
      const [c, d] = edge(i / count);
      vertices.push(...a, ...b, ...c, ...c, ...b, ...d);
      a = c;
      b = d;
    }
  }
  const rib = (v) =>
    band((t) => {
      const u = t * 2 - 1;
      return [point(u, v), point(u, v + 0.014)];
    }, 12);
  rib(0);
  for (const side of [-1, 1]) {
    for (const u of [1, 0.86])
      band((t) => [point(side * u, t), point(side * (u - 0.029), t)], 10);
  }
  rib(0.97);
  const nearStart = vertices.length / 3;
  rib(0.66);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(vertices, 3),
  );
  return { geometry, nearStart };
}

// Wrap a staggered honeycomb around the shoulders, with an open stern for
// the exhausts. Neighbours share positions but have independent pivots so
// each glass tile can lift, turn and shed without spawning particle meshes.
function carapace() {
  const vertices = [],
    tiles = [],
    coordinates = [],
    indices = [];
  const columns = 9,
    rows = 10;
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col < columns + (row % 2); col++) {
      const u = (2 * col - (row % 2) + 1) / columns - 1;
      const v = row / rows;
      const pivot = point(u, v);
      const seed = ((row * 73 + col * 41) % 97) / 97;
      const first = vertices.length / 3;
      function vertex(x, y, edge) {
        vertices.push(...point(x, y));
        tiles.push(...pivot, seed);
        coordinates.push(x, y, edge);
      }
      vertex(u, v, 0);
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        vertex(
          u + (2 * Math.sin(a)) / (Math.sqrt(3) * columns),
          v + (2 * Math.cos(a)) / (3 * rows),
          1,
        );
        indices.push(first, first + k + 1, first + ((k + 1) % 6) + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, data, size] of [
    ['position', vertices, 3],
    ['tile', tiles, 4],
    ['field', coordinates, 3],
  ])
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += 4;
  return geometry;
}

export function createAegisField() {
  const uniforms = {
    color: { value: new THREE.Color(DEVICE_COLORS.aegis) },
    inside: { value: false },
    strength: { value: 0 },
    form: { value: 1 },
    hit: { value: 0 },
    hitSide: { value: 1 },
    breakAge: { value: 0 },
    release: { value: 0 },
    reducedMotion: { value: 0 },
    flowTime: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    name: 'Aegis / layered mint crystal',
    uniforms,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      attribute vec4 tile;
      attribute vec3 field;
      uniform float form, hitSide, breakAge, hit, release, reducedMotion;
      uniform bool inside;
      varying vec3 coord, eye, outward;
      varying vec4 phase;
      void main() {
        coord = field;
        float seed = tile.w;
        float v = (tile.z + 3.72) / 7.85;
        float motion = inside ? 0. : 1. - reducedMotion;
        // Seat the nose as it passes through the gate, then close the
        // shoulders toward the exhausts over the same formation window.
        float lock = smoothstep(0., .29, form + .18 - .86 * (1. - v));
        float open = smoothstep(0., .38, release - .58 * v);
        float seated = mix(1., lock * (1. - open), motion);
        // A strike races from the contacted shoulder across the other plates.
        float distanceToHit = length(tile.xyz - vec3(hitSide * 2., .68, -.6));
        float front = breakAge - distanceToHit * .034;
        float fracture = max(0., front + .012) * motion;
        float flash = hit * exp(-abs(front) * 24.);
        float shed = smoothstep(.0, .39 + seed * .16, fracture);
        phase = vec4(seed, seated, flash, shed);
        vec3 n = normalize(vec3(tile.x * .7, tile.y - .08, tile.z * .16));
        vec3 local = position - tile.xyz;
        float angle = (seed - .5) * 13. * shed;
        local.xy = mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * local.xy;
        vec3 p = tile.xyz + local * mix(.16, 1., seated) * (1. - .95 * shed);
        p += n * ((1. - seated) * (.38 + seed * .33) + fracture * (2. + seed * 5.));
        p.z -= fracture * fracture * (9. + 13. * seed);
        vec4 view = modelViewMatrix * vec4(p, 1.);
        eye = -view.xyz;
        outward = normalMatrix * vec3(position.x * .55, position.y - .12, position.z * .18);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform vec3 color;
      uniform bool inside;
      uniform float strength, hit, flowTime, reducedMotion;
      varying vec3 coord, eye, outward;
      varying vec4 phase;
      void main() {
        float rim = min(1. - abs(coord.x), min(coord.y, 1. - coord.y) * 2.);
        if (rim < 0.) discard;
        float grazing = 1. - abs(dot(normalize(eye), normalize(outward)));
        float fresnel = grazing * grazing;
        float edge = 1. - coord.z;
        float aa = max(.008, fwidth(edge));
        float seam = 1. - smoothstep(.012, .036 + aa, edge);
        float rail = exp(-rim * 65.) + .22 * exp(-rim * 13.);
        float scan = abs(fract(coord.y * .56 + flowTime * .36) - .5);
        float sweep = exp(-scan * 32.) * (1. - reducedMotion);
        float energy = phase.z + 2.4 * phase.y * (1. - phase.y);
        float line = seam * (.11 + .24 * phase.x + .45 * sweep + .55 * hit);
        float light = rail + line + fresnel * .4 + energy * (.25 + seam) + .35 * phase.w;
        float alpha = .045 + .05 * phase.x + .14 * fresnel + .11 * sweep + light;
        vec3 tint = mix(vec3(.004,.23,.24), color, min(1., .35 + light));
        tint += vec3(.026,.65,.34) * (light + sweep * .52);
        tint += vec3(.78,.88,1.) * (energy * (.19 + .84 * seam) + rail * .59);
        tint += vec3(.13,.52,.68) * phase.w;
        if (inside) {
          // The driver sees a border at the edge of the canopy.
          float periphery = smoothstep(.15, .8, length(eye.xy) / max(.1, abs(eye.z)));
          alpha *= .035 + .42 * periphery;
        }
        alpha *= phase.y * (1. - phase.w) * strength;
        gl_FragColor = vec4(tint, min(.96, alpha));
      }`,
  });
  const shield = new THREE.Mesh(carapace(), material);
  shield.name = 'Aegis / tessellated shell';
  material.onBeforeRender = (_renderer, _scene, camera) => {
    uniforms.inside.value = !!camera.userData.pilot;
    material.side = uniforms.inside.value ? THREE.BackSide : THREE.FrontSide;
  };
  shield.userData.aoExclude = shield.userData.reflectionExclude = true;
  return shield;
}

// Two narrow swept vanes trace each open edge back into the slipstream.
export function createAegisTrail() {
  const geometry = new THREE.PlaneGeometry(2, 2, 3, 1);
  const material = new THREE.ShaderMaterial({
    name: 'Aegis / edge streamers',
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    toneMapped: false,
    uniforms: {
      strength: { value: 0 },
      flowTime: { value: 0 },
    },
    vertexShader: `
      uniform float strength;
      varying vec2 coord;
      void main() {
        float aft = uv.y;
        float side = sign(position.x);
        float edge = abs(position.x) > .5 ? 1. : -1.;
        coord = vec2(edge, aft);
        vec3 p = vec3(side * (2.05 - .4 * aft + edge * .18),
                      .38 + edge * .37 - .16 * aft, -3.43 - aft * (1. + 4. * strength));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      uniform float strength, flowTime;
      varying vec2 coord;
      void main() {
        float gap = abs(abs(coord.x) - .58 * (1. - coord.y));
        float filaments = exp(-gap * 25.) + .25 * exp(-gap * 4.);
        float dash = .72 + .28 * sin(12. * coord.y - 13. * flowTime);
        float fade = (1. - coord.y) * smoothstep(0., .065, coord.y);
        gl_FragColor = vec4(.12, 1., .63, filaments * dash * strength * fade);
      }`,
  });
  // Skip the middle quad, keeping both wings in one submission.
  geometry.setIndex([0, 4, 1, 4, 5, 1, 2, 6, 3, 6, 7, 3]);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -6), 4);
  const trail = new THREE.Mesh(geometry, material);
  trail.name = 'Aegis / dim driving trail';
  trail.userData.aoExclude = trail.userData.reflectionExclude = true;
  trail.visible = false;
  return trail;
}
