import * as THREE from 'three';
import { groundFrame } from '../../../environment/placement.js';
import {
  facadeGeometry,
  roofGeometry,
  ellipticalTowerGeometry,
} from './geometry.js';

export function skylineSites(track, clears) {
  const sites = [];
  for (const [fraction, side, height, style] of [
    [0.425, 1, 650, 'lens'],
    [0.61, -1, 585, 'crown'],
  ]) {
    const f = groundFrame(track, track.length * fraction),
      yaw = Math.atan2(f.tangent.x, f.tangent.z);
    for (const offset of [110, 145, 180, 220]) {
      const p = f.position.clone().addScaledVector(f.right, side * offset);
      if (!clears(p.x, p.z, 94, 106, track.groundY + height + 20, yaw))
        continue;
      sites.push({ x: p.x, z: p.z, yaw, height, style, radius: 78 });
      break;
    }
  }
  return sites;
}
export function buildSkyline(track, batch, sites) {
  for (const site of sites) {
    const { x, z, yaw, height, style } = site,
      base = track.groundY;
    const box = (mat, dx, y, dz, w, h, d) =>
      batch.primitive(
        'box',
        mat,
        x + dx * Math.cos(yaw) + dz * Math.sin(yaw),
        base + y,
        z - dx * Math.sin(yaw) + dz * Math.cos(yaw),
        w,
        h,
        d,
        yaw,
      );
    const shell = (w, d, h, y, taper = 1) => {
      const g = facadeGeometry(w, d, h, taper, 0.16);
      batch.add(g, 'ribbonGlass', x, base + y, z, 1, 1, 1, yaw);
      g.dispose();
      const roof = roofGeometry(w * taper, d * taper, 0.16);
      batch.add(roof, 'roof', x, base + y + h, z, 1, 1, 1, yaw);
      roof.dispose();
    };
    shell(88, 100, 38, 0);
    box('stone', 0, 39, 0, 90, 2, 102);
    if (style === 'lens') {
      const { walls, roof } = ellipticalTowerGeometry(78, 90, height - 48, 0.7);
      batch.add(walls, 'silverGlass', x, base + 40, z, 1, 1, 1, yaw);
      batch.add(roof, 'roof', x, base + 40, z, 1, 1, 1, yaw);
      walls.dispose();
      roof.dispose();
      for (const sign of [-1, 1])
        box('stone', sign * 24, height * 0.45, 0, 2.8, height * 0.8, 8);
    } else {
      const lower = height * 0.58,
        upper = height - 40 - lower;
      shell(74, 86, lower, 40, 0.86);
      shell(52, 62, upper, 40 + lower, 0.86);
      for (const side of [-1, 1])
        for (const dx of [-24, 0, 24]) {
          const a = new THREE.Vector3(
            x + dx * Math.cos(yaw) + side * 43 * Math.sin(yaw),
            base + 40,
            z - dx * Math.sin(yaw) + side * 43 * Math.cos(yaw),
          );
          const b = new THREE.Vector3(
            x + dx * 0.86 * Math.cos(yaw) + side * 43 * 0.86 * Math.sin(yaw),
            base + 40 + lower,
            z - dx * 0.86 * Math.sin(yaw) + side * 43 * 0.86 * Math.cos(yaw),
          );
          const g = new THREE.BoxGeometry(1.6, a.distanceTo(b), 1.4);
          g.applyQuaternion(
            new THREE.Quaternion().setFromUnitVectors(
              new THREE.Vector3(0, 1, 0),
              b.clone().sub(a).normalize(),
            ),
          );
          const mid = a.clone().add(b).multiplyScalar(0.5);
          batch.add(g, 'stone', mid.x, mid.y, mid.z);
          g.dispose();
        }
      box('dark', 0, lower + 42, 0, 65, 4, 76);
      box('warm', 0, lower + 44.2, -38.1, 52, 0.18, 0.12);
      box('dark', 0, height + 3, 0, 40, 6, 50);
      for (const dx of [-16, 16]) box('steel', dx, height + 8, 0, 2, 16, 44);
    }
    box('steel', 0, height + 12, 0, 1.2, 20, 1.2);
    box('red', 0, height + 22, 0, 1.5, 0.5, 1.5);
  }
}

