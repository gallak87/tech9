import * as T from 'three';
import { assetURL } from '../../assets/url.js';
import { createLifetime } from '../../core/lifecycle.js';
import { resourcesFor } from '../index.js';
import { loadFleetGLTF } from '../texture-loader.js';
import { pilotPitch } from '../../camera/cockpit.js';
import { createInstruments } from './instruments.js';
import { fitPilot } from './driver.js';
import { bindAirframe } from './airframe.js';

export async function loadCockpit(spec, reflection) {
  const { scene, parser } = await loadFleetGLTF(
    assetURL(`assets/ships/${spec.id}/cockpit.glb`),
  );
  const optics = await readPilotOptics(scene, parser);
  return createCockpit(spec, reflection, scene, optics);
}

// The inner finish is not a second glass mesh. It uses the actual canopy's
// vertices, with the baked cabin reflection mapped in exterior vertex order.
export async function readPilotOptics(scene, parser) {
  const hull = scene.userData.pilotHull;
  if (!hull) return null;
  const [glass, uv] = await Promise.all([
    parser.getDependency('material', hull.glass),
    parser.getDependency('accessor', hull.uv),
  ]);
  return { glass, uv };
}

// The light lenses form two banks running from the centre outwards.
// Work in cabin space so the exporter's choice of mesh origin is immaterial.
function createLamps(mesh, accent, lifetime) {
  const { geometry } = mesh;
  const positions = geometry.getAttribute('position');
  const distances = new Float32Array(positions.count);
  const vertex = new T.Vector3();
  mesh.updateWorldMatrix(true, false);
  let inner = Infinity,
    outer = 0;
  for (let i = 0; i < positions.count; ++i) {
    vertex.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
    distances[i] = Math.abs(vertex.x);
    inner = Math.min(inner, distances[i]);
    outer = Math.max(outer, distances[i]);
  }
  const colors = new T.BufferAttribute(
    new Float32Array(positions.count * 3),
    3,
  );
  colors.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('color', colors);
  mesh.material = lifetime.own(
    new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  );
  const off = new T.Color(0x24364a);
  const cold = new T.Color(0x8df2ff);
  const hot = new T.Color(accent);
  const count = 8;
  const slots = Uint8Array.from(distances, (x) =>
    Math.min(count - 1, Math.floor(((x - inner) * count) / (outer - inner))),
  );
  let previous = -1;
  return (power) => {
    const lit = Math.ceil(T.MathUtils.clamp(power, 0, 1) * count);
    if (lit === previous) return;
    previous = lit;
    for (let i = 0; i < slots.length; ++i) {
      const c = slots[i] >= lit ? off : slots[i] >= 6 ? hot : cold;
      colors.setXYZ(i, c.r, c.g, c.b);
    }
    colors.needsUpdate = true;
  };
}

// Reflection angle at the shoulder of each curved pane, measured as the
// cosine from the ship's forward axis.
const canopyShoulder = {
  kestrel: 0.654,
  shrike: 0.709,
  bastion: 0.636,
  needle: 0.65,
};

