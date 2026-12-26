import { replaceShader } from '../../../renderer/shader-patch.js';
import { finishQuarterWater } from './quarter.js';
import { finishGardenPaving } from '@worldkit/environment/habitat';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sweepGeometry } from '../../../track/geometry.js';
import { framePoint } from '../../../track/frames.js';
import { finishHabitatMaterial } from './habitat.js';

function promenadeRanges(range, side, reservations) {
  let spans = [range];
  for (const district of reservations) {
    if (!district.replacePromenade || district.side !== side) continue;
    spans = spans.flatMap((span) => {
      const start = Math.max(span.start, district.start);
      const end = Math.min(span.end, district.end);
      if (start >= end) return [span];
      return [
        ...(start > span.start
          ? [{ ...span, end: start, joinedEnd: true }]
          : []),
        ...(end < span.end ? [{ ...span, start: end, joinedStart: true }] : []),
      ];
    });
  }
  return spans.filter((span) => span.end - span.start >= 45);
}

/** The towns sit on real continuous retaining terraces at race height. Streets
 * and planted margins join the authored buildings into inhabited districts. */
export function createPromenadeTerraces(
  track,
  own,
  stoneMaps,
  { reservations = [] } = {},
) {
  const group = new T.Group();
  group.name = 'Oriel / raised inhabited promenade districts';
  const stone = own(
    finishHabitatMaterial(
      new T.MeshStandardMaterial({
        name: 'Oriel / continuous district retaining terraces',
        color: '#c0baa7',
        roughness: 0.82,
        metalness: 0.02,
      }),
      { bounce: 0.075 },
    ),
  );
  const paving = own(
    finishHabitatMaterial(
      new T.MeshStandardMaterial({
        name: 'Oriel / civic pedestrian streets',
        color: '#687e78',
        roughness: 0.8,
        metalness: 0.08,
      }),
      { bounce: 0.075 },
    ),
  );
  const soil = own(
    finishHabitatMaterial(
      new T.MeshStandardMaterial({
        name: 'Oriel / planted garden margins',
        color: '#334b25',
        roughness: 0.95,
      }),
      { bounce: 0.075 },
    ),
  );
  finishGardenPaving(paving);
  finishGardenPaving(stone);
  stoneMaps?.apply(stone);
  const reveal = own(
    finishHabitatMaterial(
      new T.MeshStandardMaterial({
        name: 'Oriel / shaded quay returns',
        color: 0x637775,
        roughness: 0.73,
      }),
    ),
  );
  const compile = reveal.onBeforeCompile;
  reveal.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.vertexShader =
      'attribute vec2 gardenCoord; varying vec2 pierUV;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      pierUV=gardenCoord+vec2(0.,90.);`,
      );
    shader.fragmentShader =
      'varying vec2 pierUV;\n' +
      replaceShader(
        shader.fragmentShader,
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 bay=vec2(mod(pierUV.x,14.)-7.,pierUV.y+28.);
      float arch=length(vec2(bay.x,max(0.,bay.y)))-4.6;
      float reveal=smoothstep(-.2,.15,arch);
      float rim=smoothstep(-.2,.2,arch)*(1.-smoothstep(.5,.7,arch));
      diffuseColor.rgb=mix(vec3(.029,.057,.064),vec3(.47,.38,.28),reveal);
      diffuseColor.rgb*=.35+.65*smoothstep(21.,26.,-pierUV.y);
      diffuseColor.rgb+=vec3(.19,.16,.087)*rim;`,
      );
  };
  reveal.customProgramCacheKey = () => 'oriel-quay-reveals';
  const canal = own(
    finishHabitatMaterial(
      new T.MeshStandardMaterial({
        name: 'Oriel / sky canal water',
        color: 0x059897,
        roughness: 0.17,
        metalness: 0.16,
      }),
    ),
  );
  finishQuarterWater(canal, true);
  const waterShader = canal.onBeforeCompile;
  canal.onBeforeCompile = (shader, renderer) => {
    waterShader(shader, renderer);
    shader.vertexShader =
      'attribute vec2 roadCoord; varying vec2 channel;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      channel=vec2(roadCoord.x,uv.x);`,
      );
    shader.fragmentShader =
      'varying vec2 channel;\n' +
      replaceShader(
        shader.fragmentShader,
        '#include <opaque_fragment>',
        `
      float margin=min(channel.y,1.-channel.y);
      float wake=sin(channel.x*.6+channel.y*48.)*.023;
      float crest=sin(channel.x*.14+channel.y*5.)*.4+sin(channel.x*.48-channel.y*18.)*.6;
      outgoingLight*=vec3(.72,.84,.9)*(.92+.12*crest)*mix(.26,1.,smoothstep(0.,.29,margin+wake));
      outgoingLight+=vec3(.11,.18,.17)*(1.-smoothstep(.006,.023,abs(margin-.059+wake)));
      #include <opaque_fragment>`,
      );
  };
  canal.customProgramCacheKey = () => 'oriel-canal-water';

  const buckets = new Map([
      [canal, []],
      [reveal, []],
      [stone, []],
      [paving, []],
      [soil, []],
    ]),
    fronts = [],
    trees = [],
    beds = [];
  const frames = new Map();
  const frameAt = (s) => {
    if (!frames.has(s)) frames.set(s, track.sample(s));
    return frames.get(s);
  };
  const sweep = (profile, range) => {
    const g = sweepGeometry(track, profile, { ...range, step: 5, uvScale: 1 });
    const coordinates = g.attributes.roadCoord,
      gardenCoord = coordinates.clone(),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const s = coordinates.getX(i),
        x = coordinates.getY(i),
        f = frameAt(s);
      const y = new T.Vector3(p.getX(i), p.getY(i), p.getZ(i))
        .sub(f.position)
        .dot(f.up);
      const fade =
        (range.joinedStart
          ? 1
          : T.MathUtils.smoothstep(s - range.start, 0, 80)) *
        (range.joinedEnd ? 1 : T.MathUtils.smoothstep(range.end - s, 0, 80));
      const lateral =
        Math.sign(x) * (32 + (Math.abs(x) - 32) * Math.max(0.04, fade));
      const point = framePoint(f, lateral, y);
      p.setXYZ(i, ...point.toArray());
      // Unroll both retaining faces for the stone courses. A constant lateral
      // on a vertical face collapses the masonry into thin vertical streaks.
      coordinates.setY(i, lateral);
      const face = Math.floor(i / (p.count / (profile.length - 1)));
      const wall = profile[face][1] !== profile[face + 1][1];
      gardenCoord.setY(i, wall ? y - 90 : lateral);
    }
    g.setAttribute('gardenCoord', gardenCoord);
    g.computeVertexNormals();
    return g;
  };
  const add = (material, geometry) => {
    if (material === stone) stoneMaps?.coordinates(geometry, track);
    buckets.get(material).push(geometry);
  };
  for (const section of track.sections) {
    if (section.id === 'sunline') continue;
    const intervals = [];
    let from = section.start + 40;
    const excluded = [
      ...track.jumps.map((j) => ({
        start: j.takeoff - 160,
        end: j.landingEnd + 80,
      })),
      ...(track.civicExclusions ?? []).map((r) => ({
        start: r.start - 140,
        end: r.end + 140,
      })),
    ].sort((a, b) => a.start - b.start);
    for (const exclusion of excluded) {
      const a = exclusion.start,
        b = exclusion.end;
      if (a >= section.end || b <= from) continue;
      if (a > from)
        intervals.push({ start: from, end: Math.min(a, section.end - 35) });
      from = Math.max(from, b);
    }
    if (from < section.end - 35)
      intervals.push({ start: from, end: section.end - 35 });
    for (const interval of intervals) {
      if (interval.end - interval.start < 300) continue;
      for (const side of [-1, 1]) {
        for (const range of promenadeRanges(interval, side, reservations)) {
          beds.push({ ...range, side });
          const profile = [
            [41, -42],
            [41, -32],
            [34, -30],
            [34, -16],
            [30, -15],
            [30, -12],
            [32, -10],
            [35, -8],
            [40, -8],
            [40, -7.45],
            [41, -7.45],
            [41, -8.04],
            [42.4, -8.04],
            [42.4, -8.49],
            [43.8, -8.49],
            [43.8, -12],
            [55, -12],
            [55, -8.42],
            [56.4, -8.42],
            [56.4, -8.01],
            [57.8, -8.01],
            [57.8, -7.55],
            [59, -7.55],
            [59, -8],
            [137, -8],
            [145, -12],
            [148, -12],
            [148, -14],
            [145, -14],
            [145, -17],
            [147, -17],
            [147, -19],
            [141, -19],
            [141, -36],
            [147, -36],
            [147, -38],
            [145, -38],
            [145, -42],
            [41, -42],
          ].map(([x, y]) => [side * x, y]);
          if (side < 0) profile.reverse();
          add(stone, sweep(profile, range));
          const colonnade = [
            [141.7 * side, -19],
            [141.7 * side, -36],
          ];
          if (side < 0) colonnade.reverse();
          add(reveal, sweep(colonnade, range));
          for (const s of [range.start, range.end]) {
            const f = frameAt(s),
              widthScale = (
                s === range.start ? range.joinedStart : range.joinedEnd
              )
                ? 1
                : 0.04,
              contour = profile.map(
                ([x, y]) =>
                  new T.Vector2(
                    Math.sign(x) * (32 + (Math.abs(x) - 32) * widthScale),
                    y,
                  ),
              );
            const triangles = T.ShapeUtils.triangulateShape(contour, []),
              pos = [],
              pavingUV = [];
            for (const tri of triangles)
              for (const i of s === range.start ? tri : [...tri].reverse()) {
                pavingUV.push(contour[i].x, contour[i].y - 90);
                pos.push(
                  ...framePoint(f, contour[i].x, contour[i].y).toArray(),
                );
              }
            const cap = new T.BufferGeometry();
            cap.setAttribute(
              'gardenCoord',
              new T.Float32BufferAttribute(pavingUV, 2),
            );
            cap.userData.orielEndCap = true;
            cap.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
            cap.computeVertexNormals();
            const uv = new Float32Array((pos.length / 3) * 2);
            cap.setAttribute('uv', new T.BufferAttribute(uv, 2));
            // Keep the same indexed layout as the swept retained faces.
            cap.setIndex(Array.from({ length: pos.length / 3 }, (_, i) => i));
            cap.setAttribute(
              'roadCoord',
              new T.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2),
            );
            add(stone, cap);
          }
          const road = [
            [60, -7.89],
            [67, -7.89],
          ].map(([x, y]) => [side * x, y]);
          if (side < 0) road.reverse();
          add(paving, sweep(road, range));
          const race = [
            [43.8 * side, -8.68],
            [55 * side, -8.68],
          ];
          if (side < 0) race.reverse();
          const water = sweep(race, range);
          const uv = water.attributes.uv;
          for (let i = 0; i < uv.count; i++) uv.setX(i, i % 2);
          add(canal, water);
          const garden = [
            [130, -7.9],
            [136, -7.9],
          ].map(([x, y]) => [side * x, y]);
          if (side < 0) garden.reverse();
          add(soil, sweep(garden, range));
          for (let s = range.start + 95; s < range.end - 80; s += 67) {
            const frame = track.sample(s),
              position = frame.position
                .clone()
                .addScaledVector(frame.right, side * 133)
                .addScaledVector(frame.up, -7.8);
            if (reservations.some((r) => r.contains(position, 12))) continue;
            trees.push({
              matrix: new T.Matrix4().compose(
                position,
                frame.quaternion,
                new T.Vector3(0.19, 0.19, 0.19),
              ),
              angle: Math.atan2(position.x, 1000 - position.y),
            });
          }
          let index = 0;
          for (let s = range.start + 140; s < range.end - 135; s += 155) {
            const frame = track.sample(s),
              category =
                (index++ + Math.round(section.start)) % 3 === 0
                  ? 'gardenCourt'
                  : 'waterfront';
            const q = frame.quaternion
              .clone()
              .multiply(
                new T.Quaternion().setFromAxisAngle(
                  new T.Vector3(0, 1, 0),
                  (-side * Math.PI) / 2,
                ),
              );
            const position = frame.position
              .clone()
              .addScaledVector(frame.right, side * 91)
              .addScaledVector(frame.up, -11);
            const matrix = new T.Matrix4().compose(
              position,
              q,
              new T.Vector3(0.94, 0.94, 0.94),
            );
            if (reservations.some((r) => r.contains(position, 85))) continue;
            fronts.push({
              category,
              matrix,
              angle: Math.atan2(position.x, 1000 - position.y),
              position,
              section: section.id,
            });
          }
        }
      }
    }
  }
  for (const [material, parts] of buckets)
    if (parts.length) {
      const geometry = own(mergeGeometries(parts, false));
      parts.forEach((g) => g.dispose());
      const mesh = new T.Mesh(geometry, material);
      mesh.name = material.name;
      mesh.receiveShadow = true;
      mesh.castShadow = material === stone;
      group.add(mesh);
    }
  return {
    group,
    fronts,
    trees,
    beds,
    materials: [stone, paving, soil, canal, reveal],
  };
}
