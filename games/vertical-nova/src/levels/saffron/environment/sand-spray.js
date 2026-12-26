import * as T from 'three';
import { RACE_FIELD_SIZE, RACE_ORDER } from '../../../race/roster.js';
import { sandContact } from '../track/sand.js';
import { randomSequence } from './geometry.js';

const highCount = 192;
const lowCount = 84;

// Each instance is a whole ship's pressure wake. Keep the same first particles
// on both presets, interleaving the heavier ballistic grains with the powder.
function sprayGeometry() {
  const geometry = new T.InstancedBufferGeometry();
  const corners = [],
    seeds = [],
    indices = [];
  const random = randomSequence(974);
  for (let i = 0; i < highCount; i++) {
    const side = i % 2 ? 1 : -1;
    corners.push(-1, -1, side, 1, -1, side, 1, 1, side, -1, 1, side);
    const seed = [random(), random(), random(), i % 6 < 2 ? 0 : 1];
    for (let j = 0; j < 4; j++) seeds.push(...seed);
    const a = i * 4;
    indices.push(a, a + 1, a + 2, a, a + 2, a + 3);
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position', new T.Float32BufferAttribute(corners, 3));
  geometry.setAttribute('seed', new T.Float32BufferAttribute(seeds, 4));
  for (const key of ['emitter', 'orientation', 'hull'])
    geometry.setAttribute(
      key,
      new T.InstancedBufferAttribute(
        new Float32Array(RACE_FIELD_SIZE * 4),
        4,
      ).setUsage(T.DynamicDrawUsage),
    );
  return geometry;
}

const vertexShader = `
  attribute vec4 emitter, orientation, hull, seed;
  uniform bool reduced, low;
  varying vec4 grain;
  varying vec2 corner;
  vec3 rotateHull(vec3 p) {
    return p + 2. * cross(orientation.xyz, cross(orientation.xyz, p) + orientation.w * p);
  }
  void main() {
    float side = position.z;
    float power = hull.w;
    float age = fract(seed.x + emitter.w * (2.55 + 1.65 * seed.z));
    bool grit = seed.w > .5;
    float arc = age * (1. - age);
    float outward = (.8 + 2.8 * seed.y) * (.42 + power);
    float rise = (.7 + seed.z * 1.2) * (.3 + power);
    float reach = hull.y * 1.7 + power * 12.;
    if (reduced) {
      outward *= .5;
      reach *= .51;
      rise *= .42;
    }
    // +Z is the bow. A compressed skirt at the chine curls up over the
    // shoulder, then fans out and settles on either side of the drive.
    float x = (.69 + .31 * seed.z) * hull.x + outward * age;
    float y = -.25 + rise * (grit ? 4. * arc : 2.45 * arc + .28 * age);
    float z = hull.y * (.37 + .38 * seed.y) - reach * age;
    vec3 center = emitter.xyz + rotateHull(vec3(side * x, y, z));
    vec4 view = modelViewMatrix * vec4(center, 1.);
    float alpha = hull.z * smoothstep(.0, .09, age) * (1. - smoothstep(.44, 1., age));
    alpha *= smoothstep(.5, 2., -view.z);
    corner = position.xy;
    if (grit) {
      vec3 velocity = rotateHull(vec3(side * outward, rise * 4. * (1. - 2. * age), -reach));
      vec2 along = (modelViewMatrix * vec4(velocity, 0.)).xy;
      vec2 across = normalize(vec2(-along.y, along.x) + vec2(1.e-5));
      view.xy += (across * corner.y + along * corner.x * .61) * (.011 + .017 * seed.z);
      alpha *= reduced ? 0. : .95 * smoothstep(.0, .26, power);
    } else {
      view.xy += corner * (.42 + age * (1.08 + 1.42 * power)) * (.76 + .71 * seed.y);
      alpha *= low ? .59 : .35;
    }
    grain = vec4(seed.y, age, alpha, seed.w);
    // Cull transparent quads here, especially billows at the cockpit near plane.
    gl_Position = alpha > .0001 ? projectionMatrix * view : vec4(2., 2., 2., 1.);
  }`;

const fragmentShader = `
  uniform highp sampler3D mineral;
  varying vec4 grain;
  varying vec2 corner;
  void main() {
    float r2 = dot(corner, corner);
    float alpha = grain.z;
    vec3 tint;
    if (grain.w > .5) {
      tint = mix(vec3(.115, .045, .012), vec3(1.48, 1.06, .56), step(.45, grain.x));
      alpha *= 1. - smoothstep(.24, 1., r2);
    } else {
      // The same mineral noise as the dunes, advected through the cloud.
      vec3 uv = vec3(corner * .21 + grain.x, grain.x + grain.y * .47);
      float billows = texture(mineral, uv).r + .34 * texture(mineral, uv * 3.1).r;
      float density = clamp(billows + .27 - r2, 0., 1.);
      float light = smoothstep(-.54, .87, corner.y + grain.y + .4 - density);
      tint = mix(vec3(.28, .094, .024), vec3(1.26, .82, .37), light);
      alpha *= density * (1. - smoothstep(.39, 1., r2));
    }
    gl_FragColor = vec4(tint, alpha);
    #include <colorspace_fragment>
  }`;

export function createSandSpray(resources, mineral) {
  const geometry = resources.geometry(sprayGeometry());
  const { emitter, orientation, hull } = geometry.attributes;
  const material = resources.material(
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader,
      fragmentShader,
      uniforms: {
        mineral: { value: mineral },
        low: { value: false },
        reduced: { value: false },
      },
    }),
  );
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Saffron / pressure wakes and cast grit';
  mesh.userData.aoExclude = mesh.userData.reflectionExclude = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  function reset() {
    mesh.visible = false;
    geometry.instanceCount = 0;
  }
  reset();

  function emit({ ship, state, motion }, camera, reduced) {
    const contact = sandContact(motion);
    const body = ship?.group;
    if (!contact || !body?.visible) return;
    const distance = camera?.position.distanceTo(body.position) ?? 0;
    const visibility = 1 - T.MathUtils.smoothstep(distance, 110, 190);
    if (!visibility) return;
    const { bounds, rivalId } = body.userData;
    const speed = T.MathUtils.clamp(Math.abs(state.speed) / 90, 0, 1);
    // A lighter veil on rivals keeps the passing lane visible in a pack.
    const strength = visibility * contact * (rivalId ? 0.65 : 1);
    const phase = RACE_ORDER.indexOf(rivalId ?? 'player') * 0.217;
    const index = geometry.instanceCount++;
    const { position, quaternion } = body;
    emitter.setXYZW(
      index,
      position.x,
      position.y,
      position.z,
      phase + (reduced ? 0 : state.time),
    );
    orientation.setXYZW(
      index,
      quaternion.x,
      quaternion.y,
      quaternion.z,
      quaternion.w,
    );
    hull.setXYZW(
      index,
      (bounds.max[0] - bounds.min[0]) * 0.5,
      (bounds.max[2] - bounds.min[2]) * 0.5,
      strength * (0.36 + 0.64 * T.MathUtils.smoothstep(speed, 0, 0.6)),
      speed,
    );
  }

  return {
    mesh,
    reset,
    update(frame) {
      reset();
      if (
        frame.reviewing ||
        !['racing', 'paused', 'results'].includes(frame.mode)
      )
        return;
      const low = frame.settings?.quality === 'low';
      const reduced = !!frame.settings?.reducedMotion;
      emit(frame, frame.camera, reduced);
      for (const rival of frame.rivals ?? [])
        emit(rival, frame.camera, reduced);
      if (!geometry.instanceCount) return;
      material.uniforms.reduced.value = reduced;
      material.uniforms.low.value = low;
      geometry.setDrawRange(0, (low ? lowCount : highCount) * 6);
      emitter.needsUpdate = orientation.needsUpdate = hull.needsUpdate = true;
      mesh.visible = true;
    },
    getPresentation: () => ({
      emitting: geometry.instanceCount,
      particlesPerHull: mesh.visible ? geometry.drawRange.count / 6 : 0,
    }),
  };
}
