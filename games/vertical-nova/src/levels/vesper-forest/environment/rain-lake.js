import * as T from 'three';
import { Water } from '@worldkit/environment/water';
import { createOceanNormals } from '@worldkit/environment/ocean';
import { replaceShader } from '../../../renderer/shader-patch.js';
import { spill } from '../spill-phase.js';
import { makeCrownLake } from './lake.js';

// The public pond surface owns the mirror, clipping, wave sampling and light.
// The lake's own shoreline and draining fork replace the default ellipse.
const lakeSurface = {
  declarations: /* glsl */ `
    varying float lakeRadius;
    uniform sampler2D grain;
    uniform vec4 islands[6];
    uniform vec3 source;
    uniform float flow, mirrorWeight, texel;
  `,
  normal: /* glsl */ `
    vec2 lakeP = worldPosition.xz;
    vec2 mouth = (lakeP - source.xz) * vec2(1.45, 1.);
    float surge = (1. - smoothstep(90.,257.,length(mouth))) * flow;
    vec2 wind = lakeP * vec2(.008, .017) + time * vec2(.004,.011);
    vec2 riffle = texture2D(normalSampler, wind + noise.rg*.03).rg - .5;
    vec2 churn = texture2D(normalSampler, lakeP * vec2(.017,.009) +
        time * vec2(.003,.097)).rg - .5;
    vec2 slopes = noise.rg * .134 + riffle * .22 + surge * churn * .35;
    vec3 surfaceNormal = normalize(vec3(slopes.x, 1., slopes.y));
  `,
  shading: /* glsl */ `
    // The world shadow texel spans several wind ripples. Use the
    // shoreline and six groves for contact and keep the reflection clean.
    float light = .97;
    vec4 ripple = texture2D(grain, wind*.29 + .009 * noise.rg);
    vec4 foamField = texture2D(grain, lakeP*vec2(.0017,.0037) +
        vec2(.006,.046)*time + .009*churn);
    float shore = smoothstep(.70,1.,lakeRadius + .04*(ripple.g-.5));
    vec3 deep = waterColor*(.69 + .32*ripple.r + .14*noise.x);
    vec3 pool = mix(deep,vec3(.026,.38,.33),shore*.72) * light;
    // Soften the reflected foliage by one texel across the wave crests.
    vec2 stepUV = vec2(texel, .42 * texel);
    vec3 mirror = reflectionSample*.56;
    mirror += texture2D(mirrorSampler, clamp(uv+stepUV,.001,.999)).rgb*.22;
    mirror += texture2D(mirrorSampler, clamp(uv-stepUV,.001,.999)).rgb*.22;
    vec3 sky = mix(vec3(.14,.28,.31),vec3(.64,.71,.64),.47+.38*noise.y);
    vec3 reflected = mix(sky,mirror,reflectionValid * mirrorWeight);
    float fresnel = mix(.25,.84,pow(1.-min(theta,1.),2.7));
    albedo = mix(pool,reflected,fresnel);
    for (int i=0;i<6;i++) {
      float radius = length(islands[i].xy-lakeP)/islands[i].z;
      float shade = 1.-smoothstep(.10,1.,radius);
      float wash = 1.-smoothstep(.05,.16,abs(radius-.48+.12*riffle.y));
      albedo *= 1.-shade*.75;
      albedo += vec3(.08,.17,.15)*wash*smoothstep(.46,.77,foamField.g);
    }
    albedo *= 1.-shore*(.58+.21*ripple.x);
    float glare = max(0.,dot(reflect(-eyeDirection,surfaceNormal),sunDirection));
    albedo += sunColor*light*(.41*pow(glare,28.) + 2.6*pow(glare,358.));
    // Wind and rain give way to fast ribbons of white water at the lip.
    float lip = smoothstep(.946,.997,lakeRadius + .032*riffle.x);
    float boil = smoothstep(.34,.77,.63*foamField.b+.37*ripple.g+.27*churn.y);
    float foam = clamp(boil*(lip*.39 + surge*.94),0.,1.);
    albedo = mix(albedo,vec3(.8,.99,.96)*light,foam);
  `,
};

export function addRainLake({ group, lifetime, uniforms }) {
  // Water's local +Z is the plane normal. Undo this transform on the mesh
  // so the rendered vertices coincide with all 240 collision triangles.
  const level = spill.source[1];
  const geometry = lifetime.own(makeCrownLake());
  geometry.translate(0, -level, 0).rotateX(Math.PI / 2);
  const lake = lifetime.own(
    new Water(geometry, {
      waterNormals: lifetime.own(createOceanNormals(128)),
      waterColor: '#118087',
      sunDirection: new T.Vector3(0.76, 0.52, 0.42).normalize(),
      sunColor: '#ffdfac',
      distortionScale: 7,
      surface: lakeSurface,
      fog: true,
    }),
  );
  lake.name = 'Vesper / Rain lake';
  lake.userData.aoExclude = lake.userData.reflectionExclude = true;
  lake.rotation.x = -Math.PI / 2;
  lake.position.y = level;
  lake.receiveShadow = false;
  const { material } = lake;
  material.name = 'Vesper / reflective crown lake';
  material.vertexShader =
    'varying float lakeRadius;\n' +
    replaceShader(
      material.vertexShader,
      'void main() {',
      'void main() {\n lakeRadius = uv.x;',
    );
  const mirrorWeight = { value: 0 };
  const texel = { value: 0 };
  Object.assign(material.uniforms, {
    islands: uniforms.islands,
    grain: uniforms.grain,
    flow: uniforms.flow,
    source: uniforms.source,
    time: uniforms.clock,
    mirrorWeight,
    texel,
  });
  material.uniforms.size.value = 1.47;
  group.add(lake);

  // Only the upper water can refresh a reflection while the river is hidden.
  // During the dive keep the surface, sunlight and foam, with no nested pass.
  const reflect = lake.onBeforeRender;
  const lastEye = new T.Vector3();
  let quality;
  lake.onBeforeRender = (renderer, scene, camera) => {
    if (mirrorWeight.value > 0) reflect(renderer, scene, camera);
    else material.uniforms.eye.value.setFromMatrixPosition(camera.matrixWorld);
  };
  return (camera, preset, reflecting) => {
    if (preset !== quality) {
      quality = preset;
      const low = quality === 'low';
      const size = low ? 384 : 768;
      lake.renderTarget.setSize(size, size);
      lake.reflectionStride = low ? 8 : 4;
      texel.value = 1 / size;
      lake.invalidateReflection();
    }
    if (
      reflecting &&
      (!mirrorWeight.value ||
        lastEye.distanceToSquared(camera.position) > 80 ** 2)
    ) {
      lake.invalidateReflection();
    }
    mirrorWeight.value = Number(reflecting);
    lastEye.copy(camera.position);
  };
}
