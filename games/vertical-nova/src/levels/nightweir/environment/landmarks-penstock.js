import * as T from 'three';
import { createSurgeColumn } from '@worldkit/environment/industrial';
import { basinsFor, POWER } from '../stations.js';

const iron = 0x20363c,
  pressure = 0x287078,
  oxide = 0xc24322;
const concrete = 0x697777,
  alloy = 0xbac2b0;
const glow = (at, intensity = 3) => ({ color: 0xffb45e, at, intensity });

export function buildPenstock(track, batch) {
  const basins = basinsFor(track);
  const { start, end } = track.inversion;
  const low = start - 195,
    high = end + 130;
  function pipeAxis(s) {
    const { position, tangent } = track.sample(s);
    const across = new T.Vector3(tangent.z, 0, -tangent.x).normalize();
    // The mains follow the gorge wall, staying plumb through the inversion.
    // Intermediate anchor bents keep the smaller equalizer below the feed.
    return position
      .addScaledVector(across, 83)
      .addScaledVector(T.Object3D.DEFAULT_UP, 7);
  }
  const bed = (p) => basins.find((b) => p.z >= b.start && p.z < b.end).y - 18;
  const towers = [low, POWER.works, high];
  for (const [i, s] of towers.entries()) {
    const origin = pipeAxis(s);
    origin.y -= 59;
    batch('Pressure works / surge column ' + i, origin, ({ add }) => {
      const at = s - 1050;
      const finishes = {
        iron,
        pressure,
        concrete,
        alloy,
        oxide,
        stone: 0xb5beb7,
        gallery: glow(at, 1.6),
        workLight: glow(at),
        signal: { color: 0xff5030, intensity: 4, at },
      };
      const parts = createSurgeColumn({
        depth: origin.y - bed(origin) + 10,
        height: [145, 103, 170][i],
      });
      for (const { kind, geometry } of parts) add(finishes[kind], geometry);
    });
  }
  const origin = pipeAxis(start);
  batch(
    'Pressure works / high head mains',
    origin,
    ({ add, box, collision }) => {
      const path = Array.from({ length: 43 }, (_, i) =>
        pipeAxis(T.MathUtils.lerp(low, high, i / 42)).sub(origin),
      );
      const main = new T.CatmullRomCurve3(path);
      for (const [offset, radius] of [
        [0, 14.5],
        [-24, 6.2],
      ]) {
        const pipe = new T.TubeGeometry(main, 90, radius, 20);
        add(offset ? pressure : oxide, pipe.translate(0, offset, 0));
      }
      const n = Math.floor(main.getLength() / 41);
      for (let i = 1; i < n; i++) {
        const t = i / n;
        const p = main.getPointAt(t);
        const tangent = main.getTangentAt(t);
        const q = new T.Quaternion().setFromUnitVectors(
          T.Object3D.DEFAULT_UP,
          tangent,
        );
        const world = p.clone().add(origin);
        const s = T.MathUtils.lerp(low, high, t);
        if (i % 3 === 0 && towers.every((d) => Math.abs(d - s) > 48)) {
          const h = world.y - 32 - bed(world);
          box(concrete, p.x, p.y - 32 - h / 2, p.z, 24, h + 3, 20, 1.5);
          box(iron, p.x, p.y - 33, p.z, 37, 8, 26, 0.7);
          box(pressure, p.x, p.y - 26, p.z, 29, 10, 15, 0.5);
          box(iron, p.x, p.y - 17, p.z, 28, 8, 13, 0.6);
        }
        if (collision) continue;
        for (const [r, dy] of [
          [16.2, 0],
          [7.4, -24],
        ]) {
          const ring = new T.CylinderGeometry(r, r, 3.6, 24, 1, true);
          add(iron, ring.applyQuaternion(q).translate(p.x, p.y + dy, p.z));
        }
        const rim = new T.CylinderGeometry(16.4, 16.4, 0.72, 24, 1, true);
        add(
          i % 3 === 0 ? glow(s - 780) : alloy,
          rim.applyQuaternion(q).translate(p.x, p.y, p.z),
        );
      }
    },
  );
}
