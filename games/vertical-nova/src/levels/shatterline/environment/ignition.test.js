import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { mockLevelModelFetch } from '../../../../tools/level-model-files.mjs';
import { inspectJump } from '../../../../tools/shatterline-inspect.mjs';
import { getVehiclePace } from '../../../physics/index.js';
import { collectRoadSurfaces } from '../../../pickups/device-mount.js';
import { disposeGroup } from '../../../pickups/geometry.js';
import { createDeviceHardware } from '../../../pickups/hardware.js';
import { inductionBanks, sledPose } from '../driver.js';
import createLevel from '../index.js';
import { bankTriangles } from './banks.js';

const level = createLevel();
const track = level.createTrack();
const banks = inductionBanks(track);
const jump = track.jumps.find((j) => j.id === 'severance');
const crossing = (elapsed) => ({
  mode: 'flight',
  flight: { id: jump.id, elapsed },
});
const matrix = ({ quaternion, position }) =>
  new T.Matrix4().makeRotationFromQuaternion(quaternion).setPosition(position);

function volume(name, local, frame) {
  const transform = matrix(frame);
  return {
    name,
    local,
    bounds: local.clone().applyMatrix4(transform),
    inverse: transform.invert(),
  };
}

// Check rendered triangles, including individual kit instances. Broad-phase
// boxes alone would block the open centre of each crown.
function checkClearance(roots, volumes, sled, mounts) {
  const groups = [];
  for (let i = 0; i < volumes.length; i += 20) {
    const set = volumes.slice(i, i + 20);
    const bounds = new T.Box3();
    for (const item of set) bounds.union(item.bounds);
    groups.push({ set, bounds });
  }
  const transform = new T.Matrix4(),
    box = new T.Box3();
  const face = new T.Triangle(),
    local = new T.Triangle();
  for (const root of roots) {
    root.updateMatrixWorld(true);
    root.traverse((mesh) => {
      if (
        !mesh.isMesh ||
        mesh.material.isShaderMaterial ||
        mesh.parent === sled ||
        mesh.parent.parent === mounts
      )
        return;
      const { geometry, isBatchedMesh, isInstancedMesh } = mesh;
      const {
        index,
        attributes: { position },
      } = geometry;
      const instances = isBatchedMesh
        ? mesh.instanceCount
        : isInstancedMesh
          ? mesh.count
          : 1;
      for (let i = 0; i < instances; i++) {
        transform.identity();
        if (isBatchedMesh || isInstancedMesh) mesh.getMatrixAt(i, transform);
        transform.premultiply(mesh.matrixWorld);
        let start = 0,
          count = index?.count ?? position.count;
        if (isBatchedMesh) {
          const id = mesh.getGeometryIdAt(i);
          mesh.getBoundingBoxAt(id, box);
          ({ start, count } = mesh.getGeometryRangeAt(id));
        } else {
          if (!geometry.boundingBox) geometry.computeBoundingBox();
          box.copy(geometry.boundingBox);
        }
        box.applyMatrix4(transform);
        const nearby = groups.filter((g) => g.bounds.intersectsBox(box));
        if (!nearby.length) continue;
        for (let j = start; j < start + count; j += 3) {
          face.a
            .fromBufferAttribute(position, index?.getX(j) ?? j)
            .applyMatrix4(transform);
          face.b
            .fromBufferAttribute(position, index?.getX(j + 1) ?? j + 1)
            .applyMatrix4(transform);
          face.c
            .fromBufferAttribute(position, index?.getX(j + 2) ?? j + 2)
            .applyMatrix4(transform);
          box
            .makeEmpty()
            .expandByPoint(face.a)
            .expandByPoint(face.b)
            .expandByPoint(face.c);
          for (const group of nearby) {
            if (!group.bounds.intersectsBox(box)) continue;
            for (const v of group.set) {
              if (!v.bounds.intersectsBox(box)) continue;
              local.a.copy(face.a).applyMatrix4(v.inverse);
              local.b.copy(face.b).applyMatrix4(v.inverse);
              local.c.copy(face.c).applyMatrix4(v.inverse);
              if (v.local.intersectsTriangle(local))
                assert.fail(
                  v.name +
                    ' clips ' +
                    (mesh.userData.placementIds?.[i] ||
                      mesh.name ||
                      mesh.material.name),
                );
            }
          }
        }
      }
    });
  }
}

