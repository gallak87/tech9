import * as T from 'three';
import { visitRoad, supports } from './structure.js';
import { rainTexture, wetFinish, pierFinish } from './wet.js';
import { createPolarityField } from './polarity.js';
import { createHazards } from './hazards.js';
import { guidance } from './guidance.js';
import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';

function roadBasis(track, geo) {
  const {
    columns: [count],
    rows,
  } = geo.userData.sweep;
  const { normal, roadCoord } = geo.attributes;
  const across = new T.BufferAttribute(new Float32Array(normal.count * 3), 3);
  for (let i = 0; i < rows; i++) {
    const s = roadCoord.getX(i * count);
    for (let j = 0; j < count; j++) {
      const k = i * count + j;
      const { up, right } = track.sampleSurface(s, roadCoord.getY(k));
      normal.setXYZ(k, up.x, up.y, up.z);
      across.setXYZ(k, right.x, right.y, right.z);
    }
  }
  geo.setAttribute('across', across);
}
export function createNarrowsRoad({ track, shape }) {
  const group = new T.Group(),
    clock = { value: 0 },
    grain = shape ? null : rainTexture();
  group.name = 'Neon Narrows / magnetic expressway';
  const decks = [false, true].map((upper) =>
    [false, true].map((rail) =>
      shape
        ? new T.MeshStandardMaterial({
            color: rail ? (upper ? '#ff4488' : '#1fe9b5') : '#686c76',
          })
        : wetFinish(track, clock, grain, rail, upper),
    ),
  );
  const beam = new T.MeshStandardMaterial({
    color: '#3b4055',
    metalness: 0.48,
    roughness: 0.32,
    side: T.DoubleSide,
  });
  const pier = shape ? beam : pierFinish();
  const mats = [...(shape ? [] : [pier]), beam, ...decks.flat()];
  const meshes = [];
  visitRoad(track, (id, geo, info) => {
    const deck = info.kind === 'deck',
      rail = info.kind === 'rail';
    if (deck) roadBasis(track.forSurface(info.upper ? 'ceiling' : null), geo);
    const mesh = new T.Mesh(
      geo,
      deck || rail ? decks[+info.upper][+rail] : beam,
    );
    mesh.name = id;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.drivingSurface = mesh.userData.roadSurface =
      deck && !info.upper;
    group.add(mesh);
    meshes.push(mesh);
  });
  const piers = supports(track);
  const pylons = new T.InstancedMesh(new T.BoxGeometry(), pier, piers.length);
  piers.forEach(({ matrix }, i) => pylons.setMatrixAt(i, matrix));
  pylons.castShadow = pylons.receiveShadow = true;
  group.add(pylons);
  const cues = guidance(track, shape);
  const hazards = createHazards(track, shape);
  group.add(cues.group, hazards.group);
  const field = shape ? null : createPolarityField();
  if (field) group.add(field.mesh);
  fadeSunShadowEdges(group);
  return {
    group,
    setReflection(texture) {
      for (const m of mats) {
        m.envMap = texture;
        m.needsUpdate = true;
      }
    },
    update(frame) {
      field?.update(frame);
      if (frame.state) {
        hazards.update(frame);
        cues.update(frame.state.distance);
      }
      clock.value = frame.settings?.reducedMotion ? 0 : frame.time * 5;
    },
    dispose() {
      cues.dispose();
      hazards.dispose();
      field?.dispose();
      grain?.dispose();
      pylons.geometry.dispose();
      pylons.dispose();
      for (const mesh of meshes) mesh.geometry.dispose();
      for (const m of mats) {
        m.envMap = null;
        m.dispose();
      }
      group.clear();
    },
  };
}
