import {
  createLavaFlowMaterial,
  createKilnWarning,
} from '@worldkit/environment/volcanic';
import * as T from 'three';
import { sweepGeometry } from '../../track/geometry.js';
import { sampleSurge, sampleSpill } from './mechanics.js';
import { createSpillGeometry } from './spill.js';
import { createSpillEffects } from './spill-effects.js';
import { createCalderaHeight } from './environment/geometry.js';

export function createCindercoilCues(track, shape = false) {
  const group = new T.Group();
  group.name = 'cindercoil-visible-hazard-boundaries';
  const ownedGeometries = [];
  const ownedMaterials = [];
  const patches = [];
  const flowTime = { value: 0 };
  const flowPulse = { value: 1 };
  const spillEffects = [];
  let disposed = false;
  for (const zone of track.surgeZones ?? []) {
    const warningMaterial = createKilnWarning();
    const spill = zone.kind === 'spill';
    const lavaMaterial = shape
      ? new T.MeshStandardMaterial({
          color: '#ed7e40',
          emissive: '#f7520c',
          emissiveIntensity: 1.4,
          roughness: 0.66,
          side: T.DoubleSide,
        })
      : createLavaFlowMaterial({
          time: flowTime,
          pulse: spill ? flowPulse : undefined,
          speed: spill ? 5.3 : 2.7,
        });
    ownedMaterials.push(warningMaterial, lavaMaterial);
    if (spill) {
      const { flow, bed } = createSpillGeometry(
        track,
        zone,
        createCalderaHeight(track),
      );
      bed.dispose();
      const lava = new T.Mesh(flow, lavaMaterial);
      lava.name = 'Cindercoil / continuous diagonal crater spill';
      group.add(lava);
      ownedGeometries.push(flow);
      if (!shape) {
        const effects = createSpillEffects(track, zone, flowPulse);
        group.add(effects.group);
        spillEffects.push(effects);
      }
      for (const side of [-1, 1]) {
        const positions = [];
        const count = Math.ceil((zone.end - zone.start) / 2),
          indices = [];
        for (let i = 0; i <= count; i++) {
          const distance = T.MathUtils.lerp(zone.start, zone.end, i / count),
            frame = track.sample(distance),
            flow = sampleSpill(zone, distance);
          for (const offset of [0, 0.12])
            positions.push(
              ...frame.position
                .clone()
                .addScaledVector(
                  frame.right,
                  flow.center + side * (flow.halfWidth + 0.4 + offset),
                )
                .addScaledVector(frame.up, 0.06)
                .toArray(),
            );
          if (i) {
            const a = (i - 1) * 2,
              b = i * 2;
            indices.push(a, b, a + 1, a + 1, b, b + 1);
          }
        }
        const geometry = new T.BufferGeometry();
        geometry.setAttribute(
          'position',
          new T.Float32BufferAttribute(positions, 3),
        );
        geometry.setIndex(indices);
        geometry.computeVertexNormals();
        const warning = new T.Mesh(geometry, warningMaterial);
        group.add(warning);
        ownedGeometries.push(geometry);
      }
      warningMaterial.emissiveIntensity = 0.4;
      continue;
    }
    const boundary = -3 * zone.side;
    const warning = new T.Mesh(
      sweepGeometry(
        track,
        [
          [boundary - 0.15, 0.09],
          [boundary + 0.15, 0.09],
        ],
        { start: zone.start - 35, end: zone.end, step: 3 },
      ),
      warningMaterial,
    );
    group.add(warning);
    ownedGeometries.push(warning.geometry);
    const positions = [];
    const indices = [];
    const frames = [];
    const uv = [];
    const count = Math.ceil((zone.end - zone.start) / 3);
    for (let i = 0; i <= count; i++) {
      const frame = track.sample(
        T.MathUtils.lerp(zone.start, zone.end, i / count),
      );
      frames.push({
        position: frame.position.clone(),
        right: frame.right.clone(),
        up: frame.up.clone(),
      });
      for (let j = 0; j < 4; j++) {
        positions.push(0, 0, 0);
        uv.push(((zone.end - zone.start) * i) / count, 0);
      }
      if (i) {
        const a = (i - 1) * 4,
          b = i * 4;
        for (let side = 0; side < 3; side++)
          indices.push(
            a + side,
            b + side,
            a + side + 1,
            a + side + 1,
            b + side,
            b + side + 1,
          );
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute(
      'position',
      new T.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices);
    // Keep the vertex layout complete while the surge is hidden. Adding normals
    // on first activation would require a new shader after loading's warmup.
    geometry.computeVertexNormals();
    geometry.setAttribute(
      'cinderEdge',
      new T.Float32BufferAttribute(
        Array.from({ length: (count + 1) * 4 }, (_, index) =>
          index % 4 >= 2 ? 1 : -1,
        ),
        1,
      ),
    );
    const lava = new T.Mesh(geometry, lavaMaterial);
    lava.frustumCulled = false;
    group.add(lava);
    ownedGeometries.push(geometry);
    patches.push({ zone, frames, lava, warningMaterial });
  }
  const point = new T.Vector3();
  const update = ({ time = 0, settings = {} }) => {
    if (disposed) return;
    flowTime.value = settings.reducedMotion ? 0 : time;
    flowPulse.value = settings.reducedMotion
      ? 1
      : 1 + 0.14 * Math.sin(time * 1.8);
    spillEffects.forEach((effects) => effects.update({ time, settings }));
    for (const { zone, frames, lava, warningMaterial } of patches) {
      const cue = sampleSurge(time, zone);
      lava.visible = cue.coverage > 0.002;
      warningMaterial.emissiveIntensity = cue.warning
        ? settings.reducedMotion
          ? 0.95
          : 0.8 + 0.3 * Math.sin(time * 8)
        : cue.active
          ? 1.1
          : 0.12;
      if (!lava.visible) continue;
      const { position, uv } = lava.geometry.attributes;
      // Grow the current in metres from the outer wall so the crust retains
      // its size as the warning boundary advances across the deck.
      const width = 15 - cue.boundary;
      for (const [i, frame] of frames.entries()) {
        const profile = [
          [15 * zone.side, 0.07],
          [15 * zone.side, 0.26],
          [cue.boundary * zone.side, 0.26],
          [cue.boundary * zone.side, 0.07],
        ];
        for (let j = 0; j < 4; j++) {
          point
            .copy(frame.position)
            .addScaledVector(frame.right, profile[j][0])
            .addScaledVector(frame.up, profile[j][1]);
          position.setXYZ(i * 4 + j, point.x, point.y, point.z);
          uv.setY(i * 4 + j, j < 2 ? 0 : width);
        }
      }
      position.needsUpdate = true;
      uv.needsUpdate = true;
      lava.geometry.computeVertexNormals();
    }
  };
  update({ time: 0 });
  return {
    group,
    update,
    dispose() {
      if (disposed) return;
      disposed = true;
      spillEffects.forEach((effects) => effects.dispose());
      ownedGeometries.forEach((geometry) => geometry.dispose());
      ownedMaterials.forEach((material) => material.dispose());
      group.clear();
    },
  };
}