function bankVolumes(mounts) {
  const solids = bankTriangles(track);
  assert.equal(mounts.children.length, 12);
  return mounts.children.flatMap((mount, i) => {
    const bank = banks[i],
      frame = track.sample(bank.station);
    const inverse = matrix(frame).invert();
    const sides = [new T.Box3(), new T.Box3()];
    const rendered = new Set();
    for (const { geometry } of mount.children) {
      const {
        index,
        attributes: { position },
      } = geometry;
      for (let j = 0; j < index.count; j += 3) {
        const points = [0, 1, 2].map((k) =>
          new T.Vector3().fromBufferAttribute(position, index.getX(j + k)),
        );
        rendered.add(points.flatMap((p) => p.toArray()).join());
        for (const p of points) p.applyMatrix4(inverse);
        // Under-deck brackets deliberately join the supporting road.
        if (points.every((p) => p.y < 0)) continue;
        const side = sides[Number(points[0].x > 0)];
        for (const p of points) side.expandByPoint(p);
      }
    }
    const id = 'shatterline-' + bank.jumpId + '-coil-' + bank.index;
    const faces = solids.filter((face) => face.id === id);
    assert.ok(faces.length > 0, id);
    for (const face of faces)
      assert.ok(
        rendered.has(face.points.flat().map(Math.fround).join()),
        id + ' mismatched collider',
      );
    assert.ok(
      sides[0].max.x < -track.width / 2 && sides[1].min.x > track.width / 2,
      id,
    );
    return sides.map((side) => {
      assert.ok(!side.isEmpty());
      side.min.y = 0;
      return volume(id, side, frame);
    });
  });
}

function sledVolumes(sled) {
  // Jacket and skids, excluding the exhaust and vapour. Four metres of
  // padding overlaps successive poses even at the end of the launch run.
  const body = new T.Box3().setFromObject(sled.children[0]).expandByScalar(4);
  const lane = new T.Box3(
    new T.Vector3(-track.width / 2, -1, -2.1),
    new T.Vector3(track.width / 2, 12, 2.1),
  );
  const stations = [];
  for (let s = 0; s < track.jumps[0].takeoff; s += 4)
    stations.push(matrix(track.sample(s)).invert());
  const result = [],
    local = new T.Matrix4(),
    box = new T.Box3();
  for (let tick = 0; tick < 6 * 120; tick++) {
    const time = tick / 120;
    const pose = sledPose(track, { time, distance: 0 });
    if (!pose.visible) break;
    const m = matrix(pose);
    for (const inverse of stations)
      assert.ok(
        !box
          .copy(body)
          .applyMatrix4(local.multiplyMatrices(inverse, m))
          .intersectsBox(lane),
        'summit at ' + time,
      );
    result.push(volume('summit at ' + time, body, pose));
  }
  assert.ok(result.length > 4 * 120);
  for (let tick = 0; tick < 3.65 * 120; tick++) {
    const time = tick / 120;
    const pose = sledPose(track, { distance: jump.takeoff }, crossing(time));
    assert.ok(pose.visible);
    result.push(volume('Severance at ' + time, body, pose));
  }
  return result;
}

