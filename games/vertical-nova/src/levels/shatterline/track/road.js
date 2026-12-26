import { replaceShader } from '../../../renderer/shader-patch.js';
import { disposeShatterlineGeometry } from '../batches.js';
import {
  bindInductionDeck,
  bindInductionContainment,
  createInductionBeacon,
  createInductionFascia,
} from '@worldkit/environment/industrial';
import * as T from 'three';
import { sweepGeometry, boxProfile } from '../../../track/geometry.js';
import { framePoint } from '../../../track/frames.js';
import { createShatterlineTube } from './tube.js';
import { quadTriangles } from './tube-tessellation.js';
import { createAsphalt } from '../../../track/asphalt.js';
export { roadIntervals } from './road-runs.js';

// Use the same complete-run row phase and Float32 vertices as finite-hull
// support. Exposed half-rolls cannot be supported by a separately sampled spline.
function roadDeckGeometry(track, run) {
  const positions = [],
    uv = [],
    roadCoord = [],
    flex = [],
    indices = [];
  for (const s of run.stations) {
    // The same two edge vertices drive physics and rendering. On a rapid
    // roll their diagonals visibly shear a straight joint across the width.
    const before = track.sample(Math.max(0, s - 10));
    const after = track.sample(Math.min(track.length, s + 10));
    const twist = Math.abs(before.up.dot(after.right));
    const flexible = T.MathUtils.smoothstep(twist, 0.018, 0.095);
    flex.push(flexible, flexible);
    for (const side of [-1, 1]) {
      positions.push(...track.tubeMesh.roadVertex(s, side).toArray());
      uv.push(side === -1 ? 0 : 1, s / 32);
      roadCoord.push(s, (side * track.width) / 2);
    }
  }
  for (let row = 0; row < run.stations.length - 1; row++) {
    const a = row * 2;
    for (const face of quadTriangles(a, a + 1, a + 2, a + 3))
      indices.push(...face);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute(
    'roadCoord',
    new T.Float32BufferAttribute(roadCoord, 2),
  );
  geometry.setAttribute('deckFlex', new T.Float32BufferAttribute(flex, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export function createShatterlineRoad({
  track,
  shape = false,
  view,
  collectSolid = null,
}) {
  const halfWidth = track.width / 2;
  const group = new T.Group();
  group.name = 'Shatterline / reinforced induction raceway';
  const materials = new Set();
  // The shared asphalt uses Shatterline’s own moisture and road UVs.
  // CPU collision/shape construction does not load rendering assets.
  const asphalt =
    !shape && !collectSolid && view?.renderer
      ? createAsphalt(view.renderer, track.width, {
          uvLength: 32,
          label: 'Shatterline',
          moisture: 0.34,
        })
      : null;
  const material = (name, options) => {
    const m = new T.MeshStandardMaterial({ name, ...options });
    materials.add(m);
    return m;
  };
  const graphite =
    asphalt?.material ??
    material('Graphite induction cassettes', {
      color: shape ? '#8e979d' : '#50565b',
      roughness: 0.76,
      metalness: 0.3,
    });
  if (asphalt) {
    graphite.name = 'Shatterline / aggregate-topped induction cassettes';
    graphite.color.set(0xaebfd1);
    graphite.normalScale.set(0.72, 0.72);
    graphite.envMapIntensity = 0.8;
    bindInductionDeck(graphite, { halfWidth });
    // A grazing sun can fill the whole width with one white highlight.
    // Limit the reflected lobe, leaving the spotlit inversion intact.
    const induction = graphite.onBeforeCompile;
    graphite.onBeforeCompile = function (shader, renderer) {
      induction.call(this, shader, renderer);
      shader.fragmentShader = replaceShader(
        shader.fragmentShader,
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
      reflectedLight.directSpecular /= 1. + 1.82 * dot(reflectedLight.directSpecular,vec3(.30,.55,.15));
      reflectedLight.indirectSpecular *= .68;`,
      );
      shader.fragmentShader = replaceShader(
        shader.fragmentShader,
        '#include <normal_fragment_begin>',
        `
      // Worn ceramic alignment keys on either side of the launch lane.
      float edge=abs(inductionP.x);
      float stripe=1.-smoothstep(.25,.25+max(.015,fwidth(edge)),abs(edge-16.4));
      float joint=1.-smoothstep(4.5,4.5+max(.05,fwidth(inductionP.y)),abs(mod(inductionP.y,42.)-21.));
      float keyPaint=stripe*(1.-smoothstep(.2,1.5,fwidth(edge)))*(.48+.22*wear);
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.55,.45,.32),vec3(.45,.062,.023),joint),keyPaint);
      #include <normal_fragment_begin>`,
      );
    };
  }
  const keel = material('Deep graphite structural spine', {
    color: '#252c32',
    side: T.DoubleSide,
    roughness: 0.82,
    metalness: 0.52,
  });
  const fascia = shape || collectSolid ? keel : createInductionFascia();
  materials.add(fascia);
  const ceramic = material('Weathered warm ceramic containment', {
    color: '#b6afa0',
    roughness: 0.78,
    metalness: 0.06,
  });
  const rail = material('Sleeved ceramic containment rail', {
    color: '#cfc3a9',
    roughness: 0.72,
    metalness: 0.06,
  });
  if (!shape && !collectSolid) bindInductionContainment(rail);
  const titanium = material('Machined titanium laminations', {
    color: '#687177',
    roughness: 0.43,
    metalness: 0.78,
  });
  const red = material('Oxide maintenance plates', {
    color: '#743e32',
    roughness: 0.82,
    metalness: 0.18,
  });
  const amber = material('Recessed amber guidance', {
    color: '#d8bd82',
    emissive: '#f5b856',
    emissiveIntensity: 0.65,
    roughness: 0.58,
  });
  const blue = material('Induction strip housing blue glass', {
    color: '#88b9d1',
    emissive: '#79b6e0',
    emissiveIntensity: 0.55,
    roughness: 0.4,
  });
  const mesh = (name, g, m, info) => {
    const o = new T.Mesh(g, m);
    o.name = name;
    o.userData.drivingSurface = info?.kind === 'deck';
    o.userData.roadSurface = info?.kind === 'deck';
    o.receiveShadow = true;
    o.castShadow = m !== graphite;
    group.add(o);
    if (collectSolid && info) collectSolid({ name, geometry: g, ...info });
    return o;
  };
  const intervals = track.tubeMesh.roadRuns;
  for (const [index, run] of intervals.entries()) {
    const { start, end } = run;
    const route = { start: Math.max(0, start), end };
    mesh(`Deck ${index}`, roadDeckGeometry(track, run), graphite, {
      kind: 'deck',
      ...route,
    });
    mesh(
      `Spine ${index}`,
      sweepGeometry(
        track,
        [
          [halfWidth, 0],
          [halfWidth + 2, -2],
          [halfWidth - 3, -6],
          [3 - halfWidth, -6],
          [-halfWidth - 2, -2],
          [-halfWidth, 0],
        ],
        { start, end, step: 6 },
      ),
      keel,
      { kind: 'structure', ...route },
    );
    for (const side of [-1, 1]) {
      mesh(
        `Containment ${side} ${index}`,
        sweepGeometry(
          track,
          boxProfile(side * (halfWidth + 0.8), 0.6, 1.6, 1.2),
          {
            start,
            end,
            step: 4,
          },
        ),
        rail,
        { kind: 'rail', roadBoundary: true, ...route },
      );
      mesh(
        `Outboard lamination ${side} ${index}`,
        sweepGeometry(
          track,
          boxProfile(side * (halfWidth + 2.6), -1.6, 1.2, 1.2),
          {
            start,
            end,
            step: 6,
          },
        ),
        titanium,
        { kind: 'structure', ...route },
      );
      mesh(
        `Underside tension spine ${side} ${index}`,
        sweepGeometry(track, boxProfile(side * (halfWidth - 7), -6.5, 1.5, 2), {
          start,
          end,
          step: 6,
        }),
        titanium,
        { kind: 'structure', ...route },
      );
    }
    // End faces are solid; open jump apertures have no invisible connecting road.
    for (const s of [start, end]) {
      if (
        track.tubes.some((tube) =>
          [tube.start, tube.end].some((edge) => Math.abs(s - edge) < 0.001),
        )
      )
        continue;
      const frame = track.sample(s),
        g = new T.PlaneGeometry(track.width, 6);
      const matrix = new T.Matrix4().compose(
        framePoint(frame, 0, -3),
        frame.quaternion,
        new T.Vector3(1, 1, 1),
      );
      g.applyMatrix4(matrix);
      mesh(`Deck end ${index} ${s}`, g, fascia, { kind: 'structure' });
    }
  }
  const box = new T.BoxGeometry(1, 1, 1);
  const boxes = new Map();
  const addBox = (
    name,
    mat,
    s,
    x,
    y,
    w,
    h,
    d,
    solid = false,
    geometry = box,
  ) => {
    const key = `${name}|${mat.name}`;
    if (!boxes.has(key)) boxes.set(key, { name, mat, geometry, items: [] });
    const f = track.sample(s),
      matrix = new T.Matrix4().compose(
        framePoint(f, x, y),
        f.quaternion,
        new T.Vector3(w, h, d),
      );
    boxes.get(key).items.push({ matrix, s, solid });
  };
  for (const { start, end } of intervals) {
    for (let s = start + 6; s < end - 5; s += 12) {
      for (const side of [-1, 1]) {
        addBox(
          'Segmented ceramic shoulder',
          Math.floor(s / 12) % 13 === 0 ? red : ceramic,
          s,
          side * (halfWidth + 2.25),
          0.4,
          2.6,
          0.9,
          10.2,
        );
        addBox(
          'Shoulder open cooling slots',
          keel,
          s,
          side * (halfWidth + 2.3),
          0.91,
          1.65,
          0.08,
          3.8,
        );
        addBox(
          'Shoulder load clamp',
          titanium,
          s,
          side * (halfWidth + 1.2),
          1.05,
          3,
          0.35,
          1.2,
        );
      }
    }
    for (let s = start + 12; s < end - 6; s += 30) {
      for (const side of [-1, 1]) {
        addBox(
          'Lane light',
          amber,
          s,
          side * (halfWidth - 0.25),
          0.22,
          0.22,
          0.12,
          7,
        );
        addBox(
          'Recessed coil window',
          blue,
          s,
          side * (halfWidth + 3),
          -0.45,
          0.35,
          0.6,
          4.5,
        );
      }
      if (s < track.finishDistance - 50)
        addBox('Central guide dash', ceramic, s, 0, 0.035, 0.14, 0.018, 5);
    }
    for (let s = start + 22; s < end - 12; s += 55) {
      addBox(
        'Transverse load diaphragm',
        titanium,
        s,
        0,
        -5.8,
        track.width + 4,
        1.3,
        1.8,
        true,
      );
      for (const side of [-1, 1])
        addBox(
          'Recessed bearing capitals',
          keel,
          s,
          side * (halfWidth - 5),
          -8,
          4,
          4,
          5,
          true,
        );
    }
  }
  const beacon = !collectSolid && !shape ? createInductionBeacon() : null;
  const housing = beacon
    ? material('Cast induction beacons', {
        vertexColors: true,
        roughness: 0.54,
        metalness: 0.29,
      })
    : null;
  for (const jump of track.jumps) {
    for (const side of [-1, 1]) {
      // Upright landing beacons stand outside the actual road and air envelope.
      for (const [s, scale] of [
        [jump.takeoff - 8, 1],
        [jump.landingStart + 10, 1.35],
      ]) {
        addBox(
          'Jump marker foot',
          housing ?? keel,
          s,
          side * (halfWidth + 4),
          1,
          3,
          2,
          5,
          true,
          beacon?.socket,
        );
        addBox(
          'Jump marker blade',
          housing ?? ceramic,
          s,
          side * (halfWidth + 4),
          5 * scale,
          1.4,
          8 * scale,
          2,
          true,
          beacon?.blade,
        );
        if (beacon)
          addBox(
            'Jump marker inset',
            amber,
            s,
            side * (halfWidth + 4),
            5 * scale,
            1.4,
            8 * scale,
            2,
            false,
            beacon.lens,
          );
      }
    }
    for (let i = 0; i < 4; i++) {
      const s = jump.takeoff - 14 - i * 16;
      for (const side of [-1, 1]) {
        for (let k = 0; k < 4; k++)
          addBox(
            'Launch fan markings',
            i % 2 ? ceramic : amber,
            s - k * 0.7,
            side * (0.25 + k * 0.1) * halfWidth,
            0.048,
            2.3,
            0.018,
            0.55,
          );
      }
    }
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 10; col++)
        if ((row + col) % 2 === 0)
          addBox(
            'Receiving deck checkers',
            ceramic,
            jump.landingStart + 8 + row * 3.5,
            -halfWidth + ((col + 0.5) * track.width) / 10,
            0.042,
            track.width / 10 - 0.4,
            0.018,
            3.2,
          );
  }
  for (const distance of [0, track.finishDistance])
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 16; col++)
        if ((row + col) % 2 === 0)
          addBox(
            'Timing line',
            ceramic,
            distance + row * 2.4,
            -halfWidth + ((col + 0.5) * track.width) / 16,
            0.05,
            track.width / 16 - 0.1,
            0.025,
            2.3,
          );
  for (const { name, mat, geometry, items } of boxes.values()) {
    const o = new T.InstancedMesh(geometry, mat, items.length);
    o.name = name;
    o.castShadow = true;
    o.receiveShadow = true;
    items.forEach(({ matrix, s, solid }, i) => {
      o.setMatrixAt(i, matrix);
      if (collectSolid && solid)
        collectSolid({
          name: `${name}-${i}`,
          geometry: box,
          matrix,
          kind: 'structure',
          distance: s,
        });
    });
    o.computeBoundingSphere();
    group.add(o);
  }
  const tube = track.tubes.length
    ? createShatterlineTube({ track, shape, collectSolid })
    : null;
  if (tube) group.add(tube.group);
  let disposed = false;
  return {
    group,
    ready: asphalt?.ready,
    setReflection(texture) {
      if (disposed) return;
      if (asphalt) {
        graphite.envMap = texture;
        graphite.needsUpdate = true;
      }
      tube?.setReflection(texture);
      for (const m of materials) {
        m.envMap = texture;
        m.envMapIntensity = 0.45;
        m.needsUpdate = true;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      asphalt?.dispose();
      tube?.dispose();
      disposeShatterlineGeometry(group);
      for (const m of materials) m.dispose();
      group.clear();
    },
  };
}
