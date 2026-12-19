import * as T from 'three';
import { createSnowDriftLayer } from './drift.js';

function snowLayer(radius, height, capacity, size) {
  const base = new T.PlaneGeometry(1, 1);
  const geometry = new T.InstancedBufferGeometry();
  geometry.index = base.index.clone();
  geometry.setAttribute('position', base.attributes.position.clone());
  geometry.setAttribute('uv', base.attributes.uv.clone());
  base.dispose();
  const seeds = new Float32Array(capacity * 4);
  for (let i = 0; i < seeds.length; i++)
    seeds[i] = (((Math.sin(i * 78.233 + 12.98) * 43758.5453) % 1) + 1) % 1;
  geometry.setAttribute(
    'snowSeed',
    new T.InstancedBufferAttribute(seeds, 4),
  );
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      eye: { value: new T.Vector3() },
      clock: { value: 0 },
      wind: { value: new T.Vector2() },
      strength: { value: 0 },
      fogColor: { value: new T.Color('#91b0cb') },
      fogDensity: { value: 0.0004 },
      stretch: { value: 0 },
    },
    vertexShader: `
  attribute vec4 snowSeed; uniform vec3 eye; uniform float clock; uniform vec2 wind; uniform float stretch;
  varying vec2 snowUv; varying float snowFade; varying float snowDistance;
  void main(){
    float radius=${radius.toFixed(1)};float height=${height.toFixed(1)};
    vec3 p=vec3(snowSeed.x*radius*2.,snowSeed.y*height,snowSeed.z*radius*2.);
    p.xz+=wind*clock*1.6;
    p.x+=sin(clock*.73+snowSeed.w*43.)*.8;
    p.z+=cos(clock*.59+snowSeed.x*25.)*.5;
    p.xz=mod(p.xz-eye.xz+radius,radius*2.)-radius+eye.xz;
    p.y=mod(p.y-clock*(1.1+snowSeed.w*1.8)-eye.y+height*.3,height)-height*.3+eye.y;
    vec3 relative=p-eye;
    float edge=(1.-smoothstep(radius*.62,radius,length(relative.xz)))*(1.-smoothstep(height*.25,height*.7,relative.y));
    vec4 mv=viewMatrix*vec4(p,1.);
    float size=${size.toFixed(3)}*(.35+snowSeed.w*snowSeed.w);
    vec2 velocity=(viewMatrix*vec4(wind.x,-1.6,wind.y,0.)).xy;
    vec2 along=normalize(velocity+vec2(.0001));vec2 across=vec2(along.y,-along.x);
    mv.xy+=(across*position.x+along*position.y*(2.5+stretch*1.6))*size;
    gl_Position=projectionMatrix*mv;
    snowUv=uv;snowDistance=length(mv.xyz);
    snowFade=edge*smoothstep(1.,3.,-mv.z)*(1.-smoothstep(radius*.9,radius*1.6,snowDistance));
  }`,
    fragmentShader: `
  uniform float strength;uniform vec3 fogColor;uniform float fogDensity;
  varying vec2 snowUv;varying float snowFade;varying float snowDistance;
  void main(){float disk=1.-smoothstep(.16,.5,length(snowUv-.5));
    float fog=1.-exp(-fogDensity*fogDensity*snowDistance*snowDistance);
    vec3 color=mix(vec3(.87,.94,1.),fogColor,fog);
    gl_FragColor=vec4(color,disk*snowFade*strength*.89);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Comet / windblown snow';
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return { mesh, geometry, material, capacity };
}

// Two windblown particle volumes and broad soft gusts wrap around the eye.
// Density thins the seed set without changing the opacity of each flake.
export function createCometSnow() {
  const group = new T.Group();
  group.name = 'Comet / gusting snow and ice powder';
  const layers = [
    snowLayer(28, 42, 2400, 0.15),
    snowLayer(120, 140, 4400, 0.43),
    createSnowDriftLayer(),
  ];
  for (const { mesh } of layers) {
    mesh.visible = false;
    group.add(mesh);
  }
  let disposed = false;
  return {
    group,
    update({
      eye,
      time = 0,
      windX = 0,
      windZ = 0,
      intensity = 1,
      density = 1,
      stretch = 0,
    } = {}) {
      if (disposed) return 0;
      const strength = T.MathUtils.clamp(intensity, 0, 1);
      const fraction = T.MathUtils.clamp(density, 0, 1);
      let count = 0;
      for (const layer of layers) {
        layer.geometry.instanceCount = Math.round(
          layer.capacity * strength * fraction,
        );
        layer.mesh.visible = layer.geometry.instanceCount > 0;
        const u = layer.material.uniforms;
        if (eye) u.eye.value.copy(eye);
        u.clock.value = time;
        u.wind.value.set(windX, windZ);
        u.strength.value = Math.min(1, strength * 2.5);
        u.stretch.value = stretch;
        count += layer.geometry.instanceCount;
      }
      return count;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const { geometry, material } of layers) {
        geometry.dispose();
        material.dispose();
      }
      group.clear();
    },
  };
}
