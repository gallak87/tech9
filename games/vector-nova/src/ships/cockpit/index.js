import * as T from 'three';
import { assetURL } from '../../assets/url.js';
import { createLifetime } from '../../core/lifecycle.js';
import { resourcesFor } from '../index.js';
import { loadFleetGLTF } from '../texture-loader.js';
import { pilotPitch } from '../../camera/cockpit.js';
import { createInstruments } from './instruments.js';

export async function loadCockpit(spec, reflection) {
  const { scene } = await loadFleetGLTF(
    assetURL(`assets/ships/${spec.id}/cockpit.glb`),
  );
  return createCockpit(spec, reflection, scene);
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

// The Kestrel glass carries the curved reflection of its stationary
// controls. Keep the racing line clear and let the circuit probe move
// independently with the ship.
function kestrelGlazing(material) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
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
      // bright indicators even where the red shoulder falls into shadow.
      float glint = smoothstep(.095,.31,echo.g);
      outgoingLight += echo * strength * (.062+.184*glint);
      #include <opaque_fragment>
    `,
    );
  };
}

// Smoke in the crown of the actual bubble. Its clear central band keeps
// the racing line readable. The existing circuit probe supplies highlights.
function bondGlass(material, accent) {
  material.depthWrite = false;
  material.transparent = true;
  material.forceSinglePass = true;
  material.opacity = 0.035;
  material.metalness = 0.89;
  material.roughness = 0.118;
  if (material.emissiveMap) return kestrelGlazing(material);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.sill = { value: new T.Color(accent) };
    shader.vertexShader =
      'varying vec2 canopy;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ncanopy=uv;',
      );
    shader.fragmentShader =
      'varying vec2 canopy; uniform vec3 sill;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 ray = normalize(-vViewPosition);
      float crown = smoothstep(.10, .51, ray.y);
      float side = smoothstep(.39, .89, abs(ray.x));
      float edge = max(crown, side);
      float incidence = 1.0 - abs(dot(ray, normal));
      // Reflection falls off quickly towards the centre of the track.
      float grazing = incidence * incidence;
      // Gently deepen the tint toward the roof without a windshield seam.
      float overhead = smoothstep(.04, .54, 1.0 - canopy.y);
      float coating = overhead * (.76 * crown + .32 * side);
      float rim = abs(2.0*canopy.x-1.0);
      float reflection = abs(rim + ray.y*.21 - .61 - .052*incidence);
      float wash = (1.0-smoothstep(.0,.135,reflection)) * side * (1.0-smoothstep(.76,.88,abs(ray.x)));
      float gleam = (1.0-smoothstep(.001,.016,reflection)) * wash;
      diffuseColor.a = min(.86,opacity+.082*grazing+.176*edge+.5*coating+.154*wash);
      outgoingLight *= mix(vec3(.65, .74, .82), vec3(.145,.218,.263), coating);
      outgoingLight += vec3(.008,.019,.029) * (edge + grazing);
      outgoingLight += sill*wash*.123 + vec3(.106,.092,.076)*gleam;
      #include <opaque_fragment>
    `,
      );
  };
}

// This instance owns one exported interior. The circuit probe belongs to
// the renderer. Register file resources before binding the live displays.
export function createCockpit(spec, reflection, model) {
  const lifetime = createLifetime();
  try {
    const { geometries, materials, textures } = resourcesFor(model);
    for (const resource of [...geometries, ...materials, ...textures])
      lifetime.own(resource);
    for (const texture of textures) {
      texture.anisotropy = 4;
      lifetime.defer(() => texture.image?.close?.());
    }
    for (const material of materials) {
      if (material.name === 'Glass') bondGlass(material, spec.liveryAccent);
    }
    const yoke = model.getObjectByName('Yoke');
    const screen = model.getObjectByName('DashScreen');
    const lamps = model.getObjectByName('ShiftLamps');
    if (!yoke || !screen?.geometry?.attributes.uv || !lamps?.isMesh)
      throw new Error(
        `${spec.name} cockpit is missing its steering pivot, display UVs or shift lights.`,
      );
    const updateLamps = createLamps(lamps, spec.liveryAccent, lifetime);
    const updateScreen = createInstruments(screen, spec, lifetime);
    const scene = new T.Scene();
    scene.environment = reflection;
    scene.environmentIntensity = 1.12;
    const camera = new T.PerspectiveCamera(66, 16 / 9, 0.015, 8);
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
      // Resolve the exterior slots after a chassis swap, before warmup.
      // Share the active ship's textures, including its sampling budget.
      // Only the material wrappers are local so the cabin can rotate its
      // lighting without affecting the exterior or touching its maps.
      fitHull(hull) {
        if (spec.id !== 'kestrel') return;
        const finishes = new Map();
        hull.traverse((part) => {
          if (part.isMesh) finishes.set(part.material.name, part.material);
        });
        model.traverse((part) => {
          if (!part.isMesh || !part.material.name.startsWith('Kestrel_'))
            return;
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
          renderer.clearDepth();
          renderer.render(scene, camera);
        } finally {
          renderer.autoClear = clear;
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
