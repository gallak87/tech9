import * as T from 'three';
import { createLifetime } from '../../../core/lifecycle.js';
import { declareCollisionSolid } from '../../../physics/solid-metadata.js';
import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';
import { createCometDeck } from '@worldkit/environment/comet';
import { addPiers, addRigging } from './rigging.js';
import { visitSkin } from './skin.js';

export function buildGlasswakeRoad(
  track,
  { shape = false, collisionOnly = false, laneDashes } = {},
) {
  const group = new T.Group();
  const life = createLifetime();
  group.name = 'Glasswake / ice survey causeway';
  const finish =
    shape || collisionOnly
      ? null
      : createCometDeck({
          width: track.width,
          jumps: track.jumps,
          currents: track.currents,
          laneDashes,
        });
  if (finish) life.own(finish.minerals);
  const deck = life.own(
    finish?.deck ?? new T.MeshStandardMaterial({ color: 0x9bcdeb }),
  );
  const rail = life.own(
    finish?.rail ?? new T.MeshStandardMaterial({ color: 0xeae4d5 }),
  );
  const beam = life.own(
    new T.MeshStandardMaterial({
      color: 0x304460,
      roughness: 0.45,
      metalness: 0.45,
      emissive: 0x060e19,
    }),
  );
  const alloy = life.own(
    new T.MeshStandardMaterial({
      metalness: 0.26,
      roughness: 0.44,
      emissive: 0x080f16,
    }),
  );
  const lamp = life.own(new T.MeshBasicMaterial());
  const box = life.own(new T.BoxGeometry());
  const socket = life.own(new T.CylinderGeometry(0.35, 0.5, 1, 8));
  const materials = { surface: deck, edge: rail, structure: beam, alloy };
  let disposed = false;

  function addMesh(id, count, lit, tapered) {
    if (lit && collisionOnly) return;
    const mesh = life.own(
      new T.InstancedMesh(tapered ? socket : box, lit ? lamp : alloy, count),
    );
    mesh.name = 'Glasswake / ' + id;
    mesh.receiveShadow = mesh.castShadow = !lit;
    group.add(mesh);
    return mesh;
  }

  try {
    visitSkin(track, (id, geo, kind) => {
      const material = kind === 'deck' ? deck : kind === 'rail' ? rail : beam;
      const mesh = new T.Mesh(life.own(geo), material);
      mesh.name = 'Glasswake / ' + id;
      mesh.receiveShadow = true;
      mesh.castShadow = kind !== 'deck';
      mesh.userData.drivingSurface = mesh.userData.roadSurface =
        kind === 'deck';
      declareCollisionSolid(mesh, {
        id,
        kind,
        roadBoundary: kind === 'rail',
        routeCoordinates:
          kind === 'structure'
            ? undefined
            : { attribute: 'roadCoord', distance: 0, lateral: 1 },
      });
      group.add(mesh);
    });
    addRigging(track, addMesh, shape);
    if (finish) fadeSunShadowEdges(group);
  } catch (error) {
    life.dispose();
    throw error;
  }

  return {
    group,
    materials,
    anchorToTerrain(terrain) {
      if (disposed || shape || group.userData.supportContacts) return;
      const contacts = addPiers(track, terrain, addMesh);
      group.userData.supportContacts = contacts.map(
        ({ station, side, head, hit, normal, faceIndex, wall = false }) => ({
          distance: station,
          side,
          faceIndex,
          wall,
          head: head.toArray(),
          point: hit.toArray(),
          normal: normal.toArray(),
        }),
      );
    },
    setReflection(texture) {
      if (disposed || !finish) return;
      for (const material of Object.values(materials)) {
        material.envMap = texture;
        material.needsUpdate = true;
      }
    },
    dispose() {
      disposed = true;
      for (const material of Object.values(materials)) material.envMap = null;
      life.dispose();
      group.clear();
    },
  };
}
