import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { zephyrAqueductBay } from '../zephyr/environment/geometry/aqueduct-bay.js';
import { finishZephyrMaterial } from '../zephyr/environment/materials.js';
import {
  createFallSpray,
  createImpactFoam,
} from '../zephyr/environment/fall-spray.js';

const UP = new T.Vector3(0, 1, 0);
const SPAN = 78;
const STEP = 4;
// The seven-metre bed tops out at 3.5 m; water must clear it while staying
// below the raised parapets. This is scenery, never a contact surface.
const FLOW_Y = 4.1;
const DROP = 356;
const LIP = 10;
const RUNOUT = 22;

// The original Blender bay is the construction unit. Skywell supplies only
// authored canal alignments, containment and their relationship to the falls.
export function createSkywellWaterways({ track, stoneTexture, place, water }) {
  const group = new T.Group();
  group.name = 'Skywell / connected stepped water streets';
  const geometries = new Set();
  const materials = {
    stone: new T.MeshStandardMaterial({
      name: 'Skywell canal limestone',
      color: '#99988a',
      roughness: 0.86,
    }),
    trim: new T.MeshStandardMaterial({
      name: 'Skywell canal dressed limestone',
      color: '#c4bba5',
      roughness: 0.76,
    }),
    bronze: new T.MeshStandardMaterial({
      name: 'Skywell canal weathered bronze',
      color: '#856744',
      roughness: 0.61,
      metalness: 0.68,
    }),
  };
  for (const material of Object.values(materials))
    finishZephyrMaterial(material, { stoneTexture });
  const box = new T.BoxGeometry();
  geometries.add(box);
  const bays = Object.fromEntries(
    Object.entries(zephyrAqueductBay).map(([role, attributes]) => {
      const geometry = new T.BufferGeometry();
      geometry.setAttribute(
        'position',
        new T.Float32BufferAttribute(attributes.position, 3),
      );
      geometry.setAttribute(
        'normal',
        new T.Float32BufferAttribute(attributes.normal, 3),
      );
      geometry.setAttribute(
        'uv',
        new T.Float32BufferAttribute(
          new Float32Array((attributes.position.length / 3) * 2),
          2,
        ),
      );
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      geometries.add(geometry);
      return [role, geometry];
    }),
  );
  function flowingGeometry(width, length, drop = 0) {
    // A flow surface has no box side faces. Faces whose normal is parallel to
    // the authored across-flow vector produce a zero tangent in the established
    // falling-water shader, which contaminates the High bloom buffer on Metal.
    const top = new T.PlaneGeometry(width, length).rotateX(-Math.PI / 2);
    const parts = [top];
    if (drop)
      parts.push(
        new T.PlaneGeometry(width, drop).translate(0, -drop / 2, length / 2),
      );
    const geometry = mergeGeometries(parts);
    parts.forEach((part) => part.dispose());
    const scratch = new T.MeshBasicMaterial({
      name: 'Skywell water surface scratch',
    });
    const mesh = new T.Mesh(geometry, scratch);
    // Flat canal and four-metre lips use the existing water surface/clock.
    // Its flow coordinates follow the channel instead of assuming a tall fall.
    water.finishMesh(mesh, false);
    scratch.dispose();
    const p = mesh.geometry.attributes.position;
    const uv = mesh.geometry.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      uv.setXY(
        i,
        p.getX(i) + width / 2,
        p.getZ(i) + length / 2 + Math.max(0, -p.getY(i)),
      );
      mesh.geometry.attributes.sheetHeight.setX(i, length + drop + 8);
      mesh.geometry.attributes.strandEnd.setX(i, (length + drop) * 2);
    }
    mesh.material.userData.skywellWater = true;
    mesh.userData.skywellWater = true;
    geometries.add(mesh.geometry);
    return { geometry: mesh.geometry, material: mesh.material };
  }
  const canalFlow = flowingGeometry(17, SPAN, STEP);
  const receivingFlow = flowingGeometry(100, 72);
  const outletFlow = flowingGeometry(76, LIP + 2);
  const spray = createFallSpray(water.clock);
  const foam = createImpactFoam(water.clock);
  for (const plume of [spray, foam]) {
    plume.userData.skywellWater = true;
    plume.material.userData.skywellWater = true;
    geometries.add(plume.geometry);
  }
  const road = [];
  for (let s = 0; s <= track.finishDistance; s += 24)
    road.push(track.sample(s).position);
  const frame = (position, scale = [1, 1, 1]) =>
    new T.Matrix4().compose(
      position,
      new T.Quaternion(),
      new T.Vector3(...scale),
    );
  function instances(parent, label, geometry, material, transforms) {
    const mesh = new T.InstancedMesh(geometry, material, transforms.length);
    transforms.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.computeBoundingBox();
    mesh.name = label;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    if (material.userData.skywellWater) mesh.userData.skywellWater = true;
    parent.add(mesh);
    return mesh;
  }
  // Zephyr's open-air falls dissolve into cloud. The receiving basins here
  // need actual contact. Keep the two shorter strands airborne and carry
  // three main strands into the foam. Only the level's private replacement
  // geometry is fitted, once for all of its source-framed draws.
  const fitted = new Set();
  function fitFall(mesh) {
    const g = mesh.geometry;
    if (!g?.attributes.flowRight || fitted.has(g)) return;
    fitted.add(g);
    const { position, strandEnd, uv } = g.attributes;
    for (let i = 0; i < position.count; i++) {
      const end = strandEnd.getX(i);
      if (end < 320) continue;
      const depth = (uv.getY(i) * 360) / end;
      position.setY(i, -depth);
      uv.setY(i, depth);
      strandEnd.setX(i, 540);
    }
    g.computeVertexNormals();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    g.boundingSphere.radius += 2;
  }
  function outlet(parent, source, distance, turn, stone, bronze, drop = DROP) {
    const lip = source.clone().add(new T.Vector3(0, 0.32, LIP));
    const dst = (local) => parent.localToWorld(local.clone());
    const fall = place('waterfall', distance, {
      position: dst(lip),
      yaw: turn,
      scale: [1, drop / 360, 1],
    });
    fall.traverse(fitFall);
    const reservoir = place('aqueduct-source', distance, {
      position: dst(source),
      yaw: turn,
    });
    // Project the flume past the GLB's carved cornice (z=4.55). Its wetted
    // sill overlaps the source water by half a metre and ends at the crest.
    const local = (x, y, z) => new T.Vector3(x, y, z).add(source);
    stone.push(frame(local(0, -1.3, 4), [82, 2.6, 11.5]));
    for (const x of [-40, 40]) {
      stone.push(frame(local(x, 1.2, 4), [4, 4, 12]));
      bronze.push(frame(local(x, 3.4, 4), [4.4, 0.6, 12.6]));
    }
    for (const x of [-18.5, 12])
      bronze.push(frame(local(x, 0.55, 7), [1, 1.3, 6]));
    instances(
      parent,
      'Skywell / silver spillway sill',
      outletFlow.geometry,
      outletFlow.material,
      [frame(local(0, 0.32, 4))],
    );
    const veil = spray.clone();
    veil.position.copy(lip);
    veil.scale.y = drop / 360;
    const impact = foam.clone();
    impact.position.copy(lip).add(new T.Vector3(0, -drop + 0.5, RUNOUT));
    impact.scale.x = 2.2;
    parent.add(veil, impact);
    return [reservoir, fall];
  }
  const names = [
    'Crown headwater',
    'Bell water stair',
    'Veil high cistern',
    'Counterbank water street',
    'Last Light spillway',
  ];
  const counts = [5, 6, 4, 7, 5];
  const sides = [-1, 1, -1, 1, 1];
  const heights = [75, 55, 90, 70, 100];
  const yaws = [-0.12, 0.15, -0.1, 0.2, -0.1];
  const runs = track.jumps.map((jump, index) => ({
    name: names[index],
    distance: jump.takeoff + 330,
    count: counts[index],
    side: sides[index],
    lateral: 390 + (index % 2) * 45,
    height: heights[index],
    turn: yaws[index],
    // The Crown spillway projects beyond the mineral rim. Veil's upper
    // canal ends two bays earlier to clear the neighbouring grand island.
    along: [32, 0, -2 * SPAN, 0, 0][index],
    waterfall: true,
  }));
  for (let i = 0; i < track.jumps.length - 1; i++) {
    const current = track.jumps[i],
      next = track.jumps[i + 1];
    runs.push({
      name: [
        'Cloister garden canal',
        'Bell orchard viaduct',
        'Veil terrace conduit',
        'Sunward garden waterway',
      ][i],
      distance: (current.recovery + next.takeoff) / 2,
      count: 4,
      side: i % 2 ? 1 : -1,
      lateral: 365,
      height: -35,
      turn: i % 2 ? 0.12 : -0.12,
      waterfall: false,
      inletHeight: [0, 0, 182, 146][i],
    });
  }
  for (const run of runs) {
    const { name, distance, count, side, lateral, height, turn } = run;
    const f = track.sample(distance);
    const right = new T.Vector3(f.tangent.z, 0, -f.tangent.x).normalize();
    const yaw = Math.atan2(f.tangent.x, f.tangent.z) + turn;
    const rotation = new T.Quaternion().setFromAxisAngle(UP, yaw);
    const origin = f.position
      .clone()
      .addScaledVector(right, side * lateral)
      .addScaledVector(UP, height);
    const district = new T.Group();
    district.name = `Skywell / ${name}`;
    district.userData.skywellDistrict = name;
    district.userData.skywellCanal = { bays: count, waterfall: run.waterfall };
    district.position.copy(origin);
    district.quaternion.copy(rotation);
    group.add(district);
    const length = count * SPAN;
    const startZ = (run.along ?? 0) - length / 2;
    const endZ = startZ + length;
    const masonry = [],
      stone = [],
      bronze = [],
      flow = [];
    for (let i = 0; i < count; i++) {
      const z = startZ + (i + 0.5) * SPAN;
      const y = -i * STEP;
      masonry.push(frame(new T.Vector3(0, y, z)));
      flow.push(frame(new T.Vector3(0, y + FLOW_Y, z)));
      stone.push(frame(new T.Vector3(0, y, z), [22, 7, SPAN + 0.5]));
      stone.push(frame(new T.Vector3(0, y - 119, z), [25, 8, SPAN + 0.5]));
      for (const side of [-1, 1]) {
        stone.push(
          frame(new T.Vector3(side * 11, y + 7, z), [3, 9, SPAN + 0.5]),
        );
        bronze.push(
          frame(new T.Vector3(side * 12, y + 12, z), [1.2, 1.2, SPAN + 1]),
        );
      }
      stone.push(frame(new T.Vector3(0, y - 60, z - SPAN / 2), [16, 114, 18]));
      stone.push(frame(new T.Vector3(0, y - 116, z - SPAN / 2), [29, 12, 31]));
    }
    const lastY = -(count - 1) * STEP;
    // Offset the Bell outlet across its 97 m forebay, clear of the hanging
    // orchard. The canal centreline and the masonry steps stay on axis.
    const outletX = name === 'Bell water stair' ? -28 : 0;
    stone.push(frame(new T.Vector3(0, lastY - 60, endZ), [16, 114, 18]));
    // The source's existing 148 m piers, the aqueduct's bottom caisson and
    // island terrace meet through this substantial common abutment.
    if (run.waterfall)
      stone.push(
        frame(new T.Vector3(outletX, lastY - 134, endZ - 18), [126, 28, 51]),
      );
    const poolCenter = new T.Vector3(
      outletX,
      lastY + (run.waterfall ? -351.5 : 0.5),
      endZ + 35,
    );
    stone.push(frame(poolCenter.clone().addScaledVector(UP, -4), [113, 8, 86]));
    for (const side of [-1, 1]) {
      stone.push(
        frame(
          poolCenter.clone().add(new T.Vector3(side * 54, 3, 0)),
          [5, 10, 86],
        ),
      );
      if (side === 1 || run.waterfall)
        stone.push(
          frame(
            poolCenter.clone().add(new T.Vector3(0, 3, side * 40)),
            [113, 10, 5],
          ),
        );
      else
        for (const bank of [-1, 1])
          stone.push(
            frame(
              poolCenter.clone().add(new T.Vector3(bank * 34, 3, -40)),
              [45, 10, 5],
            ),
          );
    }
    const point = (local) =>
      local.clone().applyQuaternion(rotation).add(origin);
    const placed = [
      place('island-terrace', distance, {
        position: point(new T.Vector3(0, -123, startZ)),
        scale: [1.15, 1, 1.2],
        yaw: turn,
      }),
      place('island-terrace', distance, {
        position: point(poolCenter).addScaledVector(UP, -8),
        scale: [1.2, 0.95, 1.25],
        yaw: turn,
      }),
    ];
    if (run.waterfall) {
      const source = new T.Vector3(outletX, lastY + FLOW_Y, endZ + 12);
      placed.push(
        place('island-terrace', distance, {
          position: point(source.clone().add(new T.Vector3(0, -148, -70))),
          scale: [1.15, 1.1, 0.65],
          yaw: turn,
        }),
      );
      placed.push(...outlet(district, source, distance, turn, stone, bronze));
    } else if (run.inletHeight) {
      // On the lower garden reaches the view is across the top of the
      // receiver. Feed it from the far bank, above the racing horizon.
      const inlet = new T.Group();
      inlet.name = `Skywell / ${name} / high inlet`;
      inlet.position.copy(poolCenter).add(new T.Vector3(0, 0, 43));
      inlet.rotation.y = Math.PI;
      district.add(inlet);
      const ledges = [],
        edges = [];
      const supply = outlet(
        inlet,
        new T.Vector3(0, run.inletHeight, 0),
        distance,
        turn + Math.PI,
        ledges,
        edges,
        run.inletHeight + 0.25,
      );
      supply[0].scale.y = run.inletHeight / 148;
      placed.push(...supply);
      // A cross bay seats its springers on the source's 96 m pier centres
      // and leaves two open pointed windows behind the falling water.
      masonry.push(
        new T.Matrix4().compose(
          poolCenter.clone().add(new T.Vector3(0, run.inletHeight, 54)),
          new T.Quaternion().setFromAxisAngle(UP, Math.PI / 2),
          new T.Vector3(1, (run.inletHeight - 2) / 106, 96 / SPAN),
        ),
      );
      for (const bank of [-1, 1]) {
        ledges.push(frame(new T.Vector3(bank * 48, -3.5, -12), [34, 10, 40]));
        edges.push(frame(new T.Vector3(bank * 48, 1.7, -12), [35, 0.8, 41]));
      }
      instances(inlet, 'Skywell / inlet ledges', box, materials.stone, ledges);
      instances(inlet, 'Skywell / inlet coping', box, materials.bronze, edges);
    }
    instances(
      district,
      `${name} / open masonry arches`,
      bays.stone,
      materials.stone,
      masonry,
    );
    instances(
      district,
      `${name} / seated dressed voussoirs`,
      bays.trim,
      materials.trim,
      masonry,
    );
    instances(
      district,
      `${name} / contained canal and receiver`,
      box,
      materials.stone,
      stone,
    );
    instances(
      district,
      `${name} / bronze water parapets`,
      box,
      materials.bronze,
      bronze,
    );
    instances(
      district,
      `${name} / stepped silver flow`,
      canalFlow.geometry,
      canalFlow.material,
      flow,
    );
    instances(
      district,
      `${name} / receiving water`,
      receivingFlow.geometry,
      receivingFlow.material,
      [frame(poolCenter.clone().addScaledVector(UP, 0.3))],
    );
    for (const object of placed) {
      object.userData.skywellDistrict = name;
      object.name = `Skywell / ${name} / ${object.name}`;
    }
    // A run, its source and its complete lower receiver move together. Check
    // the whole course so a long waterfall cannot cover a lower flight lane.
    const parts = [district, ...placed];
    const initial = parts.map((part) => part.position.clone());
    let clear = false;
    for (let step = 0; step < 16 && !clear; step++) {
      for (const direction of [side, -side]) {
        const offset = direction * (lateral + step * 100);
        parts.forEach((part, i) => {
          part.position
            .copy(initial[i])
            .addScaledVector(right, offset - side * lateral);
          part.updateWorldMatrix(true, true);
        });
        const bounds = new T.Box3();
        parts.forEach((part) => bounds.union(new T.Box3().setFromObject(part)));
        bounds.expandByScalar(130);
        if (road.some((p) => bounds.containsPoint(p))) continue;
        district.userData.skywellCanal.lateral = offset;
        clear = true;
        break;
      }
    }
    if (!clear)
      throw new Error(`Skywell waterway has no clear off-course site: ${name}`);
  }
  function addVeilAqueduct(curtain) {
    // View from the takeoff looks into the two side falls. The four mouths
    // of the existing flight cue keep their original frame at z=0.
    const bridge = new T.Group();
    bridge.name = 'Skywell / Veil distributor bridge';
    bridge.position.copy(curtain.position);
    bridge.quaternion.copy(curtain.quaternion);
    bridge.rotateY(Math.PI);
    group.add(bridge);
    const distance = track.curtains[0].s;
    const stone = [],
      bronze = [],
      wings = [],
      pools = [];
    const span = (x, width, height) =>
      new T.Matrix4().compose(
        new T.Vector3(x, 5.5, 15),
        new T.Quaternion().setFromAxisAngle(UP, Math.PI / 2),
        new T.Vector3(0.96, height, width / SPAN),
      );
    for (const side of [-1, 1]) {
      const x = side * 184;
      wings.push(span(x, 96, 1.32));
      const crest = new T.Vector3(x, 6, 26);
      outlet(bridge, crest, distance, Math.PI, stone, bronze);
      const bed = new T.Vector3(x, -350, 58);
      pools.push(frame(bed));
      stone.push(frame(new T.Vector3(x, -354.35, 58), [112, 8, 84]));
      for (const bank of [-1, 1]) {
        stone.push(frame(new T.Vector3(x + bank * 54, -349, 58), [6, 6, 84]));
        stone.push(frame(new T.Vector3(x, -349, 58 + bank * 39), [104, 6, 6]));
      }
      stone.push(frame(new T.Vector3(x, -144, 0), [128, 10, 66]));
      place('island-shard', distance, {
        position: bridge.localToWorld(new T.Vector3(x, -147, -28)),
        scale: [1.54, 1.25, 1.14],
      });
      place('island-shard', distance, {
        position: bridge.localToWorld(new T.Vector3(x, -357, 58)),
        scale: [1.53, 1, 1.52],
      });
    }
    // The central bay is wider than its two receiving piers. A continuous
    // curved corbel gathers each springer into a dressed outboard capital.
    const corbels = [-1, 1].map((side) =>
      new T.Matrix4().compose(
        new T.Vector3(side * 136, -45.5, 15),
        new T.Quaternion().setFromAxisAngle(UP, side < 0 ? Math.PI : 0),
        new T.Vector3(1, 1, 1),
      ),
    );
    const profile = new T.Shape();
    profile.moveTo(-34, 0.5);
    profile.lineTo(4, 0.5);
    profile.lineTo(4, -40);
    profile.lineTo(-5, -40);
    profile.bezierCurveTo(-6, -21, -15, -9, -34, -3.5);
    profile.closePath();
    const fan = new T.ExtrudeGeometry(profile, {
      depth: 18,
      bevelSize: 0.5,
      bevelThickness: 0.6,
      bevelSegments: 2,
    }).translate(0, 0, -9);
    geometries.add(fan);
    instances(
      bridge,
      'Skywell / Veil springing corbels',
      fan,
      materials.trim,
      corbels,
    );
    for (const side of [-1, 1]) {
      bronze.push(frame(new T.Vector3(side * 120, -46.3, 15), [38, 1.2, 21]));
      bronze.push(frame(new T.Vector3(side * 136, -85.5, 15), [17, 2.2, 22]));
    }
    // Only the upper pointed arch crosses the flight corridor. Both tiers
    // of the original sculpted Zephyr bay remain in the outboard abutments.
    for (const [role, bay] of Object.entries(bays)) {
      instances(
        bridge,
        'Skywell / Veil side arcades',
        bay,
        materials[role],
        wings,
      );
      const top = bay.clone();
      const p = top.attributes.position;
      const faces = [];
      for (let i = 0; i < p.count; i += 3)
        if (Math.min(p.getY(i), p.getY(i + 1), p.getY(i + 2)) > -52)
          faces.push(i, i + 1, i + 2);
      top.setIndex(faces);
      geometries.add(top);
      instances(bridge, 'Skywell / Veil vault', top, materials[role], [
        span(0, 272, 1),
      ]);
    }
    stone.push(frame(new T.Vector3(0, 5, 16), [274, 6, 18]));
    for (const z of [7, 25])
      bronze.push(frame(new T.Vector3(0, 8.4, z), [274, 1, 2]));
    instances(
      bridge,
      'Skywell / Veil distributor',
      box,
      materials.stone,
      stone,
    );
    instances(bridge, 'Skywell / Veil coping', box, materials.bronze, bronze);
    instances(
      bridge,
      'Skywell / Veil basins',
      receivingFlow.geometry,
      receivingFlow.material,
      pools,
    );
  }
  let disposed = false;
  return {
    group,
    addVeilAqueduct,
    dispose() {
      if (disposed) return;
      disposed = true;
      group.traverse((object) => {
        if (object.isInstancedMesh) object.dispose();
      });
      geometries.forEach((geometry) => geometry.dispose());
      spray.material.dispose();
      foam.material.dispose();
      Object.values(materials).forEach((material) => material.dispose());
      group.clear();
    },
  };
}
