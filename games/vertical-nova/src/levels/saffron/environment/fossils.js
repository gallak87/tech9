import { replaceShader } from '../../../renderer/shader-patch.js';
import { buildFossilPlacements } from './placements.js';
export { skullPlacement, sandfallAnchors } from './placements.js';
import {
  GRAZER_GROUND_SAMPLES,
  GRAZER_SCALE,
  RISE,
  CHEEK_LIFT,
} from './grazer-path.js';
import { GRAZER_SPEED, GRAZER_TIMES } from '../grazer.js';
import { assetURL } from '../../../assets/url.js';
import * as T from 'three';
import { loadLevelModel } from '../../../assets/level-model.js';
import {
  applyFossilWeathering,
  applyGeologicalWeathering,
  applyCreatureWeathering,
} from './materials.js';
import { instanced, disposeInstances } from './geometry.js';

export const SAFFRON_KIT_URL = assetURL(
  'assets/levels/saffron/leviathan-kit.glb.gz',
);

/** The GLB owns material/geometry families; all repetitions share those buffers. */
export function createFossils(
  track,
  survey,
  resources,
  { loadAsset, shape = false, weatheringTexture, mineralSurface } = {},
) {
  const group = new T.Group();
  group.name = 'Saffron / authored fossil anatomy and displaced dune families';
  const burrower = new T.Group();
  burrower.name = 'Saffron / one living armored burrower';
  group.add(burrower);
  const placements = buildFossilPlacements(track, survey);
  const poseUniforms = {
    time: { value: 0 },
    age: { value: -1 },
    travel: { value: 0 },
    ground: { value: Array(GRAZER_GROUND_SAMPLES).fill(0) },
    minimum: { value: -600 },
    span: { value: 1800 },
    speed: { value: GRAZER_SPEED },
    headGround: { value: 0 },
    exposure: { value: 0 },
    motion: { value: 1 },
  };
  burrower.userData.setPose = (time, pose) => {
    poseUniforms.time.value = time;
    poseUniforms.age.value = pose.age;
    poseUniforms.travel.value = pose.travel;
    poseUniforms.ground.value = pose.path.ground;
    poseUniforms.minimum.value = pose.path.minimum;
    poseUniforms.span.value = pose.path.span;
    poseUniforms.headGround.value = pose.groundHeight;
    poseUniforms.exposure.value = pose.exposure;
    poseUniforms.motion.value = pose.motion;
  };
  if (shape) {
    const material = resources.material(
      new T.MeshStandardMaterial({
        name: 'Saffron / neutral fossil clearance massing',
        color: '#b4afa2',
        roughness: 0.9,
      }),
    );
    const points = Array.from({ length: 25 }, (_, i) => {
      const angle = (Math.PI * i) / 24;
      return new T.Vector3(
        -Math.cos(angle) * 65,
        -12 + Math.sin(angle) * 98,
        0,
      );
    });
    const geometry = resources.geometry(
      new T.TubeGeometry(new T.CatmullRomCurve3(points), 30, 3.5, 6, false),
    );
    const portals = [0, 145, 295].map((z) =>
      placements.skull[0]
        .clone()
        .multiply(new T.Matrix4().makeTranslation(0, 0, z)),
    );
    instanced(
      group,
      'Saffron / neutral skull mouth and occipital clearance',
      geometry,
      material,
      portals,
    );
    instanced(
      group,
      'Saffron / neutral receiving vertebra apertures',
      geometry,
      material,
      [
        ...placements.vertebra,
        ...placements.vertebra_1,
        ...placements.vertebra_2,
      ].slice(0, 6),
    );
  }
  let disposed = false;
  let loaded = false;
  let error = null;
  const materialSet = new Set();
  function accept(gltf) {
    resources.collect(gltf.scene);
    if (disposed) return false;
    gltf.scene.updateMatrixWorld(true);
    for (const name of [
      'skull',
      'scapula',
      'rib',
      'rib_1',
      'rib_2',
      'outcrop',
      'outcrop_1',
      'vertebra',
      'vertebra_1',
      'vertebra_2',
      'dune',
      'dune_1',
      'sandfall',
      'burrower',
    ]) {
      const source = gltf.scene.getObjectByName(name);
      if (!source) throw new Error(`Saffron kit is missing the ${name} module`);
      const inverseRoot = source.matrixWorld.clone().invert();
      source.traverse((object) => {
        if (!object.isMesh) return;
        // These loose flakes in the shared kit hover across both open eye
        // sockets. Leave the integral rim and the whole trabecular web.
        if (
          name === 'skull' &&
          object.name === 'skull_Curved_chipped_cortical_layers'
        )
          return;
        const geometry = resources.geometry(
          object.geometry
            .clone()
            .applyMatrix4(inverseRoot.clone().multiply(object.matrixWorld)),
        );
        if (name === 'skull') attenuateVault(geometry);
        if (
          name === 'sandfall' &&
          object.material.name === 'Saffron_mineral_bands'
        )
          object.material = resources.material(object.material.clone());
        const materials = [object.material].flat();
        for (const material of materials) {
          if (!materialSet.has(material)) {
            materialSet.add(material);
            if (
              [
                'skull',
                'scapula',
                'rib',
                'rib_1',
                'rib_2',
                'vertebra',
                'vertebra_1',
                'vertebra_2',
              ].includes(name) ||
              (name === 'sandfall' &&
                /fossil|chalk|marrow/i.test(material.name))
            )
              applyFossilWeathering(
                material,
                weatheringTexture,
                mineralSurface,
              );
            if (['dune', 'dune_1', 'outcrop', 'outcrop_1'].includes(name))
              applyGeologicalWeathering(material, weatheringTexture);
            if (
              name === 'sandfall' &&
              material.name === 'Saffron_mineral_bands'
            ) {
              material.transparent = true;
              material.opacity = 0.75;
              material.depthWrite = false;
              material.roughness = 1;
              material.color.set('#e9a753');
              material.forceSinglePass = true;
              material.onBeforeCompile = (shader) => {
                shader.uniforms.saffronFlowTime = poseUniforms.time;
                shader.vertexShader = replaceShader(
                  `uniform float saffronFlowTime; varying vec3 vFall;\n${shader.vertexShader}`,
                  '#include <begin_vertex>',
                  '#include <begin_vertex>\nvFall=position;float fallProgress=clamp(-position.y/80.,0.,1.);transformed.x+=sin(position.y*.045+saffronFlowTime*.22)*.22*fallProgress;',
                );
                shader.fragmentShader = replaceShader(
                  `varying vec3 vFall; uniform float saffronFlowTime; float fHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float fNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(fHash(i),fHash(i+vec2(1,0)),f.x),mix(fHash(i+vec2(0,1)),fHash(i+vec2(1,1)),f.x),f.y);}\n${shader.fragmentShader}`,
                  '#include <color_fragment>',
                  `#include <color_fragment>
                    float fallDepth=clamp(-vFall.y/80.,0.,1.);
                    float fallFlight=sqrt(max(.001,fallDepth));
                    float edge=abs(vFall.x+sin(vFall.y*.19)*fallDepth)/(13.+17.*fallDepth);
                    float silhouette=1.-smoothstep(.21,.47,edge);
                    // Constant phase speed in sqrt(depth) produces accelerating
                    // features down the fall rather than a drifting flat veil.
                    float granular=fNoise(vec2(vFall.x*.95,fallFlight*24.-saffronFlowTime*1.65));
                    float channel=fNoise(vec2(vFall.x*.23+sin(vFall.y*.025)*.6,fallFlight*7.-saffronFlowTime*.48));
                    float threads=.5+.5*sin(vFall.x*1.05+channel*3.);
                    float strand=fNoise(vec2(vFall.x*3.1+channel*2.,fallFlight*9.-saffronFlowTime*.92));
                    float density=(.54+.46*smoothstep(.12,.86,threads))*(.72+.28*granular);
                    diffuseColor.a*=silhouette*density*(.52+.74*strand)*(1.-.78*smoothstep(.55,1.,fallDepth));
                    diffuseColor.rgb*=.67+granular*.25+strand*.44;`,
                );
              };
              material.customProgramCacheKey = () =>
                'saffron-accelerating-granular-volume-v7';
            }
            if (name === 'burrower') {
              applyCreatureWeathering(
                material,
                weatheringTexture,
                mineralSurface,
              );
              // Amplify sand-reflected daylight across the filter and flanks.
              // Keep dark overlap seams between the armoured segments.
              const fill = /overlap/.test(material.name)
                ? 1.1
                : /worn_edges/.test(material.name)
                  ? 3.8
                  : /flanks/.test(material.name)
                    ? 1.6
                    : 1.85;
              const wear = !weatheringTexture
                ? ''
                : /armor/.test(material.name)
                  ? `// Wear is baked into the actual shield corner colours.
                  float lip=smoothstep(.53,.97,vColor.r)*smoothstep(6.,16.,vSaffronWorld.y);
                  float salt=smoothstep(.4,.74,sNoise(vSaffronWorld*.25));
                  outgoingLight+=vec3(.64,.37,.135)*lip*(.21+.88*salt);`
                  : /flanks/.test(material.name)
                    ? `// Edge lighting across curved filter lamellae.
                    float face = dot(normal,normalize(mat3(viewMatrix)*vec3(.65,-.17,-.72)));
                    outgoingLight*=mix(1.,.33+1.22*smoothstep(.12,.76,face),smoothstep(4.,24.,vSaffronWorld.z));`
                    : /overlap/.test(material.name)
                      ? `outgoingLight+=vec3(.044,.017,.006)*(1.-smoothstep(-15.,14.,vSaffronWorld.z));`
                      : '';
              const finish = material.onBeforeCompile;
              material.onBeforeCompile = (shader) => {
                finish(shader);
                shader.fragmentShader = replaceShader(
                  shader.fragmentShader,
                  '#include <opaque_fragment>',
                  `vec3 sandLight = normalize(mat3(viewMatrix)*vec3(.9,-.31,.34));
                    float bounce = max(0.,dot(normal,sandLight));
                    float rakeSun = max(0.,dot(normal,normalize(mat3(viewMatrix)*vec3(.55,.38,-.72))));
                    vec3 albedo = diffuseColor.rgb;
                    #ifdef USE_COLOR
                      // The deeply baked occlusion in the study swallows the
                      // filter at speed. Restore midtones on the exposed edges.
                      albedo*=inversesqrt(max(vec3(.12),vColor.rgb));
                    #endif
                    outgoingLight+=albedo*vec3(1.,.81,.58)*${fill.toFixed(2)}*(.16+.64*bounce+.95*rakeSun*rakeSun);
                    #ifdef USE_COLOR
                    ${wear}
                    #endif
                    #include <opaque_fragment>`,
                );
                // The sunlit summit sits above the ankle-high blowing sand.
                // Preserve depth while separating the dark protective scutes.
                shader.fragmentShader = replaceShader(
                  shader.fragmentShader,
                  '#include <fog_fragment>',
                  `#if defined(USE_FOG) && defined(FOG_EXP2)
                    float clearAir = 1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth*.22);
                    gl_FragColor.rgb = mix(gl_FragColor.rgb,fogColor,clearAir);
                  #else
                    #include <fog_fragment>
                  #endif`,
                );
                for (const [key, uniform] of Object.entries(poseUniforms))
                  shader.uniforms[`grazer_${key}`] = uniform;
                const declarations = `
                  uniform float grazer_age, grazer_travel, grazer_minimum, grazer_span;
                  uniform float grazer_headGround, grazer_exposure, grazer_motion, grazer_speed;
                  uniform float grazer_ground[${GRAZER_GROUND_SAMPLES}];
                  float grazerHeight(float distance) {
                    float t=clamp((distance-grazer_minimum)/grazer_span,0.,1.)*${GRAZER_GROUND_SAMPLES - 1}.;
                    int i=min(${GRAZER_GROUND_SAMPLES - 2},int(floor(t)));
                    return mix(grazer_ground[i],grazer_ground[i+1],t-float(i));
                  }
                  float grazerLift(float z) {
                    float age=grazer_age-max(0.,-z)/grazer_speed;
                    float lift=smoothstep(${GRAZER_TIMES[0]},${GRAZER_TIMES[1]},age)*(1.-smoothstep(${GRAZER_TIMES[2].toFixed(1)},${GRAZER_TIMES[3]},age));
                    return ${RISE.toFixed(1)}*(lift-grazer_exposure)
                      +${CHEEK_LIFT.toFixed(1)}*smoothstep(-12.,54.,z)*lift
                      -64.*smoothstep(96.,302.,max(0.,-z));
                  }
                  float grazerY(float z) { return (grazerHeight(grazer_travel+z*${GRAZER_SCALE.z})-grazer_headGround)/${GRAZER_SCALE.y}+grazerLift(z); }
                  float grazerX(float z) { float lag=max(0.,-z);return sin(lag*.019-grazer_age*.83)*smoothstep(10.,205.,lag)*7.*grazer_motion; }
                `;
                shader.vertexShader = replaceShader(
                  replaceShader(
                    `${declarations}\n${shader.vertexShader}`,
                    '#include <beginnormal_vertex>',
                    `#include <beginnormal_vertex>
                    // Inverse transpose of the continuous longitudinal deformation.
                    objectNormal.z -= objectNormal.y*(grazerY(position.z+1.)-grazerY(position.z-1.))*.5
                      +objectNormal.x*(grazerX(position.z+1.)-grazerX(position.z-1.))*.5;`,
                  ),
                  '#include <begin_vertex>',
                  `#include <begin_vertex>
                    transformed.y += grazerY(position.z);
                    transformed.x += grazerX(position.z);`,
                );
              };
              material.customProgramCacheKey = () =>
                'saffron-baked-grazer-forward-breach-v7-' + material.name;
            }
            material.side = T.DoubleSide;
          }
        }
        if (name === 'burrower') {
          const mesh = new T.Mesh(geometry, object.material);
          mesh.name = `Saffron / living ${object.name}`;
          mesh.receiveShadow = true;
          // The normal/depth override sees only the undeformed buried mesh.
          mesh.userData.aoExclude = true;
          mesh.frustumCulled = false;
          burrower.add(mesh);
        } else {
          const mesh = instanced(
            group,
            `Saffron / authored ${name} / ${object.name}`,
            geometry,
            object.material,
            placements[name],
          );
          if (mesh) {
            // Multi-material GLTF primitives inherit Blender data names.
            // Keep the actual root identity for contact sampling.
            mesh.userData.fossilModule = name;
            if (mesh.material.transparent) mesh.userData.aoExclude = true;
            mesh.castShadow = [
              'skull',
              'scapula',
              'rib',
              'rib_1',
              'rib_2',
              'vertebra',
              'vertebra_1',
              'vertebra_2',
            ].includes(name);
          }
        }
      });
    }
    loaded = true;
    return true;
  }
  const canLoad =
    !shape &&
    (loadAsset ||
      (typeof document !== 'undefined' && typeof location !== 'undefined'));
  const ready = canLoad
    ? Promise.resolve()
        .then(() => (loadAsset ?? loadLevelModel)(SAFFRON_KIT_URL))
        .then(accept)
        .catch((reason) => {
          error = reason instanceof Error ? reason.message : String(reason);
          if (!disposed) throw reason;
          return false;
        })
    : Promise.resolve(false);
  return {
    group,
    burrower,
    ready,
    placements,
    getPresentation: () => ({
      loaded,
      error,
      shape,
      skull: {
        start: track.landmarks.skullStart,
        end: track.landmarks.skullEnd,
        length: track.landmarks.skullEnd - track.landmarks.skullStart,
      },
      counts: Object.fromEntries(
        Object.entries(placements).map(([key, entries]) => [
          key,
          entries.length,
        ]),
      ),
    }),
    dispose() {
      disposed = true;
      loaded = false;
      disposeInstances(group);
      group.clear();
    },
  };
}

