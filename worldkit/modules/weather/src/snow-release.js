import * as T from 'three';

// Both draws share the same emitter samples. Travel follows normalized time
// since each pair's release, independently of frame history.
const trajectory = `
  attribute vec4 powderSeed, originDelay;
  attribute vec3 velocity;
  uniform vec2 drop;
  uniform float separation, particleScale;
  varying float released;
  vec3 eject(float gravity) {
    float t=max(0.,separation-originDelay.w)/(1.-originDelay.w);
    released=smoothstep(0.,.085,t);
    vec3 p=originDelay.xyz+t*velocity;
    p.y-=t*t*gravity*(.77+.47*powderSeed.y);
    return p;
  }`;

function vector3(value) {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    [0, 1, 2].every(
      (i) =>
        Number.isFinite(value[i]) && Number.isFinite(Math.fround(value[i])),
    )
  );
}

/** A seekable burst of powder and tumbling ice. sampleEmitter runs once per
 * pair and supplies a local origin, velocity per normalized flight and delay. */
export function createSnowRelease({
  count,
  sampleEmitter,
  powderDrop,
  spallDrop,
  particleScale = 1,
} = {}) {
  if (
    !Number.isSafeInteger(count) ||
    count <= 0 ||
    typeof sampleEmitter !== 'function'
  )
    throw new TypeError(
      'Snow release requires a positive integer count and sampleEmitter',
    );
  if (
    ![powderDrop, spallDrop, particleScale].every(
      (n) =>
        Number.isFinite(n) && Math.fround(n) > 0 && Math.fround(n) < Infinity,
    )
  )
    throw new RangeError(
      'Snow release drops and particleScale must be positive',
    );

  const uniforms = {
    separation: { value: 0 },
    opacity: { value: 0 },
    drop: { value: new T.Vector2(powderDrop, spallDrop) },
    particleScale: { value: particleScale },
  };
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < seeds.length; i++)
    seeds[i] = (((Math.sin(i * 42.31 + 7.7) * 43758.5453) % 1) + 1) % 1;
  const seed = new T.InstancedBufferAttribute(seeds, 4);
  const originDelay = new T.InstancedBufferAttribute(
    new Float32Array(count * 4),
    4,
  );
  const velocity = new T.InstancedBufferAttribute(
    new Float32Array(count * 3),
    3,
  );
  for (let i = 0; i < count; i++) {
    const sample = sampleEmitter(seeds.slice(i * 4, i * 4 + 4), i);
    if (
      !vector3(sample?.position) ||
      !vector3(sample.velocity) ||
      !Number.isFinite(sample.delay) ||
      sample.delay < 0 ||
      Math.fround(sample.delay) >= 1
    )
      throw new TypeError(
        'Expected local position, velocity and delay in [0,1)',
      );
    originDelay.setXYZW(i, ...sample.position, sample.delay);
    velocity.setXYZ(i, ...sample.velocity);
  }
  function instances(base) {
    const geometry = new T.InstancedBufferGeometry();
    geometry.copy(base);
    geometry.setAttribute('powderSeed', seed);
    geometry.setAttribute('originDelay', originDelay);
    geometry.setAttribute('velocity', velocity);
    geometry.instanceCount = count;
    base.dispose();
    return geometry;
  }
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader:
      trajectory +
      `
      varying vec3 billow;
      void main(){
        vec3 p=eject(drop.x);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        float size=particleScale*(12.+30.*powderSeed.y)*(.64+separation)*released;
        mv.xy+=position.xy*vec2(.94,1.17)*size;
        gl_Position=projectionMatrix*mv;
        billow=vec3(position.xy,powderSeed.w*29.);
      }`,
    fragmentShader: `
      uniform float opacity;
      varying vec3 billow;
      varying float released;
      float hash(vec2 p) {
        vec3 q=fract(p.xyx*.1031);
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float noise2d(vec2 p) {
        vec2 a=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);
      }
      void main(){
        vec2 p=billow.xy*6.+billow.z;
        float n=noise2d(p)*.53+noise2d(p*2.8)*.3+noise2d(p*7.9)*.17;
        float cloud=smoothstep(0.,.4,.47-length(billow.xy)+.43*(n-.59));
        vec3 lit=mix(vec3(.17,.34,.53),vec3(.88,1.0,1.16),clamp(n+billow.y,0.,1.));
        gl_FragColor=vec4(lit,cloud*opacity*released*(1.-.48*smoothstep(-.29,.23,billow.y)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(instances(new T.PlaneGeometry(1, 1)), material);
  mesh.name = 'Snow release / powder';
  mesh.frustumCulled = false;
  mesh.visible = false;

  const splinters = new T.Mesh(
    instances(new T.OctahedronGeometry(1)),
    new T.ShaderMaterial({
      uniforms,
      vertexShader:
        trajectory +
        `
      varying vec3 ice;
      void main(){
        vec3 p=eject(drop.y);
        float a=powderSeed.x*24.+separation*(powderSeed.w-.5)*13.;
        mat2 roll=mat2(cos(a),sin(a),-sin(a),cos(a));
        vec3 q=position*vec3(.57,1.9,.94);
        q.xz+=vec2(.45,.19)*q.y;
        q.xy=roll*q.xy;
        q.yz=roll*q.yz;
        float size=particleScale*(.46+3.36*powderSeed.y*powderSeed.y)*released*(1.-smoothstep(.8,.99,separation));
        vec3 n=normal;
        n.xy=roll*n.xy;
        n.yz=roll*n.yz;
        ice=mix(vec3(.036,.105,.21),vec3(.84,.98,1.09),smoothstep(-.57,.82,n.y-.2*n.x));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p+q*size,1.);
      }`,
      fragmentShader: `varying vec3 ice;
      void main(){
        gl_FragColor=vec4(ice,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  splinters.frustumCulled = false;
  splinters.name = 'Snow release / ice spalls';
  mesh.add(splinters);

  let disposed = false;
  return {
    mesh,
    splinters,
    update(phase, visibleCount = count) {
      if (disposed) return;
      if (!Number.isFinite(phase) || phase < 0 || phase > 1)
        throw new RangeError('Snow release phase must be in [0,1]');
      if (
        !Number.isInteger(visibleCount) ||
        visibleCount < 0 ||
        visibleCount > count
      )
        throw new RangeError(
          'Snow release visibleCount exceeds the allocated range',
        );
      uniforms.separation.value = phase;
      uniforms.opacity.value = Math.sin(phase * Math.PI) * 0.42;
      mesh.geometry.instanceCount = splinters.geometry.instanceCount =
        visibleCount;
      mesh.visible = visibleCount > 0 && phase > 0.015 && phase < 0.995;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      mesh.removeFromParent();
      mesh.visible = false;
      for (const draw of [mesh, splinters]) {
        draw.geometry.dispose();
        draw.material.dispose();
      }
    },
  };
}