// The vertical shafts flank the ascent and cascade. Keep the sunset side of
// the corkscrew open. Offsets are measured on the horizontal ground plane.
export function transitSites(track) {
  const towers = [];
  for (const [station, offsets, heights] of [
    [1280, [-56, 62], [88, 36]],
    [1470, [-62], [124]],
    [1630, [-74, 74], [78, 143]],
    [1780, [-74], [107]],
    [1860, [74], [69]],
    [2010, [62], [97]],
    [2470, [-56], [41]],
    [2740, [-74, 94], [97, 34]],
    [3390, [-154], [70]],
    [3590, [-74], [87]],
    [3760, [-74], [101]],
  ]) {
    const f = groundFrame(track, station);
    offsets.forEach((offset, i) => {
      const p = f.position.clone().addScaledVector(f.right, offset);
      towers.push({
        x: p.x,
        z: p.z,
        top: p.y + heights[i],
        station,
        offset,
        yaw: Math.atan2(f.tangent.x, f.tangent.z),
        radius: 30,
      });
    });
  }
  return towers;
}

export function buildTransitTowers(track, batch, sites) {
  const base = track.groundY;
  for (const [index, { x, z, top, yaw, offset }] of sites.entries()) {
    const sign = Math.sign(offset);
    const box = (surface, u, y, v, w, h, d) =>
      batch.primitive(
        'box',
        surface,
        x + u * Math.cos(yaw) + v * Math.sin(yaw),
        y,
        z - u * Math.sin(yaw) + v * Math.cos(yaw),
        w,
        h,
        d,
        yaw,
      );
    const width = 26 + (index % 3) * 2;
    const depth = 34 + (index % 2) * 6;
    const shaft = (type, w, d, bottom, roof) => {
      const g = facadeGeometry(w, d, roof - bottom, 1, 0.18);
      batch.add(g, type, x, bottom, z, 1, 1, 1, yaw);
      g.dispose();
      box('dark', 0, roof + 0.43, 0, w + 1, 0.86, d + 1);
    };
    shaft(
      index % 2 ? 'ceramicWindows' : 'silverGlass',
      width,
      depth,
      base,
      top - 54,
    );
    shaft(
      index % 3 ? 'ribbonGlass' : 'stoneWindows',
      width - 3,
      depth - 4,
      top - 53.16,
      top - 9,
    );
    shaft('industrial', width - 9, depth - 10, top - 8.16, top);
    // Express elevators, projecting limestone fins and warm transfer halls.
    box('dark', sign * 10, (base + top) / 2, -depth / 2, 6, top - base, 4);
    for (const dx of [8, 12])
      box(
        'stone',
        sign * dx,
        (base + top) / 2,
        -depth / 2 - 2,
        1.4,
        top - base,
        1.1,
      );
    for (let y = top - 54; y > base + 5; y -= 63) {
      box('steel', 0, y - 1, 0, width + 2, 2, depth + 1.4);
      box('copper', 0, y - 2.25, 0, width + 2.5, 0.5, depth + 2);
      box('warm', -sign * (width / 2 + 1), y - 1.25, 0, 0.4, 0.6, depth - 3);
      box(
        'warm',
        -sign * 3,
        y - 1.25,
        -depth / 2 - 0.69,
        width * 0.55,
        0.6,
        0.32,
      );
    }
    for (let i = 0; i < 5; i++) {
      box(
        'stone',
        -sign * (width / 2 - 1),
        top - 30,
        (i - 2) * 5,
        1.8,
        48,
        0.88,
      );
      box('steel', 0, top + 1.6, (i - 2) * 4.5, width - 11, 1.6, 2.4);
    }
    if (index % 3 === 1) {
      box('steel', 0, top + 8, 0, 1.2, 16, 1.2);
      box('red', 0, top + 16, 0, 1.4, 0.6, 1.4);
    }
  }
  // Suspended pedestrian galleries connect the two lift banks, above and
  // beneath the climbing deck. Transoms reveal the speed of the ascent.
  const f = groundFrame(track, 1630);
  const yaw = Math.atan2(f.tangent.x, f.tangent.z);
  for (const dy of [-64, 47]) {
    const gallery = (surface, u, y, v, w, h, d) =>
      batch.primitive(
        'box',
        surface,
        f.position.x + u * f.right.x + v * f.tangent.x,
        f.position.y + dy + y,
        f.position.z + u * f.right.z + v * f.tangent.z,
        w,
        h,
        d,
        yaw,
      );
    gallery('dark', 0, 0, 0, 128, 6, 8);
    gallery('stone', 0, 3.46, 0, 128, 0.92, 10);
    gallery('steel', 0, -3.61, 0, 128, 1.22, 10);
    for (let i = -15; i <= 15; i++) {
      for (const side of [-1, 1]) {
        gallery(
          i % 5 === 0 ? 'roomCool' : 'roomWarm',
          4 * i,
          0,
          side * 4,
          3.86,
          4,
          0.2,
        );
        gallery('steel', 4 * i - 2, 0, side * 4.2, 0.4, 6, 1);
      }
      if (i % 2 === 0) gallery('warm', 4 * i, -4.26, 0, 0.52, 0.24, 7.4);
    }
  }
}