// Reflect the fixed controls at the glass edges. The circuit probe
// supplies moving highlights independent of the cabin reflection.
function bondGlass(material, id) {
  if (!material.emissiveMap) throw new Error('Missing cockpit reflection');
  material.depthWrite = false;
  material.transparent = true;
  material.forceSinglePass = true;
  material.opacity = 0.035;
  material.metalness = 0.89;
  material.roughness = 0.118;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.shoulderCosine = { value: canopyShoulder[id] };
    shader.fragmentShader =
      'uniform float shoulderCosine;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 lensRay = normalize(-vViewPosition);
      float edge = smoothstep(.30,.79,abs(lensRay.x));
      float crown = smoothstep(.025,.42,lensRay.y);
      float grazing = pow(1.0-abs(dot(lensRay,normal)),2.0);
      float coat = max(crown,edge*.51);
      float strength = max(edge,crown*.85);
      vec3 sky = max(vec3(0.),outgoingLight-totalEmissiveRadiance);
      vec3 echo = totalEmissiveRadiance;
      float visible = max(echo.r,max(echo.g,echo.b));
      diffuseColor.a = min(.78,opacity+.103*grazing+.41*coat+visible*strength*.031);
      outgoingLight = sky*mix(vec3(.5,.65,.78),vec3(.137,.185,.256),coat);
      outgoingLight += vec3(.007,.014,.024)*(coat+grazing);
      // Dark lacquer reflects weakly. Keep the thin metal edges and
      // bright indicators even where the shoulder falls into shadow.
      float glint = smoothstep(.095,.31,echo.g);
      outgoingLight += echo * strength * (.062+.184*glint);
      // A dim return in the curved glass. Reflect the eye ray off the
      // actual pane in cabin space so the arc slides with the driver's head.
      vec3 bounce = transformDirectionByInverseViewMatrix(reflect(lensRay, normal), viewMatrix);
      float arc = shoulderCosine + .072*smoothstep(.22,.56,lensRay.y)
                 - .045*smoothstep(.02,.31,-lensRay.y);
      float d = -bounce.z - arc;
      float outer = smoothstep(.20,.52,abs(lensRay.x)) * (1. - smoothstep(.04,.31,-lensRay.y));
      float feather = 1. - smoothstep(.0,.061,abs(d+.016));
      float rim = 1. - smoothstep(.0,.006,abs(d));
      float inner = 1. - smoothstep(.0,.0028,abs(d-.011));
      float reflectionAlpha = outer * (.024*feather + .059*rim + .017*inner);
      vec3 shine = vec3(.45,.56,.67) + min(sky,vec3(.8))*.16;
      // Composite over the existing tint without adding another glass pass.
      float tintAlpha = (1.-reflectionAlpha)*diffuseColor.a;
      diffuseColor.a = tintAlpha + reflectionAlpha;
      outgoingLight = (tintAlpha*outgoingLight + reflectionAlpha*shine)/diffuseColor.a;
      #include <opaque_fragment>
    `,
      );
  };
}

// This instance owns one exported interior. The circuit probe belongs to
// the renderer. Register file resources before binding the live displays.
export function createCockpit(spec, reflection, model, optics) {
  const lifetime = createLifetime();
  try {
    const { geometries, materials, textures } = resourcesFor(model);
    if (optics) {
      materials.add(optics.glass);
      if (optics.glass.emissiveMap) textures.add(optics.glass.emissiveMap);
    }
    for (const resource of [...geometries, ...materials, ...textures])
      lifetime.own(resource);
    for (const texture of textures) {
      texture.anisotropy = 4;
      lifetime.defer(() => texture.image?.close?.());
    }
    const prefix = spec.id + '_';
    let airframe;
    const glass = [...materials].find((material) => material.name === 'Glass');
    if (
      !glass ||
      (spec.id === 'kestrel'
        ? !optics || !model.userData.pilotHull
        : ![...materials].some(
            (material) => material.name === prefix + 'Ceramic',
          ))
    )
      throw new Error(
        `${spec.name} cockpit is missing its glass or painted airframe.`,
      );
    bondGlass(glass, spec.id);
    const yoke = model.getObjectByName('Yoke');
    const screen = model.getObjectByName('DashScreen');
    const lamps = model.getObjectByName('ShiftLamps');
    if (!yoke || !screen?.geometry?.attributes.uv || !lamps?.isMesh)
      throw new Error(
        `${spec.name} cockpit is missing its steering pivot, display UVs or shift lights.`,
      );
    const updatePilot = fitPilot(yoke, spec.id, lifetime);
    const updateLamps = createLamps(lamps, spec.liveryAccent, lifetime);
    const updateScreen = createInstruments(screen, spec, lifetime);
    const scene = new T.Scene();
    scene.environment = reflection;
    scene.environmentIntensity = 1.12;
    const camera = new T.PerspectiveCamera(66, 16 / 9, 0.015, 8);
    // Expanded hit envelopes need millimetres of separation at the eye.
    camera.userData.pilot = { hullExpansion: 0.035 };
    const sky = new T.HemisphereLight(0xd7e7ff, 0x737d8c, 1.12);
    const key = new T.DirectionalLight();
    const rim = new T.DirectionalLight(0xddebff, 1.36);
    rim.position.set(-0.61, 0.92, 0.58);
    const bounce = new T.DirectionalLight(0xffe1c1, 0.77);
    bounce.position.set(1, 0.28, 0.71);
    scene.add(model, sky, key, rim, bounce);
    const local = new T.Quaternion();
    return {
      scene,
      id: spec.id,
      // Bind the candidate chassis before warmup. Kestrel uses the live
      // airframe. The other three cabins have authored exterior surfaces
      // with local material wrappers and use their ship's existing maps.
      fitHull(ship) {
        if (optics) {
          airframe = bindAirframe(model, ship, optics);
          camera.userData.pilot.worldToHull = airframe.worldToHull;
          return;
        }
        const hull = ship.group;
        const finishes = new Map();
        hull.traverse((part) => {
          if (part.isMesh) finishes.set(part.material.name, part.material);
        });
        model.traverse((part) => {
          if (!part.isMesh || !part.material.name.startsWith(prefix)) return;
          const finish = finishes.get(part.material.name);
          if (!finish)
            throw new Error('Missing hull finish ' + part.material.name);
          part.material = lifetime.own(finish.clone());
          part.material.envMap = null;
        });
      },
      render(renderer, frame, sun) {
        const { camera: eye, state, settings } = frame;
        const steer = settings.reducedMotion ? 0 : state.steer;
        const speed = settings.reducedMotion
          ? 0
          : T.MathUtils.smoothstep(state.speed, 0, 150);
        // The asset is in metres, with its eye at the origin. Reframe the
        // lens on tall screens, keeping every structural dimension unchanged.
        const portrait = 1 - T.MathUtils.smoothstep(eye.aspect, 0.57, 1);
        const fov = T.MathUtils.clamp(eye.fov, 66, 70 + 25 * portrait);
        if (camera.aspect !== eye.aspect || camera.fov !== fov) {
          camera.aspect = eye.aspect;
          camera.fov = fov;
          camera.updateProjectionMatrix();
        }
        // Bastion has less clearance between the eye and the glass.
        const rise =
          spec.id === 'bastion'
            ? 0.006 * speed + 0.012 * portrait
            : 0.018 * speed + 0.04 * portrait;
        camera.position.set(0.022 * steer, 0, rise);
        camera.rotation.set(
          pilotPitch(spec.id) - 0.035 * portrait,
          -0.03 * steer,
          0,
          'YXZ',
        );
        yoke.rotation.z = -steer * 0.205;
        updatePilot();
        local.copy(eye.quaternion).invert().premultiply(camera.quaternion);
        scene.environmentRotation.setFromQuaternion(local);
        key.position
          .subVectors(sun.position, sun.target.position)
          .normalize()
          .applyQuaternion(local);
        key.color.copy(sun.color);
        key.intensity = Math.min(3, sun.intensity) * 0.68;
        const power =
          state.speed / (frame.boostSpeed ?? spec.handling.boostSpeed);
        updateLamps(power);
        updateScreen(frame, power);
        const clear = renderer.autoClear;
        try {
          renderer.autoClear = false;
          airframe?.enter();
          renderer.clearDepth();
          renderer.render(scene, camera);
        } finally {
          renderer.autoClear = clear;
          airframe?.leave();
        }
      },
      dispose() {
        lifetime.dispose();
        scene.clear();
      },
    };
  } catch (error) {
    lifetime.dispose();
    throw error;
  }
}
