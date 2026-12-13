import * as T from 'three';

// A bank of tapered filings per contact. The local feed runs across X and
// the workpiece travels along +Z. All active contacts share one draw.
const count = 96;
const vertexShader = `
  attribute vec4 source, orientation, work, seed;
  varying vec2 uvSpark;
  varying vec3 radiance;
  vec3 rotatePart(vec3 v){
    return v + 2.*cross(orientation.xyz, cross(orientation.xyz,v)+orientation.w*v);
  }
  void main(){
    float side = position.z;
    float speed = work.z;
    float power = abs(work.w);
    float feed = sign(work.w);
    float lifetime = .105+.16*seed.z;
    float age = fract(seed.x + source.w/lifetime);
    float t = age*lifetime;
    // Hot fragments break off both edges. Moving teeth throw more sparks
    // towards the feed side. A few faster, high arcs clear the shoulders.
    vec3 root = vec3(side*work.x*(.36+.57*seed.y), -.21, work.y*(.94-1.51*seed.w));
    vec3 v = vec3(side*(5.+14.*seed.y)+feed*4.,
                  2.8+12.*seed.z*seed.z, -6.-speed*(.36+.59*seed.w));
    // Shallow ricochets at the leading edge skim past the driver's periphery.
    if(seed.w<.16){
      root.x = side*work.x*(.36+.28*seed.y);
      v = vec3(side*(5.+6.*seed.y)+feed*1.5, 10.+7.*seed.z, -2.-speed*.055);
    }
    vec3 p = root + v*t;
    p.y -= 32.*t*t;
    v.y -= 64.*t;
    vec4 eye = modelViewMatrix * vec4(source.xyz+rotatePart(p),1.);
    vec3 velocity = mat3(modelViewMatrix)*rotatePart(v);
    // Project the tangent, including perspective motion towards the camera.
    float depth = max(.25,-eye.z);
    vec2 travel = velocity.xy+velocity.z*eye.xy/depth;
    vec2 along = normalize(travel+vec2(.0001,0.));
    vec2 across = vec2(-along.y,along.x);
    float trail = clamp(length(travel)*(.008+.012*seed.y),.085,1.35);
    float width = (.023+.030*seed.z)*clamp(depth/13.,.23,1.)*clamp(depth/25.,1.,2.8);
    uvSpark = position.xy;
    eye.xy += along*uvSpark.x*trail*.5 + across*uvSpark.y*width;
    float light = power*(1.-smoothstep(.15,1.,age))*smoothstep(-.55,-.24,p.y);
    light *= smoothstep(.8,2.4,depth)*(.7+.55*seed.y);
    radiance = mix(vec3(6.,2.68,.63),vec3(1.65,.19,.012),sqrt(age))*light;
    gl_Position = light>.005 ? projectionMatrix*eye : vec4(2.,2.,2.,1.);
  }`;
const fragmentShader = `
  varying vec2 uvSpark;
  varying vec3 radiance;
  void main(){
    float tail = .5+.5*uvSpark.x;
    float y = uvSpark.y/(.52+.48*tail);
    float core = exp(-9.*y*y)+.19*exp(-2.6*y*y);
    float taper = smoothstep(0.,.56,tail)*(1.-smoothstep(.79,1.,tail));
    gl_FragColor = vec4(radiance*core*taper,1.);
    #include <colorspace_fragment>
  }`;

export function createGrindingSparks(capacity) {
  const geometry = new T.InstancedBufferGeometry();
  const points = [],
    seeds = [],
    indices = [];
  let key = 571;
  function draw() {
    key = (Math.imul(key, 1664525) + 1013904223) >>> 0;
    return key / 4294967296;
  }
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1;
    const n = 4 * i;
    points.push(-1, -1, side, 1, -1, side, 1, 1, side, -1, 1, side);
    const seed = [draw(), draw(), draw(), draw()];
    for (let j = 0; j < 4; j++) seeds.push(...seed);
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute('seed', new T.Float32BufferAttribute(seeds, 4));
  for (const name of ['source', 'orientation', 'work'])
    geometry.setAttribute(
      name,
      new T.InstancedBufferAttribute(
        new Float32Array(capacity * 4),
        4,
      ).setUsage(T.DynamicDrawUsage),
    );
  const { source, orientation, work } = geometry.attributes;
  const material = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Worldkit / grinding sparks';
  mesh.frustumCulled = false;
  mesh.visible = false;
  geometry.instanceCount = 0;
  return {
    mesh,
    begin(low) {
      geometry.instanceCount = 0;
      geometry.setDrawRange(0, 6 * (low ? count / 2 : count));
    },
    emit(position, quaternion, time, halfWidth, halfLength, speed, feed) {
      const index = geometry.instanceCount;
      if (index >= capacity) return;
      source.setXYZW(index, position.x, position.y, position.z, time);
      orientation.setXYZW(
        index,
        quaternion.x,
        quaternion.y,
        quaternion.z,
        quaternion.w,
      );
      work.setXYZW(index, halfWidth, halfLength, speed, feed);
      geometry.instanceCount++;
    },
    end() {
      mesh.visible = geometry.instanceCount > 0;
      if (mesh.visible)
        source.needsUpdate = orientation.needsUpdate = work.needsUpdate = true;
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
