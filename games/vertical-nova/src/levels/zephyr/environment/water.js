import {
  createSilverCascade,
  createSilverCascadeMaterial,
} from '@worldkit/environment/basilica';
import { replaceShader } from '../../../renderer/shader-patch.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundFrame } from '../../../environment/placement.js';
import { createNacreOceanNormals } from '../../nacre/environment/ocean-normals.js';
import { createAmbientClock } from '../../../presentation/ambient-clock.js';
import { createFallingWaterMaterial } from '../../nightweir/environment/falling-water.js';
import { createTurbineWater } from '../../nightweir/environment/turbine-water.js';
import { finishZephyrMaterial } from './materials.js';

// The outboard cisterns and flat canals still share Nightweir's flow.
// The full-height falls use the same clock and normal texture.
export function createZephyrWater(track, stoneTexture) {
  const group = new T.Group();
  group.name = 'Zephyr / silver cascades and contained receiving cisterns';
  const clock = { value: 0 },
    opening = { value: 1 };
  const advanceClock = createAmbientClock();
  const ripple = createNacreOceanNormals();
  const materials = new Set();
  const records = [],
    pieces = [];
  const unit = new T.BoxGeometry();
  for (const curtain of track.curtains) {
    const f = groundFrame(track, curtain.s - 55);
    const lateral = curtain.id === 'falls-curtain' ? -210 : 135;
    const point = (x, y, z) =>
      f.position
        .clone()
        .addScaledVector(f.right, lateral + x)
        .addScaledVector(f.up, y)
        .addScaledVector(f.tangent, z)
        .toArray();
    const rotation = new T.Quaternion().setFromAxisAngle(
      new T.Vector3(0, 1, 0),
      Math.atan2(f.tangent.x, f.tangent.z),
    );
    const box = (x, y, z, w, h, d) =>
      pieces.push(
        unit
          .clone()
          .applyMatrix4(
            new T.Matrix4().compose(
              new T.Vector3(...point(x, y, z)),
              rotation,
              new T.Vector3(w, h, d),
            ),
          ),
      );
    const impact = point(0, 25, 25);
    records.push({
      id: curtain.id,
      discharge: {
        width: 27,
        height: 5.5,
        impact,
        jet: [
          point(0, 164, 1),
          point(0, 153, 8),
          point(0, 112, 16),
          point(0, 63, 22),
          impact,
        ],
      },
      basin: {
        center: point(0, 25, 38),
        waterY: impact[1],
        along: f.right.toArray(),
        out: f.tangent.toArray(),
        width: 72,
        length: 90,
      },
      runoff: {
        width: 24,
        points: [
          point(0, 25, 83),
          point(0, 20, 91),
          point(0, -45, 105),
          point(0, -185, 119),
          point(0, -360, 128),
        ],
      },
    });
    // Receiver bed, massive side walls and a real open outlet below the foam.
    box(0, 18, 38, 82, 12, 100);
    for (const side of [-1, 1]) {
      box(side * 39, 29, 38, 6, 16, 100);
      box(side * 39, 37.5, 38, 8, 2, 100);
      box(side * 30, -22, 29, 12, 76, 59);
      box(side * 30, -62, 29, 22, 8, 68);
      box(side * 27, 31, 86, 24, 16, 5);
    }
    box(0, 29, -10, 82, 16, 6);
    box(0, 21, 86, 26, 4, 8);
  }
  unit.dispose();
  const stone = new T.MeshStandardMaterial({
    name: 'Zephyr receiver dressed limestone',
    color: '#8e8b7e',
    roughness: 0.84,
  });
  finishZephyrMaterial(stone, { stoneTexture });
  const geometry = mergeGeometries(pieces);
  pieces.forEach((g) => g.dispose());
  const containment = new T.Mesh(geometry, stone);
  containment.name = 'Zephyr / cistern beds piers and spill mouths';
  containment.castShadow = true;
  containment.receiveShadow = true;
  group.add(containment);
  const hydraulic = createTurbineWater(records, clock, ripple);
  group.add(hydraulic.group);
  const adapted = new Set();
  const outflow = createSilverCascadeMaterial({ clock, ripple });
  outflow.name = 'Zephyr / silver cistern spill';
  materials.add(outflow);
  hydraulic.group.traverse((o) => {
    const role = o.geometry?.attributes.hydroData?.getW(0);
    if (role === undefined) return;
    // Keep the exact fitted lip and outlet path. One translucent draw now
    // includes the breaking edges that the hydraulic mesh drew separately.
    if (role === 2) {
      const g = o.geometry;
      const { hydroCoord, hydroData } = g.attributes;
      const u = new Float32Array(hydroCoord.count);
      const ends = new Float32Array(hydroCoord.count);
      for (let i = 0; i < hydroCoord.count; i++) {
        u[i] = 0.5 + hydroCoord.getX(i) / hydroData.getX(i);
        ends[i] = hydroData.getY(i);
      }
      g.setAttribute('uv', hydroCoord);
      g.setAttribute('strandU', new T.BufferAttribute(u, 1));
      g.setAttribute('strandEnd', new T.BufferAttribute(ends, 1));
      o.material = outflow;
      return;
    }
    if (role === 4) {
      o.visible = false;
      return;
    }
    const m = o.material;
    if (adapted.has(m)) return;
    adapted.add(m);
    const compile = m.onBeforeCompile;
    m.onBeforeCompile = (shader) => {
      compile(shader);
      let fragment = replaceShader(
        shader.fragmentShader,
        'diffuseColor.rgb=mix(vec3(.036,.10,.11),vec3(.46,.56,.55),foam);',
        'float silverFlow=max(jet,channel); foam=clamp(foam+silverFlow*(.34+.35*turbulence),0.,.94); diffuseColor.rgb=mix(vec3(.04,.10,.13),vec3(.80,.87,.86),foam);',
      );
      fragment = replaceShader(
        fragment,
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.04,.055,.065)*foam*silverFlow;',
      );
      fragment = replaceShader(
        fragment,
        'p.x*.23,movingY*.067',
        'p.x*.57,movingY*.14',
      );
      shader.fragmentShader = replaceShader(
        fragment,
        'vHydroData.x*.18,movingY*.09',
        'vHydroData.x*.42,movingY*.21',
      );
    };
    m.customProgramCacheKey = () =>
      `zephyr-silver-hydraulics-v9-${m.transparent}`;
  });
  let disposed = false;
  let auxiliary;
  return {
    group,
    clock,
    finishMesh(mesh, crossing = false, { wake = false } = {}) {
      const original = mesh.geometry;
      original.computeBoundingBox();
      const oldBounds = original.boundingBox;
      const flat = oldBounds.max.y - oldBounds.min.y < 5;
      // The clear centre remains open through the whole landing approach.
      // Keep the undeformed source coordinates for the animated tower wake.
      if (!flat && !/deep volume/i.test(mesh.material.name)) {
        // Keep the auxiliary source meshes under the model owner's teardown
        // without allocating per-vertex flow data for invisible foam guides.
        auxiliary ??= new T.MeshBasicMaterial({
          name: 'Zephyr / gravity accelerated source guides',
          visible: false,
        });
        materials.add(auxiliary);
        mesh.material = auxiliary;
        mesh.visible = false;
        return;
      }
      if (!flat) {
        const streams = wake
          ? [
              [-0.31, 0.26, 0.91],
              [0.02, 0.35, 1],
              [0.31, 0.24, 0.82],
            ]
          : crossing
            ? [
                [-0.42, 0.216, 1],
                [-0.235, 0.182, 0.87],
                [0.226, 0.165, 0.94],
                [0.41, 0.214, 1],
              ]
            : [
                [-0.4, 0.25, 0.91],
                [-0.18, 0.2, 0.76],
                [0.025, 0.3, 1],
                [0.23, 0.185, 0.84],
                [0.41, 0.21, 0.94],
              ];
        const { geometry, material } = createSilverCascade({
          clock,
          ripple,
          streams,
          width: wake ? 118 : crossing ? 98 : 68,
          height: crossing ? 245 : 360,
          clearRadius: crossing ? 13.8 : 0,
          drift: wake ? 8 : 0,
        });
        // Keep the source-framed draw contract used by Skywell scenery.
        const across = new T.BufferAttribute(
          new Float32Array(geometry.attributes.position.count * 3),
          3,
        );
        for (let i = 0; i < across.count; i++) across.setX(i, 1);
        geometry.setAttribute('flowRight', across);
        material.name = 'Zephyr / gravity accelerated silver water';
        materials.add(material);
        mesh.geometry = geometry;
        mesh.material = material;
        original.dispose();
        mesh.castShadow = false;
        // A hard aqueduct silhouette on the thin flight curtain reads as
        // angular holes. Let the spray share the unoccluded sky lighting.
        if (crossing) mesh.receiveShadow = false;
        mesh.userData.aoExclude = true;
        return;
      }
      // Short planar channels and stepped lips retain Nightweir's two-axis
      // flow and Skywell's post-fit UV and sheet-length controls.
      const g = original,
        p = g.attributes.position;
      const bounds = oldBounds,
        width = Math.max(1, bounds.max.x - bounds.min.x),
        height = Math.max(1, bounds.max.y - bounds.min.y);
      if (!g.attributes.strandU)
        g.setAttribute(
          'strandU',
          new T.Float32BufferAttribute(new Array(p.count).fill(0.5), 1),
        );
      if (!g.attributes.strandEnd)
        g.setAttribute(
          'strandEnd',
          new T.Float32BufferAttribute(new Array(p.count).fill(height), 1),
        );
      const uv = [],
        phase = [],
        crossed = [],
        released = [],
        widths = [],
        heights = [],
        right = [];
      for (let i = 0; i < p.count; i++) {
        uv.push(p.getX(i) - bounds.min.x, Math.max(0, -p.getY(i)));
        phase.push(0.37);
        crossed.push(0);
        released.push(0);
        widths.push(width);
        heights.push(height);
        right.push(1, 0, 0);
      }
      for (const [name, data, size] of [
        ['uv', uv, 2],
        ['sourcePhase', phase, 1],
        ['crossed', crossed, 1],
        ['releaseAt', released, 1],
        ['sheetWidth', widths, 1],
        ['sheetHeight', heights, 1],
        ['flowRight', right, 3],
      ])
        g.setAttribute(name, new T.Float32BufferAttribute(data, size));
      const m = createFallingWaterMaterial(clock, opening, ripple);
      m.name = 'Zephyr / gravity accelerated silver water';
      m.envMapIntensity = 0.65;
      const compile = m.onBeforeCompile;
      m.onBeforeCompile = (shader) => {
        compile(shader);
        shader.vertexShader =
          'uniform float waterTime;attribute float strandEnd;varying float vStrandEnd;\n' +
          replaceShader(
            shader.vertexShader,
            '#include <begin_vertex>',
            `#include <begin_vertex>
          vStrandEnd=strandEnd;
          float fallAge=(sqrt(144.+19.62*max(0.,-position.y))-12.)/9.81;
          float attached=smoothstep(0.,8.,-position.y);
          transformed.z+=attached*(sin(position.x*.6+fallAge*3.-waterTime*3.)*.55+sin(position.x*1.7-fallAge*2.+waterTime*2.)*.18);`,
          );
        let fragment = replaceShader(
          shader.fragmentShader,
          'vec2(vFlow.x*.065+vSource.x*3.7,falling*.85)',
          'vec2(vFlow.x*.31+vSource.x*3.7,falling*2.7)',
        );
        fragment = replaceShader(
          fragment,
          'diffuseColor.rgb=mix(vec3(.018,.066,.079),vec3(.73,.79,.80),foam);',
          `foam=mix(foam,clamp(.34+foam*.82,0.,.96),smoothstep(4.,65.,down));
          diffuseColor.rgb=mix(vec3(.045,.10,.13),vec3(.82,.88,.87),foam);`,
        );
        fragment = replaceShader(
          fragment,
          'diffuseColor.a+=edge*foam*mix(.12,.07,vSource.y);',
          `diffuseColor.a+=edge*foam*.12;
          diffuseColor.a*=1.-smoothstep(vStrandEnd*.78,vStrandEnd,vFlow.y);
          float edgeDistance=abs(vFlow.x-vSize.x*.5)/(vSize.x*.5);
          float brokenEdge=.72+.17*fallNoise(vec2(falling*1.6,vSource.x+3.))+.08*fallNoise(vec2(falling*4.3,vFlow.x*.3));
          float edgeStream=smoothstep(.28,.72,ropes*.7+lace*.3);
          diffuseColor.a*=mix(1.,edgeStream*.7,smoothstep(brokenEdge-.07,brokenEdge+.04,edgeDistance)*smoothstep(8.,38.,vFlow.y));
          diffuseColor.a*=mix(.68,1.,smoothstep(.16,.43,ropes*.65+lace*.35));
          diffuseColor.a*=.76+.24*edgeStream;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.90,.88),pow(foam,3.)*.3);`,
        );
        shader.fragmentShader =
          'varying float vStrandEnd;\n' +
          replaceShader(
            fragment,
            'totalEmissiveRadiance+=vec3(.024,.037,.040)*foam;',
            'totalEmissiveRadiance+=vec3(.065,.085,.095)*foam;',
          );
      };
      m.customProgramCacheKey = () => 'zephyr-water-channel-v1';
      materials.add(m);
      mesh.material = m;
      mesh.castShadow = false;
      mesh.userData.aoExclude = true;
    },
    update(frame) {
      const time = advanceClock(frame);
      clock.value = frame.settings.reducedMotion ? 0 : time;
      hydraulic.update();
    },
    setReflection(texture) {
      hydraulic.setReflection(texture);
      materials.forEach((m) => {
        m.envMap = texture;
        m.needsUpdate = true;
      });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      hydraulic.dispose();
      geometry.dispose();
      stone.dispose();
      materials.forEach((m) => m.dispose());
      ripple.dispose();
      group.clear();
    },
  };
}
