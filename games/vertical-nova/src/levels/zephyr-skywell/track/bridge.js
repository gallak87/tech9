import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  createBasilicaShoeGeometry,
  finishBasilicaRaceway,
} from '@worldkit/environment/basilica';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';
import { framePoint } from '../../../track/frames.js';
import { beamTransform, sweepGeometry } from '../../../track/geometry.js';
import { MESH_STEPS } from '../../shatterline/track/tube-tessellation.js';

// The narrower Skywell shoulders carry a compressed version of Zephyr's
// pointed bronze ribs. The central induction lanes remain at the kit gauge.
function inlay(material, track) {
  const finish = track.finishDistance.toFixed(3);
  const lips = track.jumps.map((jump) => jump.takeoff.toFixed(3));
  appendShaderPatch(
    material,
    ':skywell-parapet-v2:' + [finish, ...lips].join(':'),
    (shader) => {
      shader.fragmentShader = replaceShader(
        shader.fragmentShader,
        '#include <normal_fragment_begin>',
        `
        float tracery=abs(lateral-17.8)+.22*abs(along);
        float fillet=bridgeBand(tracery-2.,.105,pixel.y+.22*pixel.x);
        float outerBead=bridgeBand(lateral-19.98,.108,pixel.y);
        float innerBead=bridgeBand(lateral-15.57,.16,pixel.y);
        float lancet=max(fillet,max(outerBead,innerBead));
        float pane=bridgeBand(tracery,1.82,pixel.y+.22*pixel.x);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.022,.081,.084),pane*.78);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.47,.263,.105)*(1.+patina*.12),lancet);
        metalnessFactor=mix(metalnessFactor,.69,lancet);
        roughnessFactor=mix(roughnessFactor,.32,lancet);
        height+=lancet*.007;

        // Center the staging grid on zero. The actual race checker is shared
        // with every sprint; a pair of hairlines frame it at the other end.
        float grid=bridgeBand(station,2.,pixel.x);
        float checks=mod(floor(station/2.)+floor(bridgeP.y/2.),2.);
        float flag=bridgeBand(abs(station-${finish})-4.,.31,pixel.x);
        float rule=max(bridgeBand(abs(station)-2.35,.14,pixel.x),flag);
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.012,.019,.023),vec3(.83,.81,.69),checks),grid);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.81,.64,.33),rule);
        metalnessFactor*=1.-max(rule,grid);
        roughnessFactor=mix(roughnessFactor,.74,max(rule,grid));

        // The amber timing ladder stops a ship length before departure.
        // Fit a pair of lit brass nosings to the actual leading edge.
        float launchEdge=1000.;
        ${lips.map((s) => 'launchEdge=min(launchEdge,abs(station-' + s + '));').join('\n')}
        float nosing=max(bridgeBand(launchEdge-.72,.69,pixel.x),bridgeBand(launchEdge-2.1,.17,pixel.x));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.88,.37,.033),nosing);
        totalEmissiveRadiance+=nosing*vec3(.76,.25,.015);
        metalnessFactor=mix(metalnessFactor,.45,nosing);
        #include <normal_fragment_begin>`,
      );
    },
  );
}