// The shared GLB already carries short-range occlusion. Tint its inward
// layers here, in unscaled fossil coordinates, where this much larger vault
// shuts out the lavender sky. Keep daylight on the orbital lips and incisors.
function attenuateVault(geometry) {
  const { position, normal, color } = geometry.attributes;
  if (!color) return;
  const smooth = T.MathUtils.smoothstep;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    const inward =
      -(normal.getY(i) * (y - 12) + normal.getX(i) * x) /
      Math.max(1, Math.hypot(y - 12, x));
    const roof = smooth(y, 5, 75);
    const socket = smooth(z, -34, -2) * (1 - smooth(z, 4, 43)) * roof;
    const throat = smooth(z, -13, 38) * (1 - smooth(z, 215, 303));
    const depth =
      Math.min(1, socket * 0.68 + throat * (0.75 + roof * 0.25)) *
      (0.28 + 0.72 * smooth(inward, -0.5, 0.66));
    // The two oval windows are part of the actual mesh. Light their worn
    // edges, with a softer falloff where the rims meet the darker cheek.
    const orbit = Math.min(
      Math.hypot((z - 100) / 42, (y - 56) / 46),
      Math.hypot((z - 218) / 34, (y - 45) / 39),
    );
    const light = smooth(Math.abs(x), 48, 78) * (1 - smooth(orbit, 1.02, 1.42));
    const shadow = depth * (1 - light);
    color.setXYZ(
      i,
      Math.min(1, color.getX(i) * (1 - 0.52 * shadow + 0.63 * light)),
      Math.min(1, color.getY(i) * (1 - 0.65 * shadow + 0.43 * light)),
      Math.min(1, color.getZ(i) * (1 - 0.72 * shadow + 0.19 * light)),
    );
  }
}
