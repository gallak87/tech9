import * as T from 'three';
import { lots } from './resorts.js';
import { createBlock } from './resorts/geometry.js';
import { resortFinish } from './resorts/facade.js';
import { gardenLight } from './resorts/hotels.js';
import { nightStreets } from './promenade/streets.js';
import { garden } from './promenade/garden.js';

function promenadePlan(track) {
  const parcels = lots(track);
  const palms = [],
    lamps = [],
    road = [];
  const wheel = track.roulette.center;
  const pools = [
    { x: wheel.x, z: wheel.z, w: 0, r: 114 },
    { x: 1100, z: -500, w: 0, r: 134 },
    { x: 145, z: 440, w: 136, r: 30 },
  ];
  for (const jump of track.jumps) {
    const a = track.sample(jump.takeoff).position;
    const b = track.sample(jump.landingStart).position;
    const sign = Math.sign(b.x - a.x);
    const from = a.x - 88 * sign,
      to = b.x + 310 * sign;
    pools.push({
      x: (from + to) / 2,
      z: a.z,
      w: Math.abs(to - from) / 2 - 87,
      r: 87,
    });
  }
  for (let s = 0; s < track.length; s += 8) {
    const { position, tangent } = track.sample(s);
    const dir = Math.atan2(tangent.x, tangent.z);
    const runway = track.jumps.some(
      (j) => s > j.takeoff - 155 && s < j.landingEnd + 105,
    );
    const tunnel =
      s > track.landmarks.barrel - 60 && s < track.landmarks.casino + 60;
    road.push({
      x: position.x,
      z: position.z,
      dx: Math.cos(dir),
      dz: -Math.sin(dir),
      clearance: runway ? 96 : tunnel ? 75 : 32,
    });
  }

  let seed = 481;
  const random = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  function plant(list, x, z, h) {
    // Keep the sightline between the second arch and the gold spindle open.
    if (x > 0 && x < 125 && z > 87 && z < 208) return;
    const palm = list === palms;
    const pad = palm ? 8 : 2;
    for (const p of pools) {
      const u = Math.max(Math.abs(p.x - x) - p.w, 0);
      if (u * u + (z - p.z) ** 2 < (p.r + pad) ** 2) return;
    }
    for (const s of road)
      if ((s.x - x) ** 2 + (s.z - z) ** 2 < (s.clearance + pad) ** 2) return;
    for (const p of parcels) {
      const dx = x - p.x,
        dz = z - p.z;
      if (
        Math.abs(dx * p.cs - dz * p.sn) < p.w + pad &&
        Math.abs(dx * p.sn + dz * p.cs) < p.d + pad
      )
        return;
    }
    for (const tree of palms)
      if ((tree.x - x) ** 2 + (tree.z - z) ** 2 < (palm ? 21 : 9) ** 2) return;
    for (const lamp of lamps)
      if ((lamp.x - x) ** 2 + (lamp.z - z) ** 2 < (palm ? 9 : 16) ** 2) return;
    list.push({
      x,
      z,
      h,
      yaw: random() * Math.PI * 2,
      spread: 0.86 + 0.26 * random(),
    });
  }

  // Continuous garden behind the fountains. The near bank frames the end
  // jets but stays open in front of the fan of water and the star sign.
  for (let x = -81; x <= 383; x += 32) {
    plant(palms, x, 485 + 9 * random(), 36 + 10 * random());
    plant(lamps, x + 12, 478, 16);
  }
  for (const x of [-70, -33, 289, 327, 366])
    plant(palms, x, 397, 36 + 9 * random());
  for (const p of pools.slice(3)) {
    for (const side of [-1, 1])
      for (let x = p.x - p.w; x < p.x + p.w; x += 42)
        plant(palms, x, p.z + side * 107, 34 + 12 * random());
  }
  // Stagger both sides to preserve views of the casino entrances. Recheck
  // against the entire loop so nothing can intrude into a second bend.
  for (const side of [-1, 1]) {
    for (let i = 0; i < road.length; i += 7 + Math.floor(5 * random())) {
      const p = road[i];
      if (p.clearance > 32) continue;
      const d = side * (43 + 14 * random());
      plant(palms, p.x + d * p.dx, p.z + d * p.dz, 29 + 15 * random());
    }
    for (let i = 3; i < road.length; i += 7) {
      const p = road[i];
      if (p.clearance > 32) continue;
      plant(lamps, p.x + side * 36 * p.dx, p.z + side * 36 * p.dz, 26);
    }
  }
  return { palms, lamps, road, parcels, pools };
}

export function createPromenade({ track }) {
  const group = new T.Group();
  group.name = 'Jackpot Boulevard / promenade';
  const plan = promenadePlan(track);
  const streets = nightStreets(plan);
  group.add(streets.mesh);
  const crystals = createBlock();
  const drop = plan.pools[4];
  const trees = plan.palms.filter((p) => {
    const bank = Math.abs(p.z - drop.z);
    if (
      Math.abs(bank - 107) > 0.1 ||
      Math.round((p.x - drop.x + drop.w) / 42) % 2
    )
      return true;
    crystals.lot(p.x, p.z, 0);
    gardenLight(crystals);
    return false;
  });
  group.add(crystals.mesh(resortFinish(), 'Jackpot / crystal garden'));
  garden(group, { palms: trees, lamps: plan.lamps });
  return { group, update: streets.update, dispose: streets.dispose };
}