test('Shatterline ignition hardware and both sled passes clear the racing lane, crowns, terrain and gates', async (t) => {
  mockLevelModelFetch(t);
  const environment = await level.createEnvironment({
    track,
    loadTexture: async () => new T.Texture(),
  });
  t.after(() => environment.dispose());
  const road = level.createRoad({ track });
  t.after(() => road.dispose());
  const hardware = createDeviceHardware({
    track,
    surfaces: collectRoadSurfaces(road.group),
    devices: level.racing.createDevices(track),
    quality: 'high',
  });
  t.after(() => hardware.forEach(({ group }) => disposeGroup(group)));
  const sled = environment.group.getObjectByName(
    'Shatterline / unmanned pressure test',
  );
  const mounts = environment.group.getObjectByName(
    'Shatterline / phased induction banks',
  );
  const volumes = [...sledVolumes(sled), ...bankVolumes(mounts)];
  checkClearance(
    [environment.group, road.group, ...hardware.map((h) => h.group)],
    volumes,
    sled,
    mounts,
  );

  await t.test(
    'High and Low replay both passes and all discharges on retry, with reduced motion retaining the cues',
    () => {
      const trail = sled.children.find((child) => child.isGroup);
      const lamps = mounts.children.map(
        (mount) =>
          mount.children.find((mesh) => mesh.material.isMeshBasicMaterial)
            .material,
      );
      for (const quality of ['high', 'low']) {
        const show = (distance, time, motion, reducedMotion = false) => {
          const state = { distance, time };
          environment.update({
            state,
            time,
            motion,
            settings: { quality, reducedMotion },
          });
          const pose = sledPose(track, state, motion);
          assert.equal(sled.visible, pose.visible);
          if (pose.visible) {
            assert.ok(sled.position.equals(pose.position));
            assert.ok(sled.quaternion.equals(pose.quaternion));
            assert.equal(trail.visible, !reducedMotion);
          }
        };
        for (let retry = 0; retry < 2; retry++) {
          show(0, 0);
          assert.ok(sled.visible);
          show(0, 0, undefined, true);
          show(0, 7);
          assert.ok(!sled.visible);
          const idle = lamps[0].color.clone();
          for (const [i, bank] of banks.entries()) {
            show(bank.station, 30);
            assert.ok(mounts.children[i].visible);
            const bright = lamps[i].color.b;
            assert.ok(bright > idle.b);
            assert.ok(
              lamps.every((lamp, k) => k === i || lamp.color.equals(idle)),
            );
            show(bank.station, 30, undefined, true);
            assert.ok(mounts.children[i].visible);
            assert.ok(lamps[i].color.b > idle.b && lamps[i].color.b < bright);
          }
          show(jump.takeoff, 34, crossing(1.5));
          assert.ok(sled.visible);
          assert.ok(lamps.every((lamp) => lamp.color.equals(idle)));
          show(jump.takeoff, 34, crossing(1.5), true);
          show(jump.takeoff, 37, crossing(3.65));
          assert.ok(!sled.visible);
        }
      }
    },
  );
  const releases = new Map();
  for (const group of [sled, mounts])
    group.traverse(({ material }) => {
      if (!material || releases.has(material)) return;
      releases.set(material, 0);
      material.addEventListener('dispose', () =>
        releases.set(material, releases.get(material) + 1),
      );
    });
  environment.dispose();
  environment.dispose();
  for (const count of releases.values()) assert.equal(count, 1);
});

test('Severance sled crosses downrange ahead of cruise and boosted pilots', () => {
  const lip = track.sample(jump.takeoff);
  const { cruiseSpeed, boostSpeed } = getVehiclePace('needle', track.pace);
  for (const speed of [cruiseSpeed, boostSpeed]) {
    const { trace } = inspectJump({
      track,
      jump,
      shipId: 'needle',
      speed,
      retainTrace: true,
      input: {
        throttle: 1,
        boost: speed === boostSpeed,
        steer: 0,
        brake: 0,
        airbrake: false,
      },
    });
    assert.ok(trace.length >= 3.65 * 120);
    let crossed = false;
    for (const { position, time } of trace) {
      if (time >= 3.65) break;
      const pose = sledPose(track, { distance: jump.takeoff }, crossing(time));
      const offset = pose.position.clone().sub(new T.Vector3(...position));
      assert.ok(offset.length() > 150, 'close pass at ' + time);
      if (Math.abs(time - 1.5) < 1e-6) {
        crossed = true;
        assert.ok(
          Math.abs(pose.position.clone().sub(lip.position).dot(lip.right)) <
            0.01,
        );
        assert.ok(offset.dot(lip.tangent) > 150);
      }
    }
    assert.ok(crossed);
  }
});
