import { Group, Quaternion, Vector3 } from 'three';
import { createLifetime } from '../../../core/lifecycle.js';
import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';
import { createWard } from './carpentry.js';
import { villageMaterial } from './village-material.js';
import { landscape, pagoda } from './land.js';
import { temple, tiers, torii } from './shrine.js';
import { placeInns, ryokan } from './inns.js';
import { bathSteam } from './steam.js';

const up = new Vector3(0, 1, 0);
const cache = new WeakMap();
export function villageLots(track) {
  if (cache.has(track)) return cache.get(track);
  const land = landscape(track);
  const sites = [
    {
      ...pagoda,
      y: pagoda.y + 5.2,
      yaw: -Math.PI * 0.67,
      width: 78,
      depth: 78,
      kind: 'pagoda',
      bottom: pagoda.y - 8,
    },
  ];
  const start = track.landmarks.torii;
  for (let i = 0; i < 12; i++) {
    const { position, tangent } = track.sample(start + i * 12);
    const yaw = Math.atan2(tangent.x, tangent.z);
    const post = track.width / 2 + 4;
    const base = [-1, 1].map((s) =>
      Math.min(
        -3,
        land.height(
          position.x + s * post * Math.cos(yaw),
          position.z - s * post * Math.sin(yaw),
        ) -
          position.y -
          2,
      ),
    );
    sites.push({
      kind: 'torii',
      x: position.x,
      y: position.y,
      z: position.z,
      yaw,
      post,
      base,
      width: 2 * post + 16,
      depth: 5,
    });
  }
  placeInns(track, land, sites);
  cache.set(track, sites);
  return sites;
}

export function visitVillageSolids(track, structuralBox) {
  for (const [i, site] of villageLots(track).entries()) {
    const { kind, post, yaw, width, depth } = site;
    const orientation = new Quaternion().setFromAxisAngle(up, yaw);
    function add(label, x, y, z, w, h, d) {
      const center = new Vector3(x, y + h * 0.5, z)
        .applyQuaternion(orientation)
        .add(site);
      structuralBox(kind + '-' + i + '-' + label, center, orientation, w, h, d);
    }
    if (kind === 'torii') {
      site.base.forEach((base, k) =>
        add('post-' + k, (2 * k - 1) * post, base, 0, 2.75, 24 - base, 2.75),
      );
      add('lintel', 0, 17, 0, width - 7, 1.55, 1.36);
      add('cap', 0, 21, 0, width, 3, 3);
    } else {
      add(
        'terrace',
        0,
        site.bottom - site.y,
        0,
        width,
        site.y - site.bottom,
        depth,
      );
      if (kind === 'pagoda') {
        for (const [k, { y, span, wall }] of tiers.entries()) {
          add('hall-' + k, 0, y, 0, wall, 18, wall);
          add('eaves-' + k, 0, y + 11.5, 0, span, 1.3, span);
        }
        add('spire', 0, 90, 0, 3.4, 40, 3.4);
      } else {
        const { bodyWidth: w, bodyDepth: d, height: h, offset, inset } = site;
        const penthouse = h - h / site.levels;
        if (site.gallery && site.near)
          add('landing', 0, -7.1, depth * 0.5 + 0.51, width - 0.91, 0.78, 3.97);
        add('rooms', 0, 0, 0, w, penthouse, d);
        if (inset) add('porch', 0, penthouse - 0.6, 0, w + 6.7, 0.91, d + 6.7);
        add('suite', offset, penthouse, 0, w - inset, h - penthouse, d);
        add('tiles', offset, h, 0, w - inset + 6.42, 1.5, d + 6);
      }
    }
  }
}

export function createVillage({ track, shape }) {
  const group = new Group();
  group.name = 'Momiji / Temple island and hot springs';
  if (shape)
    return {
      group,
      dispose() {
        group.clear();
      },
    };
  const lifetime = createLifetime();
  lifetime.defer(() => group.clear());
  try {
    const material = lifetime.own(villageMaterial());
    const district = new Map();
    const sites = villageLots(track);
    for (const lot of sites) {
      const name =
        lot.kind !== 'inn'
          ? lot.kind
          : lot.z > 1500
            ? 'far shore'
            : 'inns ' +
              Math.floor((lot.x + 195) / 540) +
              ' ' +
              Math.floor((lot.z + 250) / 560);
      if (!district.has(name)) district.set(name, []);
      district.get(name).push(lot);
    }
    for (const [name, lots] of district) {
      const ward = createWard();
      for (const site of lots) {
        if (site.kind === 'pagoda') temple(ward, site);
        else if (site.kind === 'torii') torii(ward, site);
        else ryokan(ward, site);
      }
      const mesh = ward.mesh(material, 'Momiji / ' + name);
      lifetime.own(mesh.geometry);
      group.add(mesh);
    }
    const wards = group.children.slice();
    const steam = bathSteam(sites);
    lifetime.own(steam.mesh.geometry);
    lifetime.own(steam.mesh.material);
    group.add(steam.mesh);
    fadeSunShadowEdges(group);
    function update({ camera }, time = 0) {
      steam.seconds.value = time;
      if (!camera) return;
      for (const ward of wards) {
        const geo = ward.geometry;
        const d = geo.boundingBox.distanceToPoint(camera.position);
        ward.visible = d < 2700;
        ward.castShadow = d < 400;
        geo.setDrawRange(
          0,
          d < 625 ? geo.index.count : ward.userData.shellCount,
        );
      }
    }
    return { group, update, dispose: lifetime.dispose };
  } catch (error) {
    lifetime.dispose();
    throw error;
  }
}
