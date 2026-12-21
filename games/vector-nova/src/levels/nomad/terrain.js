import { finishSaltPlain } from '@worldkit/environment/industrial';
import * as T from 'three';
import { loadLevelModel } from '../../assets/level-model.js';
import { assetURL } from '../../assets/url.js';
import { indexedTriangles } from '../../physics/collision-world.js';
import {
  appendShaderPatch,
  replaceShader,
} from '../../renderer/shader-patch.js';
import { NOMAD_MOTION_RULES } from './motion.js';
import {
  NOMAD_GROUND_GROUP,
  sampleNomadGroundMotion,
} from './ground-motion.js';
import collisionKit from '../../../assets/levels/nomad/blender/salt-escarpments/salt-escarpments-collision.json' with { type: 'json' };
import manifest from '../../../assets/levels/nomad/blender/salt-escarpments/salt-escarpments-provenance.json' with { type: 'json' };

// Ripple the exposed face in the same graded rest coordinates as the
// Worldkit mineral wash. The raised mesh already travels with the ground.
function erodeSaltFace(shader) {
  shader.fragmentShader = replaceShader(
    shader.fragmentShader,
    '#include <normal_fragment_maps>',
    `#include <normal_fragment_maps>
    {
      vec2 cutCoord=vec2(saltP.z+saltTravel,saltP.y+saltGrade*saltP.z);
      float lens=saltNoise(cutCoord*vec2(.019,.046));
      float fault=cutCoord.x*.014+cutCoord.y*.006+lens*.48;
      float blocks=abs(fract(fault)-.5);
      float notch=(1.-smoothstep(.01,.08+fwidth(fault),blocks))
        *(1.-smoothstep(.1,.5,fwidth(fault)));
      float face=saltNoise(cutCoord*vec2(.078,.099)+lens);
      float chip=saltNoise(cutCoord*vec2(.28,.67)+face);
      float layer=cutCoord.y*.267+.22*face+.11*chip+.83*lens;
      float distanceToBed=abs(fract(layer)-.5);
      float strata=(1.-smoothstep(.03,.15+fwidth(layer),distanceToBed))
        *(1.-smoothstep(.16,.65,fwidth(layer)));
      float flake=smoothstep(.33,.61,face+.21*chip);
      float recess=notch*smoothstep(.38,.76,lens)+strata*(1.-.4*flake);
      float nearCut=1.-smoothstep(250.,1050.,length(vViewPosition));
      vec3 patina=mix(vec3(.76,.71,.68),vec3(1.13,1.1,1.06),flake)
        *(.85+.3*chip)*(1.-.32*recess);
      diffuseColor.rgb*=mix(vec3(1.),patina,.16+.84*nearCut);

      // Derive the lit relief from the same facets as the albedo. Use the
      // projected metre scale to filter the sloping faces at grazing angles.
      float relief=2.2*lens+.57*flake+.18*chip-.38*blocks-.12*distanceToBed;
      vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
      vec3 tx=cross(dy,normal),ty=cross(normal,dx);
      float area=dot(dx,tx);
      vec3 slope=dFdx(relief)*tx+dFdy(relief)*ty;
      float fade=1.-smoothstep(1.5,9.,max(length(dx),length(dy)));
      normal=normalize(normal-slope*sign(area)*fade*nearCut/max(.0001,abs(area)));
    }`,
  );
}

export const NOMAD_TERRAIN_GEOMETRY_VERSION = `nomad-salt-terraces-v3:${JSON.stringify(
  {
    collision: manifest.hashes['salt-escarpments-collision.json'],
    guides: manifest.hashes['salt-ground-guides.json'],
    convoySpeed: NOMAD_MOTION_RULES.convoySpeed,
    grade: NOMAD_MOTION_RULES.groundGrade,
  },
)}`;

/** The retained meshes already contain their exact final rest-world placement.
 * The connected H(x)-grade*z skin is invariant under ground translation; only
 * the separately sculpted brows travel through the convoy frame.
 */
export function createNomadTerrainPlacements() {
  return manifest.prototypes.map((source) => ({
    id: source.name,
    prototype: source.name,
    motion: source.motion,
    motionGroup:
      source.motion === NOMAD_GROUND_GROUP ? NOMAD_GROUND_GROUP : undefined,
    position: new T.Vector3(),
    quaternion: new T.Quaternion(),
    scale: new T.Vector3(1, 1, 1),
    matrix: new T.Matrix4(),
    bounds: new T.Box3(
      new T.Vector3(...source.bounds.min),
      new T.Vector3(...source.bounds.max),
    ),
  }));
}

