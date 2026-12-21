import { finishArcadeGlazing } from '@worldkit/environment/habitat';
import { replaceShader } from '../../../renderer/shader-patch.js';
import * as T from 'three';
import { loadLevelModel } from '../../../assets/level-model.js';
import { createLifetime } from '../../../core/lifecycle.js';
import { finishHabitatMaterial } from './habitat.js';

// The quarter meshes are already bent around the habitat. Both exporters
// retain the four private corners of each window face as two triangles.
// Reconstruct a local metre grid from the actual sill and jambs so bronze
// divisions stay upright in their stone arches even on a banked street.
function fitGalleryWindows(geometry) {
  const { position, color } = geometry.attributes;
  const indices = geometry.index.array;
  const uv = new T.BufferAttribute(new Float32Array(position.count * 2), 2);
  const up = new T.Vector3();
  for (let i = 0; i < indices.length; i += 6) {
    if (color.getX(indices[i]) >= 0.5) continue;
    const corners = [...new Set(indices.subarray(i, i + 6))].map((id) => ({
      id,
      p: new T.Vector3().fromBufferAttribute(position, id),
    }));
    const { x, y } = corners[0].p;
    up.set(-x, 1000 - y, 0);
    corners.sort((a, b) => a.p.dot(up) - b.p.dot(up));
    let [a, b, c, d] = corners;
    const length = (s, t) => s.p.distanceTo(t.p);
    if (length(a, c) + length(b, d) > length(a, d) + length(b, c))
      [c, d] = [d, c];
    const w = (length(a, b) + length(c, d)) / 2;
    const h = (length(a, c) + length(b, d)) / 2;
    // Offset by complete panes, so each house gets different occupied rooms.
    const left = (i % 97) * 2.75 - w / 2;
    uv.setXY(a.id, left, 0);
    uv.setXY(b.id, left + w, 0);
    uv.setXY(c.id, left, h);
    uv.setXY(d.id, left + w, h);
  }
  geometry.setAttribute('uv', uv);
}

export function finishQuarterWater(material, waterOnly = false) {
  const base = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    shader.fragmentShader = replaceShader(
      replaceShader(
        replaceShader(
          replaceShader(
            shader.fragmentShader,
            '#include <color_fragment>',
            `#include <color_fragment>
        float quarterWater = ${waterOnly ? '1.' : '0.'};
        #ifdef USE_COLOR
          quarterWater = step(.5, vColor.r);
        #endif`,
          ),
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
        roughnessFactor = mix(.3, .15, quarterWater);`,
        ),
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        float quarterAngle = atan(orielWorld.x, 1000.-orielWorld.y);
        vec2 quarterMetres = vec2(quarterAngle*1000., orielWorld.z);
        float quarterRippleX = sin(quarterMetres.x*.37+quarterMetres.y*.29)*.027
          + sin(quarterMetres.x*1.31-quarterMetres.y*.83)*.009;
        float quarterRippleZ = cos(quarterMetres.x*.23+quarterMetres.y*.41)*.025
          + cos(quarterMetres.y*1.19+quarterMetres.x*.73)*.008;
        vec3 quarterRippleWorld = vec3(cos(quarterAngle), sin(quarterAngle), 0.)*quarterRippleX
          + vec3(0., 0., quarterRippleZ);
        normal = normalize(normal + quarterWater*mat3(viewMatrix)*quarterRippleWorld);`,
      ),
      '#include <lights_fragment_maps>',
      `#include <lights_fragment_maps>
        #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
          radiance *= mix(1., 2., quarterWater);
        #endif`,
    );
  };
  material.customProgramCacheKey = () =>
    key + ':oriel-quarter-water-finish-v1:' + waterOnly;
}

/** Reserve a district in the road's own curved coordinate frame. Generous
 * vertical bounds preserve towns on the opposite side of the habitat cylinder.
 */
export function createQuarterReservation(track, { reservationId, manifest }) {
  const reservation = manifest.reservation;
  const containsLateral =
    reservation.side < 0
      ? (lateral, padding) =>
          lateral <= -reservation.minOffset + padding &&
          lateral >= -reservation.maxOffset - padding
      : (lateral, padding) =>
          lateral >= reservation.minOffset - padding &&
          lateral <= reservation.maxOffset + padding;
  const frames = [];
  for (let s = reservation.start - 120; s <= reservation.end + 120; s += 8)
    frames.push({ s, ...track.sample(s) });
  return {
    id: reservationId,
    ...reservation,
    containsTrackPlacement(distance, lateral, padding = 0) {
      return (
        distance >= reservation.start - padding &&
        distance <= reservation.end + padding &&
        containsLateral(lateral, padding)
      );
    },
    contains(position, padding = 0) {
      for (const frame of frames) {
        if (
          frame.s < reservation.start - padding ||
          frame.s > reservation.end + padding
        )
          continue;
        const delta = new T.Vector3().subVectors(position, frame.position);
        if (Math.abs(delta.dot(frame.tangent)) > 5) continue;
        const height = delta.dot(frame.up);
        if (height < -200 - padding || height > 300 + padding) continue;
        const lateral = delta.dot(frame.right);
        if (containsLateral(lateral, padding)) return true;
      }
      return false;
    },
  };
}

/** The six-batch Blender export owns every loaded geometry and material. Maps
 * supplied by stoneMaps remain borrowed from the environment's existing owner.
 */
export async function createQuarter(
  configuration,
  { track, lifetime, stoneMaps, loadAsset = loadLevelModel } = {},
) {
  const { url, manifest, name, marker } = configuration;
  const resources = createLifetime();
  lifetime?.defer(() => resources.dispose());
  const group = new T.Group();
  group.name = name;
  const geometries = new Set();
  const materials = new Set();
  resources.defer(() => group.clear());
  try {
    const { scene } = await loadAsset(url);
    scene.updateMatrixWorld(true);
    scene.traverse((mesh) => {
      if (!mesh.isMesh) return;
      geometries.add(mesh.geometry);
      for (const material of Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material])
        materials.add(material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData[marker] = true;
    });
    for (const geometry of geometries) resources.own(geometry);
    for (const material of materials) resources.own(material);
    for (const material of materials) {
      finishHabitatMaterial(material, { bounce: 0.18 });
      if (/limestone|coping/.test(material.name)) stoneMaps?.apply(material);
      if (/glazing and channel/.test(material.name)) {
        finishQuarterWater(material);
        finishArcadeGlazing(material, {
          preserveBrightFaces: true,
          usePaneUV: true,
        });
      }
    }
    scene.traverse((mesh) => {
      if (mesh.isMesh && /glazing and channel/.test(mesh.material.name))
        fitGalleryWindows(mesh.geometry);
      if (mesh.isMesh && /limestone|coping/.test(mesh.material.name))
        stoneMaps?.coordinates(mesh.geometry, track);
    });
    group.add(scene);
    const plantingAnchors = manifest.plantingAnchors.map((anchor) => {
      return {
        kind: anchor.kind,
        position: new T.Vector3(...anchor.position),
        quaternion: new T.Quaternion().setFromRotationMatrix(
          new T.Matrix4().makeBasis(
            new T.Vector3(...anchor.basisRight),
            new T.Vector3(...anchor.basisUp),
            new T.Vector3(...anchor.basisTangent),
          ),
        ),
        scale: new T.Vector3(anchor.scale, anchor.scale, anchor.scale),
      };
    });
    return {
      group,
      materials: [...materials],
      plantingAnchors,
      reservation: createQuarterReservation(track, configuration),
      dispose: () => resources.dispose(),
    };
  } catch (error) {
    resources.dispose();
    throw error;
  }
}
