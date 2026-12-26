import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRouteClearance } from '../../../environment/placement.js';
import { beamTransform } from '../../../track/geometry.js';
import { finishZephyrMaterial } from './materials.js';
import { distantDistricts } from './distances.js';
import { zephyrAqueductBay } from './geometry/aqueduct-bay.js';

// Outer cloister causeways connect the skyline to a built, inhabited archipelago.
// Every bay is tested against all banked decks, not just its nearest route point.
export async function createZephyrInfrastructure(track, stoneTexture) {
  const group = new T.Group();
  group.name = 'Zephyr / connected outer cloister aqueducts';
  const clearance = createRouteClearance(track, {
    sidePadding: 22,
    localVertical: [-28, 48],
  });
  const stone = new T.MeshStandardMaterial({
    name: 'Zephyr aqueduct limestone',
    color: '#93938b',
    roughness: 0.86,
  });
  const bronze = new T.MeshStandardMaterial({
    name: 'Zephyr aqueduct bronze',
    color: '#8c7050',
    roughness: 0.46,
    metalness: 0.73,
  });
  finishZephyrMaterial(stone, { stoneTexture });
  finishZephyrMaterial(bronze);
  const trim = new T.MeshStandardMaterial({
    name: 'Zephyr dressed gallery arrises',
    color: '#c3b9a2',
    roughness: 0.72,
  });
  finishZephyrMaterial(trim, { stoneTexture });
  const stoneParts = [],
    bronzeParts = [],
    trimParts = [],
    unit = new T.BoxGeometry();
  const masonryBay = Object.fromEntries(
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
      return [role, geometry];
    }),
  );
  // These skyline bridges remain outside the driving district. Reduce the
  // two shared masonry profiles before repeating them across a kilometre.
  const reduced = await distantDistricts(Object.values(masonryBay), {
    far: new Map(),
  });
  for (const [key, geometry] of Object.entries(masonryBay)) {
    if (reduced.has(geometry)) {
      masonryBay[key] = reduced.get(geometry);
      geometry.dispose();
    }
  }
  const box = (p, scale, yaw, parts = stoneParts) => {
    const g = unit.clone().scale(...scale);
    g.applyMatrix4(
      new T.Matrix4().compose(
        p,
        new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw),
        new T.Vector3(1, 1, 1),
      ),
    );
    parts.push(g);
  };
  for (const [aa, bb] of [
    [
      [-945, -35, 1487],
      [336, 32, 1142],
    ],
    [
      [-3340, 20, 1180],
      [-2170, -48, 1170],
    ],
    [
      [-4150, -41, -262],
      [-3140, -126, -1290],
    ],
    [
      [-2130, 60, -1765],
      [-680, -159, -1740],
    ],
    [
      [843, -44, 57],
      [514, -147, -841],
    ],
  ]) {
    const a = new T.Vector3(...aa),
      b = new T.Vector3(...bb),
      delta = b.clone().sub(a),
      length = delta.length();
    const direction = delta.clone().setY(0).normalize(),
      right = new T.Vector3(direction.z, 0, -direction.x);
    const count = Math.ceil(length / 78),
      step = length / count,
      yaw = Math.atan2(direction.x, direction.z);
    for (let i = 0; i < count; i++) {
      const c = a.clone().lerp(b, (i + 0.5) / count),
        top = c.y;
      // The seated capitals extend beyond each nominal 78 m masonry bay.
      if (
        !clearance.clears(
          c.x,
          c.z,
          26,
          step * (99 / 78) + 4,
          top + 15,
          yaw,
          top - 123,
        )
      )
        continue;
      box(c.clone(), new T.Vector3(22, 7, step + 1), yaw);
      for (const side of [-1, 1]) {
        box(
          c
            .clone()
            .addScaledVector(right, side * 11)
            .add(new T.Vector3(0, 7, 0)),
          new T.Vector3(3, 9, step + 1),
          yaw,
        );
        box(
          c
            .clone()
            .addScaledVector(right, side * 12)
            .add(new T.Vector3(0, 12, 0)),
          new T.Vector3(1.1, 1.3, step + 2),
          yaw,
          bronzeParts,
        );
      }
      const start = c.clone().addScaledVector(direction, -step / 2);
      box(
        start.clone().add(new T.Vector3(0, -61, 0)),
        new T.Vector3(16, 116, 19),
        yaw,
      );
      box(
        start.clone().add(new T.Vector3(0, -116, 0)),
        new T.Vector3(28, 12, 31),
        yaw,
      );
      // Continuous lower caisson ties every pier to the island abutments.
      box(
        c.clone().add(new T.Vector3(0, -116, 0)),
        new T.Vector3(24, 10, step + 2),
        yaw,
      );
      // Blender-authored webs and radial masonry carry the load between the
      // piers. Preserve quiet broad faces and open, deeply recessed arches.
      const transform = new T.Matrix4().compose(
        c,
        new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw),
        new T.Vector3(1, 1, step / 78),
      );
      stoneParts.push(masonryBay.stone.clone().applyMatrix4(transform));
      trimParts.push(masonryBay.trim.clone().applyMatrix4(transform));
      const brace = beamTransform(
        start.clone().add(new T.Vector3(0, -35, 0)),
        c.clone().add(new T.Vector3(0, -5, 0)),
        1.1,
        1.1,
      );
      bronzeParts.push(
        unit
          .clone()
          .applyMatrix4(
            new T.Matrix4().compose(
              brace.position,
              brace.quaternion,
              brace.scale,
            ),
          ),
      );
    }
  }
  Object.values(masonryBay).forEach((geometry) => geometry.dispose());
  // Three occupied lantern galleries give the climbing needle a readable scale.
  // Their floor plates seat into the core; the outer arcade stays inside the
  // spiral radius and is tested against all elevated and banked route spans.
  const core = new T.Vector3(...track.landmarks.cloudspire.position);
  for (const level of [12, 185, 356]) {
    const ringPoint = (a, r, y) =>
      new T.Vector3(core.x + Math.cos(a) * r, y, core.z + Math.sin(a) * r);
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12,
        p = ringPoint(a, 28, level);
      if (
        !clearance.clears(
          p.x,
          p.z,
          26,
          12,
          level + 4,
          Math.PI / 2 - a,
          level - 4,
        )
      )
        continue;
      box(p, new T.Vector3(26, 7, 12), Math.PI / 2 - a);
      if (i % 2) continue;
      const base = ringPoint(a, 37, level + 18);
      if (!clearance.clears(base.x, base.z, 6, 6, level + 44, 0, level))
        continue;
      box(base, new T.Vector3(5, 36, 5), 0);
      for (const y of [level + 2, level + 33])
        box(
          new T.Vector3(base.x, y, base.z),
          new T.Vector3(7, 2, 7),
          0,
          trimParts,
        );
      for (const dx of [-2.2, 2.2])
        for (const dz of [-2.2, 2.2])
          box(
            base.clone().add(new T.Vector3(dx, 0, dz)),
            new T.Vector3(0.85, 31, 0.85),
            0,
            trimParts,
          );
      box(ringPoint(a, 37, level + 38), new T.Vector3(9, 4, 9), 0);
      const next = a + Math.PI / 6,
        pts = [];
      const neighbor = ringPoint(next, 37, level + 18);
      if (!clearance.clears(neighbor.x, neighbor.z, 6, 6, level + 44, 0, level))
        continue;
      for (let k = 0; k <= 16; k++) {
        const t = k / 16;
        pts.push(
          ringPoint(
            a + (next - a) * t,
            37,
            level + 29 + 15 * Math.sin(Math.PI * t),
          ),
        );
      }
      const arch = new T.TubeGeometry(
        new T.CatmullRomCurve3(pts),
        20,
        1.8,
        7,
        false,
      );
      arch.computeBoundingBox();
      const b = arch.boundingBox,
        c = b.getCenter(new T.Vector3()),
        size = b.getSize(new T.Vector3());
      if (clearance.clears(c.x, c.z, size.x, size.z, b.max.y, 0, b.min.y))
        stoneParts.push(arch);
      else arch.dispose();
      const brace = beamTransform(
        ringPoint(a, 10, level - 24),
        ringPoint(a, 37, level - 1),
        2.4,
        2.4,
      );
      bronzeParts.push(
        unit
          .clone()
          .applyMatrix4(
            new T.Matrix4().compose(
              brace.position,
              brace.quaternion,
              brace.scale,
            ),
          ),
      );
    }
  }
  unit.dispose();
  for (const [parts, material] of [
    [stoneParts, stone],
    [bronzeParts, bronze],
    [trimParts, trim],
  ]) {
    const flat = parts.map((g) => (g.index ? g.toNonIndexed() : g));
    const g = mergeGeometries(flat);
    new Set([...parts, ...flat]).forEach((p) => p.dispose());
    const m = new T.Mesh(g, material);
    m.castShadow = false;
    m.receiveShadow = true;
    group.add(m);
  }
  return group;
}
