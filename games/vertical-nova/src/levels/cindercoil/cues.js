import {
  createLavaFlowMaterial,
  createKilnWarning,
} from '@worldkit/environment/volcanic';
import * as T from 'three';
import { sweepGeometry } from '../../track/geometry.js';
import { CINDERCOIL_RULES, sampleSurge, sampleSpill } from './mechanics.js';
import { createPressureVents } from './pressure-vents.js';
import { createSpillGeometry } from './spill.js';
import { createSpillEffects } from './spill-effects.js';
import { createCalderaHeight } from './environment/geometry.js';

// Cross-section from the pressure doors to the yellow line. The folds
// rise inside the contact rectangle and taper to the deck at both ends.
const folds = [
  0, 0, 0.045, 0.12, 0.27, 0.46, 0.67, 0.79, 0.88, 0.925, 0.958, 0.988, 1, 1,
];
const stride = folds.length;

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
    const vents = createPressureVents(track, zone, flowTime, lavaMaterial);
    group.add(vents.group);
    const boundary = CINDERCOIL_RULES.exposedBoundary * zone.side;
    const warning = new T.Mesh(
      sweepGeometry(
        track,
        [
          [boundary - 0.28, 0.09],
          [boundary + 0.28, 0.09],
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
    const edges = [];
    const span = zone.end - zone.start;
    const count = Math.ceil(span / 0.94);
    for (let i = 0; i <= count; i++) {
      const along = (span * i) / count;
      const { position, right, up } = track.sample(zone.start + along);
      const end = Math.min(along, span - along);
      frames.push({ position, right, up, end });
      for (const [j, u] of folds.entries()) {
        positions.push(0, 0, 0);
        uv.push(along, 0);
        // Cool the short ends as well as the outer bank. Leave narrow
        // veins of live magma between larger rafts of crust.
        const rim = Math.max(
          0,
          1 - end / 5 + 0.11 * Math.sin(26 * u + i * 0.72),
        );
        edges.push(rim > Math.abs(2 * u - 1) ? Math.min(1, rim) : 2 * u - 1);
        if (!i || j === 0) continue;
        const b = i * stride + j - 1,
          a = b - stride;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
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
    geometry.setAttribute('cinderEdge', new T.Float32BufferAttribute(edges, 1));
    const lava = new T.Mesh(geometry, lavaMaterial);
    lava.frustumCulled = false;
    group.add(lava);
    ownedGeometries.push(geometry);
    patches.push({ zone, frames, lava, warningMaterial, vents });
  }
  const point = new T.Vector3();
  const update = ({ time = 0, settings = {} }) => {
    if (disposed) return;
    flowTime.value = settings.reducedMotion ? 0 : time;
    flowPulse.value = settings.reducedMotion
      ? 1
      : 1 + 0.14 * Math.sin(time * 1.8);
    spillEffects.forEach((effects) => effects.update({ time, settings }));
    for (const { zone, frames, lava, warningMaterial, vents } of patches) {
      const cue = sampleSurge(time, zone);
      vents.update(cue, settings);
      lava.visible = cue.coverage > 0;
      warningMaterial.emissiveIntensity = cue.warning
        ? settings.reducedMotion
          ? 0.95
          : 0.8 + 0.3 * Math.sin(time * 8)
        : cue.active
          ? 1.1
          : 0.12;
      if (!lava.visible) continue;
      const { position, uv } = lava.geometry.attributes;
      // Grow the current in metres from the pressure doors so the crust retains
      // its size as the warning boundary advances across the deck.
      const width = CINDERCOIL_RULES.halfDeck - cue.boundary;
      for (const [i, frame] of frames.entries()) {
        const t = flowTime.value;
        const fold =
          0.51 +
          0.27 * Math.sin(i * 0.62 - t * 1.1) +
          0.21 * Math.sin(i * 2.37 + t * 0.6);
        const lift = T.MathUtils.smoothstep(frame.end, 0, 1.9) * cue.coverage;
        for (let j = 0; j < stride; j++) {
          const u = folds[j];
          const edge = j === 0 || j === stride - 1;
          // Keep the outermost lip exact while breaking up the raised
          // inner ridge and the incandescent channels immediately below it.
          const across = width * (u - u * (1 - u) * 0.29 * (fold - 0.5));
          const ripple = Math.sin(u * 31 + i * 0.87 - t * 2);
          const ridge =
            j === 10 ? 0.14 + 0.42 * fold : j === 9 ? 0.16 * fold : 0;
          const height = edge
            ? 0.035
            : 0.094 + lift * (0.16 + 0.105 * ripple + ridge);
          point
            .copy(frame.position)
            .addScaledVector(
              frame.right,
              (CINDERCOIL_RULES.halfDeck - across) * zone.side,
            )
            .addScaledVector(frame.up, height);
          position.setXYZ(i * stride + j, point.x, point.y, point.z);
          uv.setY(i * stride + j, across);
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
      patches.forEach(({ vents }) => vents.dispose());
      spillEffects.forEach((effects) => effects.dispose());
      ownedGeometries.forEach((geometry) => geometry.dispose());
      ownedMaterials.forEach((material) => material.dispose());
      group.clear();
    },
  };
}
