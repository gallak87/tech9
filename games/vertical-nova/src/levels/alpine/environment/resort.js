import { Quaternion, Vector3 } from 'three';
import { seededRandom } from '../../../track/geometry.js';
import { lodgeMaterial, district } from './resort-batch.js';
import { chalet, church, summit } from './resort-buildings.js';
import { stand, flags } from './resort-race.js';

const up = new Vector3(0, 1, 0),
  cache = new WeakMap();
const { sin, cos, hypot, max, min } = Math;

// Sites use +Z as the facade, independent of a banked or rolled deck.
// Keep footprints shared by foundations, the forest clearances and solids.
export function resortLots(track, ground) {
  if (cache.has(track)) return cache.get(track);
  const lots = [],
    rng = seededRandom(15861),
    half = track.width / 2;
  const guide = [];
  for (let d = 0; d <= track.length; d += 16)
    guide.push(track.sample(d).position);
  function plot(kind, s, offset, w, d, turn = 0) {
    const { position, tangent } = track.sample(s);
    const theta = Math.atan2(tangent.x, tangent.z);
    const x = position.x + offset * cos(theta),
      z = position.z - offset * sin(theta);
    const yaw = theta - (Math.sign(offset) * Math.PI) / 2 + turn;
    let lo = Infinity,
      hi = -Infinity;
    for (const i of [-0.5, 0, 0.5])
      for (const k of [-0.5, 0, 0.5]) {
        const y = ground(
          x + i * w * cos(yaw) + k * d * sin(yaw),
          z + k * d * cos(yaw) - i * w * sin(yaw),
        );
        lo = min(lo, y);
        hi = max(hi, y);
      }
    return {
      kind,
      x,
      z,
      yaw,
      offset,
      width: w,
      depth: d,
      bottom: lo - 4,
      y: max(hi + 0.4, position.y - 10),
      s,
      roadY: position.y,
      radius: hypot(w, d) / 2,
    };
  }
  function add(site) {
    site.seed = 1 + 313 * lots.length;
    lots.push(site);
  }
  function sideFlags(s) {
    for (const side of [-1, 1]) {
      const site = plot('flags', s, side * (half + 3.5), 5, 3);
      site.y = site.roadY - 1.8;
      site.bottom = min(site.bottom, site.y - 2);
      add(site);
    }
  }
  function crowd(s, n, side) {
    for (let i = 0; i < n; i++) {
      const site = plot('stand', s + i * 43, side * (half + 12), 42, 16);
      site.y = site.roadY - 1.65;
      site.lights = s > track.finishDistance - 250 && i % 2 === 0;
      site.bottom = min(site.bottom, site.y - 3);
      add(site);
    }
  }
  const main = track.jumps.find((j) => j.id === 'lauber');
  for (const j of track.jumps) {
    sideFlags(j.takeoff - 15);
    sideFlags(j.landingStart + 15);
    const n = j === main ? 4 : 2;
    for (const side of [-1, 1]) crowd(j.landingStart + 49, n, side);
    sideFlags(j.landingStart + 39 + n * 43);
    sideFlags(j.landingEnd - 38);
  }
  const finish = track.finishDistance;
  sideFlags(34);
  for (const side of [-1, 1]) crowd(finish - 180, 5, side);
  sideFlags(finish - 6);
  sideFlags(finish + 45);
  const spire = plot('church', track.churchStation, -105, 40, 53, 0.79);
  add(spire);
  for (const [s, o] of [
    [47, -64],
    [105, 70],
  ]) {
    const site = plot('summit', s, o, 70, 38);
    site.y = max(site.roadY - 4, site.y - 1);
    site.observatory = o > 0;
    add(site);
  }
  function lane(start, end, offset, suburb = false) {
    for (let s = start; s < end; s += 32 + rng() * 17) {
      if (rng() < (suburb ? 0.35 : 0.19)) continue;
      const w = 18 + Math.floor(rng() * 10),
        d = 18 + Math.floor(rng() * 10);
      // Keep the church square visible down the first receiver.
      if (
        offset < 0 &&
        offset > -155 &&
        s > track.churchStation - 143 &&
        s < track.churchStation + 52
      )
        continue;
      const yaw = (rng() - 0.5) * 1.27 + (rng() < 0.32 ? Math.PI / 2 : 0);
      const site = plot('lodge', s, offset + (rng() - 0.5) * 22, w, d, yaw);
      const { x, z, radius, y, bottom } = site;
      if (
        y - bottom > 22 ||
        guide.some((p) => hypot(x - p.x, z - p.z) < radius + half + 4)
      )
        continue;
      if (lots.some((p) => hypot(x - p.x, z - p.z) < radius + p.radius + 2))
        continue;
      site.floors = 2 + Math.floor(rng() * (suburb ? 2 : 3));
      add(site);
    }
  }
  const traverse = track.jumps[0].landingEnd;
  lane(traverse + 588, traverse + 1508, -61);
  lane(traverse + 928, traverse + 1618, 55);
  lane(traverse + 958, traverse + 1428, 102, true);
  for (const d of [54, 101, 146, 194, 244]) {
    lane(main.landingStart + 39, main.landingEnd + 395, -d, d > 120);
  }
  lane(main.landingStart + 330, main.landingEnd + 540, 66, true);
  for (const side of [-1, 1]) {
    lane(finish - 1540, finish + 275, side * 57);
    lane(finish - 1120, finish + 300, side * 110, true);
    lane(finish - 375, finish + 200, side * 162, true);
  }
  cache.set(track, lots);
  return lots;
}