export function fitSkywellBridge({
  track,
  ribbons,
  surface,
  bronze,
  zones,
  materials,
  add,
}) {
  const silk = new T.MeshStandardMaterial({
    name: 'Skywell / stitched ivory wind vanes',
    color: '#ead7ad',
    roughness: 0.94,
    side: T.DoubleSide,
  });
  const lamp = new T.MeshStandardMaterial({
    name: 'Skywell / recessed parapet lamps',
    color: '#ffe8c4',
    emissive: '#efaf62',
    emissiveIntensity: 0.84,
    roughness: 0.38,
  });
  materials.push(silk, lamp);
  const induction = zones[0].zone.material;
  finishBasilicaRaceway({
    graphite: surface,
    induction,
    silk,
    halo: { start: 0, end: track.jumps[0].takeoff },
    ascent: { start: track.jumps.at(-1).landingEnd, end: track.finishDistance },
    curtains: track.jumps.map((jump) => jump.landingStart + 16),
    // The Freestyle timing ladder is the only launch signal here.
  });
  inlay(surface, track);
  inlay(induction, track);
  for (const { zone } of zones) {
    // Retain a separate emissive pulse per landing while sharing one shader.
    zone.material.onBeforeCompile = induction.onBeforeCompile;
    zone.material.customProgramCacheKey = induction.customProgramCacheKey;
    const { uv, roadCoord } = zone.geometry.attributes;
    for (let i = 0; i < uv.count; i++)
      uv.setX(i, 0.5 + roadCoord.getY(i) / track.width);
  }

  const shoes = [],
    spars = [],
    panels = [],
    lamps = [],
    stringers = [];
  const shoe = createBasilicaShoeGeometry().translate(-16, 0, 0);
  const matrix = new T.Matrix4();
  const edge = track.width / 2;
  for (const [start, end] of ribbons) {
    for (const side of [-1, 1]) {
      // Follow each bank, including the approach to a launch.
      for (let s = start + 4; s + 9 < end; s += 19) {
        const profile = [
          [side * (edge - 0.035), 0.44],
          [side * (edge - 0.035), 0.83],
          [side * (edge + 0.41), 0.83],
        ];
        lamps.push(
          sweepGeometry(track, side < 0 ? profile.reverse() : profile, {
            start: s,
            end: s + 9,
            step: 1.5,
          }),
        );
      }
      for (let s = start + 29; s < end - 21; s += 76) {
        if (
          track.jumps.some(
            (jump) => s > jump.takeoff - 120 && s < jump.landingEnd + 15,
          )
        )
          continue;
        // Both load carriers sit on the sampled edge, even on the corkscrew.
        for (const offset of [-7, 7]) {
          const frame = track.sample(s + offset);
          const part = shoe.clone();
          if (side < 0) part.rotateY(Math.PI);
          matrix.makeRotationFromQuaternion(frame.quaternion);
          matrix.setPosition(framePoint(frame, side * (edge - 0.16), 0));
          shoes.push(part.applyMatrix4(matrix));
        }
        const points = [
          [2.05, 0.24, -7],
          [3.9, 4.25, -5],
          [6.8, 7.5, 2],
          [5.5, 3.2, 6],
          [2.05, 0.24, 7],
        ].map(([x, y, z]) =>
          framePoint(track.sample(s + z), side * (edge + x), y),
        );
        for (const [a, b] of [
          [0, 1],
          [1, 2],
          [2, 3],
          [3, 4],
          [1, 4],
        ]) {
          const { position, quaternion, scale } = beamTransform(
            points[a],
            points[b],
            0.36,
          );
          spars.push(
            new T.BoxGeometry().applyMatrix4(
              matrix.compose(position, quaternion, scale),
            ),
          );
        }
        // Leave alternate frames open so the terraces remain visible.
        if (Math.floor((s - start) / 76) % 2 === 0) {
          const panel = new T.PlaneGeometry(1, 1, 8, 4);
          const { position, uv } = panel.attributes;
          const right = track.sample(s).right;
          for (let i = 0; i < uv.count; i++) {
            const t = 0.02 + 0.98 * uv.getX(i),
              u = uv.getY(i);
            const top =
              t < 0.5
                ? points[1].clone().lerp(points[2], t * 2)
                : points[2].clone().lerp(points[3], t * 2 - 1);
            const p = points[1]
              .clone()
              .lerp(points[4], t)
              .lerp(top, u)
              .addScaledVector(
                right,
                side * Math.sin(t * Math.PI) * Math.sin(u * Math.PI) * 0.74,
              );
            position.setXYZ(i, p.x, p.y, p.z);
          }
          panel.computeVertexNormals();
          panels.push(panel);
        }
      }
    }
  }
  shoe.dispose();

  // Longitudinal mullions connect every hoop. Following columns of the same
  // glass sheet seats them through the opening and closing of the throat.
  const { columns } = MESH_STEPS;
  const stations = [
    ...new Set(track.tubeMesh.chunks.flatMap((chunk) => chunk.stations)),
  ];
  const mullion = (column, samples) => {
    const path = samples.map(
      (s) => track.tubeMesh.sheetVertex(s, column, 0.42).position,
    );
    const curve = new T.CatmullRomCurve3(path);
    stringers.push(new T.TubeGeometry(curve, path.length * 2, 0.56, 8, false));
  };
  for (const column of [0, 12, columns / 4, (3 * columns) / 4, columns - 12])
    mullion(column, stations);
  // The two edges meet at the crown; one spar carries both through the closed span.
  const { start, end, entryEnd, exitStart } = track.tubes[0];
  mullion(
    columns,
    stations.filter((s) => s <= entryEnd),
  );
  mullion(
    columns,
    stations.filter((s) => s >= exitStart),
  );
  // Flared bronze sockets clasp each hoop where it meets the sills and
  // the roof leads. Their axes stay below the moving contact sheet.
  for (let s = start + 28; s < end - 20; s += 54) {
    for (const column of [12, columns / 4, (3 * columns) / 4, columns - 12]) {
      const socket = [-3, -1, 1, 3].map(
        (offset) =>
          track.tubeMesh.sheetVertex(s + offset, column, 1.28).position,
      );
      stringers.push(
        new T.TubeGeometry(new T.CatmullRomCurve3(socket), 4, 1.34, 8, false),
      );
    }
  }

  // A shallow stepped saddle carries the open sheet into the folded box
  // girder. The lip is flat, entirely out of the hull's hover clearance.
  const sill = sweepGeometry(
    track,
    [
      [-edge, 0.082],
      [edge, 0.082],
    ],
    { start: end - 2.35, end: end + 2.35, step: 0.65, transverseStep: 1.5 },
  );
  add('Bronze tube exit saddle', sill, bronze).castShadow = false;
  for (const offset of [-1.87, 1.87])
    lamps.push(
      sweepGeometry(
        track,
        [
          [-edge, 0.105],
          [edge, 0.105],
        ],
        {
          start: end + offset - 0.13,
          end: end + offset + 0.13,
        },
      ),
    );
  for (const [name, parts, material] of [
    ['Bronze cantilever shoes', shoes, bronze],
    ['Bronze wind vane spars', spars, bronze],
    ['Stitched wind vane gores', panels, silk],
    ['Recessed amber parapet lights', lamps, lamp],
    ['Glazed throat mullions', stringers, bronze],
  ]) {
    if (!parts.length) continue;
    add(name, mergeGeometries(parts), material).castShadow = false;
    for (const part of parts) part.dispose();
  }
}