export function createNomadTerrainTriangles() {
  const triangles = [];
  for (const placement of createNomadTerrainPlacements()) {
    const source = collisionKit.prototypes.find(
      (part) => part.name === placement.prototype,
    );
    if (!source)
      throw new Error(
        `Nomad salt collision prototype is missing: ${placement.prototype}`,
      );
    for (const triangle of indexedTriangles(
      source.positions,
      source.indices,
      {
        id: `nomad-terrain/${placement.id}`,
        kind: 'terrain',
        ...(placement.motionGroup
          ? { motionGroup: placement.motionGroup }
          : {}),
      },
      placement.matrix,
    ))
      triangles.push(triangle);
  }
  return triangles;
}

/** One owned GLB supplies the exact physical floor and connected salt cuts.
 * floorMaterial is borrowed from the environment; all retained sources remain
 * owned here and unwind on failed load, late completion or repeated disposal.
 */
export function createNomadTerrain({
  track,
  shape = false,
  floorMaterial = null,
  travel,
  loadAsset = loadLevelModel,
}) {
  const group = new T.Group();
  group.name = 'Nomad / descending salt terraces';
  group.userData.nomadTerrain = {
    geometryVersion: NOMAD_TERRAIN_GEOMETRY_VERSION,
    shape,
  };
  const placements = createNomadTerrainPlacements();
  const movingRoots = [];
  const geometries = new Set(),
    materials = new Set(),
    textures = new Set();
  let disposed = false;
  const release = () => {
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    for (const texture of textures) texture.dispose();
    geometries.clear();
    materials.clear();
    textures.clear();
  };
  const collect = (source) =>
    source.traverse((mesh) => {
      if (mesh.geometry) geometries.add(mesh.geometry);
      for (const material of Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material]) {
        if (!material) continue;
        materials.add(material);
        for (const value of Object.values(material))
          if (value?.isTexture) textures.add(value);
      }
    });
  const ready = Promise.resolve()
    .then(() =>
      loadAsset(assetURL('assets/levels/nomad/salt-escarpments.glb.gz')),
    )
    .then(({ scene }) => {
      collect(scene);
      if (disposed) {
        release();
        return;
      }
      for (const placement of placements) {
        const source = scene.getObjectByName(placement.prototype);
        if (!source)
          throw new Error(
            `Nomad salt terrain prototype is missing: ${placement.prototype}`,
          );
        const root = source.clone(true);
        root.name = `Nomad / ${placement.id}`;
        if (placement.motionGroup) {
          root.userData.motionGroup = placement.motionGroup;
          movingRoots.push(root);
        }
        root.traverse((mesh) => {
          if (!mesh.isMesh) return;
          const floor =
            !placement.motionGroup &&
            mesh.material?.name === 'Nomad terrain / salt profile floor';
          if (floor && floorMaterial) mesh.material = floorMaterial;
          if (!shape && !floor && mesh.material?.isMeshStandardMaterial) {
            const skin = mesh.material.clone();
            materials.add(skin);
            mesh.material = finishSaltPlain(skin, {
              cliff: true,
              travel: placement.motionGroup ? undefined : travel,
              grade: track.saltPlane.grade,
            });
            appendShaderPatch(skin, '-nomad-eroded-cut', erodeSaltFace);
          }
          // Let opaque hulls and decks fill depth before shading the salt
          // hidden behind them. The cuts occlude the floor at grazing angles.
          mesh.renderOrder = floor ? 16 : 15;
          mesh.castShadow = !floor;
          mesh.receiveShadow = true;
        });
        group.add(root);
      }
      update();
    })
    .catch((cause) => {
      group.clear();
      movingRoots.length = 0;
      release();
      throw new Error(
        'The Nomad salt escarpments could not load. Reload to try again.',
        { cause },
      );
    });
  function update() {
    if (disposed) return;
    const translation = sampleNomadGroundMotion(
      track,
      track.presentationTime ?? 0,
    ).translation;
    for (const root of movingRoots) root.position.copy(translation);
  }
  return {
    group,
    placements,
    geometryVersion: NOMAD_TERRAIN_GEOMETRY_VERSION,
    ready,
    update,
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      group.clear();
      movingRoots.length = 0;
      release();
    },
  };
}