export function visitResortSolids({ track, ground }, box) {
  for (const [i, site] of resortLots(track, ground).entries()) {
    const { kind, y, bottom, width: w, depth: d } = site;
    const orientation = new Quaternion().setFromAxisAngle(up, site.yaw);
    function add(id, x, b, z, width, h, depth) {
      const p = new Vector3(x, b + h / 2, z)
        .applyQuaternion(orientation)
        .add(site);
      box('resort-' + i + '-' + id, p, orientation, width, h, depth);
    }
    if (kind === 'flags') {
      add('mast', 0, bottom - y, 0, 0.84, y - bottom + 3, 0.84);
      add('pole', 0, 3, 0, 0.28, 17.5, 0.28);
      if (bottom - y < -20)
        add('foot', 0, bottom - y, 0, 2.37, y - bottom - 7.15, 2.37);
    } else {
      add('base', 0, bottom - y, 0, w, y - bottom, d);
      if (kind === 'stand') {
        if (site.lights) {
          add('mast', 0, 8, -6.94, 1.14, 21, 1.14);
          add('floodlights', 0, 27, -6.94, 12, 4.7, 1.7);
        }
        for (let k = 0; k < 4; k++)
          add('tier-' + k, 0, 0, 6 - 4 * k, w, 2 + k * 1.82, 4);
      } else if (kind === 'lodge') {
        const h = site.floors * 3.9;
        add('rooms', 0, 0, 0, w - 6, h, d - 6);
        add('roof', 0, h, 0, w - 1, 1.9, d - 1);
        add('ridge', 0, h + 1.9, 0, w * 0.5, 2.5, d - 1);
      } else if (kind === 'church') {
        add('nave', 0, 0, -5, 22, 22, 35);
        add('belfry', 0, 0, 16, 10, 49, 10);
        add('spire', 0, 49, 16, 5, 26, 5);
      } else {
        add('station', 0, 0, 0, 61, 17, 31);
        if (site.observatory) add('dome', -12, 17, 0, 21, 13, 21);
      }
    }
  }
}

export function createResort({ track, ground, group, shade }) {
  const lots = resortLots(track, ground);
  const material = lodgeMaterial(),
    patches = new Map(),
    meshes = [];
  const build = { lodge: chalet, church, summit, stand, flags };
  for (const lot of lots) {
    const key = Math.floor(lot.s / 350);
    if (!patches.has(key)) patches.set(key, []);
    patches.get(key).push(lot);
  }
  for (const [key, sites] of patches) {
    const batch = district();
    for (const site of sites) build[site.kind](batch, site);
    const mesh = batch.mesh(material, 'Alpine Rush / resort ' + key);
    meshes.push(mesh);
    group.add(mesh);
  }
  // Follow the terraces down the right side of the Lauber slope. The
  // cleared lanes run between the chalet rows and converge at the church.
  const streets = district();
  const jump = track.jumps.find((j) => j.hero);
  const first = track.sample(jump.landingStart).position;
  const foot = track.sample(track.churchStation).position;
  const homes = lots.filter(
    (t) =>
      t.kind === 'lodge' &&
      t.s > jump.landingStart &&
      t.s < jump.landingEnd + 10,
  );
  const occupied = (x, z) =>
    homes.some((t) => (x - t.x) ** 2 + (z - t.z) ** 2 < (t.radius + 1) ** 2);
  for (const lane of [32, 78, 124, 171, 216]) {
    for (let z = first.z - 65; z > foot.z - 25; z -= 6) {
      const x = first.x + lane + 3 * sin(z * 0.024 + lane);
      const y = ground(x, z);
      if (occupied(x, z)) continue;
      streets.place({ x, y, z, yaw: 0 });
      streets.box(0, -3.5, 0, 1.55, 4.36, 6.65, 0x76695c, 1);
      streets.box(0, 0.83, 0, 1.72, 0.34, 6.85, 0xeaf2fa);
      for (const dx of [-4, -7]) shade(x + dx, z, 5.8, 0.42);
    }
  }
  const terrace = streets.mesh(material, 'Alpine Rush / stepped village lanes');
  meshes.push(terrace);
  group.add(terrace);
  const exclusions = lots.map(({ x, z, radius }) => ({ x, z, radius }));
  // Keep a snow commons in front of the church so the nave and clock
  // remain visible between the chalets from the landing.
  for (let i = 0; i < 4; i++) {
    const frame = track.sample(track.churchStation - i * 41);
    const p = frame.position.addScaledVector(frame.right, -82 + 10 * i);
    exclusions.push({ x: p.x, z: p.z, radius: 46 });
  }
  return {
    exclusions,
    update({ camera, settings }) {
      if (!camera) return;
      for (const mesh of meshes) {
        const g = mesh.geometry;
        const distance = g.boundingBox.distanceToPoint(camera.position);
        mesh.visible = distance < 2500;
        mesh.castShadow = distance < 375;
        const detail = distance < (settings?.quality === 'low' ? 350 : 630);
        g.setDrawRange(0, detail ? g.index.count : mesh.userData.mainCount);
      }
    },
  };
}
